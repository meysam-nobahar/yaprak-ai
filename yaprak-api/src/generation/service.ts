import { randomUUID } from 'node:crypto'
import type { Config } from '../config'
import type { CreateGeneration, Fabric, GenerationJob, GenerationSnapshot, GenerationStage, Product } from '../contracts'
import type { Db } from '../db/store'
import { badRequest, notFound, signupRequired, tooMany } from '../lib/errors'
import { finalizeResult, markSpot, mirrorImage, prepareReference, svgToJpeg } from '../lib/image'
import { arrangementBlock, formKind, mirrorPieces, pickArrangement, planSvg, snapshotArrangement, sofaBounds } from '../catalog/modular'
import { loadImageByUrl } from '../storage'
import type { Storage } from '../storage'
import { failureMessage } from './messages'
import type { SettingsService } from '../settings'
import { effectiveDimensions, resolveGuidance } from '../catalog/categories'
import { describeScene, measureRoom } from './analysis'
import type { RoomScene } from './analysis'
import { perspectiveSummary } from './perspective'
import { buildPrompt, DEFAULT_TEMPLATE } from './prompts'
import { allocateStudioReferences, buildStudioPrompt } from '../studio/prompt'
import type { StudioJobInfo } from '../studio/types'
import { MAX_SCENE_PIECES } from './scene'
import type { SceneInfo, ScenePiece } from './scene'
import { buildStepPrompt, spotRule } from './steps'
import { ProviderError } from './providers/types'
import type { ImageProvider, ProviderImage } from './providers/types'

const PROGRESS: Record<GenerationStage, number> = { queued: 5, preparing: 20, composing: 60, finishing: 90, done: 100 }
const BACKOFF_MS = [1500, 4000, 8000]
/** With less than this left of the job's budget another attempt cannot finish: the job ends with a clear message instead. */
const MIN_ATTEMPT_MS = 45_000
/** Fabric close-ups are sent smaller than product photos: the weave reads the same, and the upload is lighter. */
const FABRIC_REF_EDGE = 768
const SCENE_TTL_MS = 30 * 60_000
const SCENE_CACHE_MAX = 300
const MAX_PRODUCT_REFS = 4
const MAX_FABRIC_REFS = 2

/**
 * What a job keeps of a product: frozen at creation, so a later catalog edit never changes an old result. A modular sofa
 * is kept as the chosen arrangement: its name, its overall size, its own photos first, and its plan.
 */
function productSnapshot(p: Product, arrangementId?: string): GenerationSnapshot['product'] {
  const base = { id: p.id, name: p.name, category: p.category, seats: p.seats, aiNotes: p.aiNotes || undefined, dimensions: p.dimensions, images: [...new Set([...p.referenceImages, ...p.images])] }
  const chosen = p.modular ? pickArrangement(p, arrangementId) : undefined
  if (!p.modular || !chosen) return base
  const arrangement = snapshotArrangement(p.modular, chosen)
  // the sofa's true size leaves out a loose ottoman; the plan shows where that one stands
  const size = sofaBounds(arrangement.pieces)
  return {
    ...base,
    name: `${p.name} · ${chosen.name}`,
    dimensions: size.width > 0 ? { width: size.width, depth: size.depth, height: size.height || p.dimensions?.height || 0 } : p.dimensions,
    // photos of this arrangement only: a general photo of another arrangement would argue with the plan
    images: chosen.images.length ? [...new Set(chosen.images)] : base.images,
    arrangement,
  }
}

/** The plan of the piece's arrangement (mirrored with its photos) and the prompt block that names it as image `n`. */
async function arrangementGuide(product: GenerationSnapshot['product'], mirror: boolean, n: number): Promise<{ image: ProviderImage | null; text: string } | null> {
  const a = product.arrangement
  if (!a || !a.pieces.length) return null
  const pieces = mirror ? mirrorPieces(a.pieces) : a.pieces
  const data = await svgToJpeg(planSvg(pieces)).catch(() => null)
  // without the drawing the block still gives the true size and the modules in order
  return { image: data ? { role: 'guide', mime: 'image/jpeg', data } : null, text: arrangementBlock(a, pieces, data ? n : 0) }
}

/** Stands in for the fabric of a piece without upholstery, where a job's snapshot needs one. */
const NO_FABRIC: GenerationSnapshot['fabric'] = { id: '', name: 'بدون پارچه', hex: '#BFBFBF', properties: { durability: 3, lightness: 3, warmth: 3 }, images: [] }

function fabricSnapshot(f: Fabric): GenerationSnapshot['fabric'] {
  return { id: f.id, name: f.name, hex: f.hex, properties: f.properties, images: [...new Set(f.textures.length ? f.textures : f.texture ? [f.texture] : [])] }
}

/**
 * How many reference photos of the piece and of the fabric to send, given what the model accepts in total
 * (the room photo takes one place). Never more than the model's limit, so the prompt never promises a photo
 * that would be dropped. One of each kind is always kept.
 */
export function allocateReferences(maxReferences: number): { product: number; fabric: number } {
  const room = Math.max(0, maxReferences - 1)
  const fabric = Math.min(MAX_FABRIC_REFS, Math.max(1, Math.floor(room / 3)))
  const product = Math.min(MAX_PRODUCT_REFS, Math.max(1, room - fabric))
  return { product, fabric }
}

export interface JobServiceDeps {
  db: Db
  storage: Storage
  provider: ImageProvider
  config: Pick<Config, 'GENERATION_CONCURRENCY' | 'GENERATION_TIMEOUT_MS' | 'GENERATION_MAX_ATTEMPTS' | 'GENERATION_BUDGET_MS' | 'DAILY_GENERATIONS_PER_CLIENT' | 'assetsDir'>
  /** Admin-editable prompt template and vision pre-pass; absent in tests that pin a provider. */
  settings?: SettingsService
  /** Images a visitor without an account may create per device; undefined = unlimited. */
  freeGenerations?: () => number
  /** Called after a job succeeded (results to messengers); must not throw. */
  onSucceeded?: (job: GenerationJob) => void
  /** Test hook: scales retry backoff. */
  backoffScale?: number
}

export class JobService {
  private readonly queue: string[] = []
  private active = 0
  private waiters: (() => void)[] = []
  /** Room measurements by photo and model: a second picture of the same room does not measure it again. */
  private readonly scenes = new Map<string, { at: number; scene: Promise<RoomScene | null> }>()

  constructor(private readonly deps: JobServiceDeps) {}

  /** Re-queues jobs that were interrupted by a restart. */
  recover(): void {
    for (const job of this.deps.db.generations.filter((j) => j.status === 'running' || j.status === 'queued')) {
      this.update(job.id, { status: 'queued', stage: 'queued', progress: PROGRESS.queued })
      this.queue.push(job.id)
    }
    this.pump()
  }

  /** `staff`: the team's own work (the manager's bot): no free allowance and no daily cap. */
  create(clientId: string, input: CreateGeneration, idempotencyKey?: string, customerId?: string, opts: { staff?: boolean } = {}): GenerationJob {
    const { db, config } = this.deps

    if (idempotencyKey) {
      const existing = db.generations.find((j) => j.clientId === clientId && j.idempotencyKey === idempotencyKey)
      if (existing) return existing
    }

    const free = this.deps.freeGenerations?.()
    if (!opts.staff && !customerId && free !== undefined) {
      // failed attempts do not use up the free allowance
      const used = db.generations.filter((j) => j.clientId === clientId && !j.customerId && j.status !== 'failed').length
      if (used >= free) throw signupRequired('پیش‌نمایش‌های رایگان شما تمام شد. برای ادامه، ثبت‌نام کنید.')
    }

    const since = Date.now() - 24 * 3600 * 1000
    const recent = db.generations.filter((j) => (customerId ? j.customerId === customerId : j.clientId === clientId) && Date.parse(j.createdAt) >= since).length
    if (!opts.staff && recent >= config.DAILY_GENERATIONS_PER_CLIENT) throw tooMany('سقف ساخت تصویر امروز شما پر شده است. فردا دوباره امتحان کنید.')

    const upload = db.uploads.get(input.roomPhotoId)
    if (!upload || upload.scope !== 'room' || upload.clientId !== clientId) throw badRequest('ROOM_PHOTO_NOT_FOUND', 'عکس اتاق پیدا نشد. دوباره آن را بارگذاری کنید.')

    const scene = this.sceneOf(clientId, input)
    const target = scene.target ?? scene.pieces[0]
    const snapshot: GenerationSnapshot = { guidance: target.guidance, product: target.product, fabric: target.fabric ?? NO_FABRIC }

    const job: GenerationJob = {
      id: `gen_${randomUUID().replace(/-/g, '').slice(0, 20)}`,
      clientId, customerId, projectId: input.projectId, status: 'queued', stage: 'queued', progress: PROGRESS.queued,
      input, roomPhotoUrl: upload.url, snapshot, result: null, error: null, attempts: 0, idempotencyKey,
      createdAt: new Date().toISOString(), scene,
    }
    db.generations.upsert(job)
    this.queue.push(job.id)
    this.pump()
    return job
  }

  /** One piece as a job keeps it, checked against the catalog; a fabric must be one this product can be made in. */
  private pieceOf(productId: string, fabricId: string | null | undefined, mirror: boolean, arrangementId?: string): ScenePiece {
    const { db } = this.deps
    const product = db.products.get(productId)
    if (!product || product.status !== 'active') throw badRequest('PRODUCT_NOT_FOUND', 'این مبل در دسترس نیست.')
    const fabric = fabricId ? db.fabrics.get(fabricId) : undefined
    if (fabricId && !fabric) throw badRequest('FABRIC_NOT_FOUND', 'این پارچه در دسترس نیست.')
    if (fabric && product.compatibleFabrics.length > 0 && !product.compatibleFabrics.includes(fabric.id)) throw badRequest('FABRIC_NOT_COMPATIBLE', 'این پارچه برای این مبل در دسترس نیست.')
    if (arrangementId && product.modular && !product.modular.arrangements.some((a) => a.id === arrangementId)) throw badRequest('ARRANGEMENT_NOT_FOUND', 'این چیدمان در دسترس نیست.')
    const snapshot = productSnapshot(product, arrangementId)
    const guidance = resolveGuidance(db.categories.list(), product.categoryId)
    return {
      product: snapshot,
      // an arrangement names its own outline: a straight one is never called an L-shaped sectional because of its category
      guidance: guidance && snapshot.arrangement ? { ...guidance, kind: formKind(snapshot.arrangement.form), typicalSize: undefined } : guidance,
      ...(fabric ? { fabric: fabricSnapshot(fabric) } : {}),
      // only a piece whose chaise side is known (or a modular arrangement, mirrored with its plan) can be turned the other way
      mirror: mirror && (Boolean(product.chaiseSide) || Boolean(snapshot.arrangement)),
    }
  }

  /**
   * What a step does and the pieces in the picture after it. A step other than place changes a finished version of the
   * same visitor on the same room photo; a version from before steps counts as its one piece.
   */
  private sceneOf(clientId: string, input: CreateGeneration): SceneInfo {
    const { db } = this.deps
    if (input.action === 'place') {
      if (!input.fabricId) throw badRequest('FABRIC_NOT_FOUND', 'پارچهٔ مبل را انتخاب کنید.')
      const piece = this.pieceOf(input.productId, input.fabricId, Boolean(input.mirror), input.arrangementId)
      return { action: 'place', pieces: [piece], target: piece, ...(input.keepExisting !== undefined ? { keepExisting: input.keepExisting } : {}), ...(input.spot ? { spot: input.spot } : {}) }
    }

    const parent = input.parentJobId ? db.generations.get(input.parentJobId) : undefined
    if (!parent || parent.clientId !== clientId || parent.input.roomPhotoId !== input.roomPhotoId || !parent.result) throw badRequest('PARENT_NOT_FOUND', 'نسخه‌ای که می‌خواهید تغییر کند پیدا نشد.')
    const before: ScenePiece[] = parent.scene?.pieces ?? [{ product: parent.snapshot.product, guidance: parent.snapshot.guidance, ...(parent.snapshot.fabric.id ? { fabric: parent.snapshot.fabric } : {}), mirror: Boolean(parent.input.mirror) }]
    const base = { parentJobId: parent.id, baseImageUrl: parent.result.imageUrl }
    const at = input.piece ?? -1
    const which = () => {
      if (at < 0 || at >= before.length) throw badRequest('PIECE_NOT_FOUND', 'این قطعه در تصویر نیست.')
      return before[at]
    }

    if (input.action === 'add') {
      if (before.length >= MAX_SCENE_PIECES) throw badRequest('SCENE_FULL', `در هر تصویر حداکثر ${MAX_SCENE_PIECES.toLocaleString('fa-IR')} قطعه جا می‌شود.`)
      const piece = this.pieceOf(input.productId, input.fabricId, Boolean(input.mirror), input.arrangementId)
      return { action: 'add', pieces: [...before, piece], target: piece, ...base, ...(input.spot ? { spot: input.spot } : {}) }
    }
    if (input.action === 'fabric') {
      const old = which()
      if (!input.fabricId) throw badRequest('FABRIC_NOT_FOUND', 'پارچهٔ تازه را انتخاب کنید.')
      const fresh = this.pieceOf(old.product.id, input.fabricId, false)
      // an arrangement stays the one in the picture (as it was frozen then): only the cloth changes
      const piece = old.product.arrangement ? { ...fresh, product: old.product, guidance: old.guidance, mirror: old.mirror } : { ...fresh, mirror: old.mirror }
      return { action: 'fabric', pieces: before.map((p, i) => (i === at ? piece : p)), target: piece, ...base }
    }
    if (input.action === 'remove') {
      const old = which()
      if (before.length < 2) throw badRequest('LAST_PIECE', 'آخرین مبل تصویر را نمی‌شود برداشت؛ مبل دیگری انتخاب کنید.')
      return { action: 'remove', pieces: before.filter((_p, i) => i !== at), target: old, ...base }
    }
    const instruction = input.instruction?.trim()
    if (!instruction) throw badRequest('INSTRUCTION_REQUIRED', 'بنویسید چه تغییری می‌خواهید.')
    return { action: 'edit', pieces: before, instruction, ...base }
  }

  /**
   * A render from the layout studio. The team's own work: no free allowance or daily cap, and the client id starts with
   * "staff-" so the guest clean-up never touches it. The first piece stands in for the job's product in lists.
   */
  createStudio(opts: { clientId: string; customerId?: string; base: { id: string; url: string }; info: StudioJobInfo }): GenerationJob {
    const first = opts.info.pieces[0]
    if (!first) throw badRequest('NO_PIECES', 'چیدمان خالی است.')
    const fabric = first.fabric ?? { id: '', name: 'بدون پارچه', hex: '#BFBFBF', properties: { durability: 3, lightness: 3, warmth: 3 }, images: [] }
    const job: GenerationJob = {
      id: `gen_${randomUUID().replace(/-/g, '').slice(0, 20)}`,
      clientId: opts.clientId, customerId: opts.customerId, status: 'queued', stage: 'queued', progress: PROGRESS.queued,
      input: { action: 'place', roomPhotoId: opts.base.id, productId: first.product.id, fabricId: fabric.id },
      roomPhotoUrl: opts.base.url,
      snapshot: { product: first.product, guidance: first.guidance, fabric },
      studio: opts.info,
      result: null, error: null, attempts: 0, createdAt: new Date().toISOString(),
    }
    this.deps.db.generations.upsert(job)
    this.queue.push(job.id)
    this.pump()
    return job
  }

  get(id: string, clientId?: string): GenerationJob {
    const job = this.deps.db.generations.get(id)
    if (!job || (clientId && job.clientId !== clientId)) throw notFound('درخواست پیدا نشد.')
    return job
  }

  list(clientId: string, projectId?: string): GenerationJob[] {
    return this.deps.db.generations
      .filter((j) => j.clientId === clientId && (!projectId || j.projectId === projectId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  /** Resolves when nothing is queued or running (tests, graceful shutdown). */
  idle(): Promise<void> {
    if (this.active === 0 && this.queue.length === 0) return Promise.resolve()
    return new Promise((resolve) => this.waiters.push(resolve))
  }

  private update(id: string, patch: Partial<GenerationJob>): GenerationJob {
    const next = { ...this.deps.db.generations.get(id)!, ...patch }
    this.deps.db.generations.upsert(next)
    return next
  }

  private setStage(id: string, stage: GenerationStage) {
    this.update(id, { stage, progress: PROGRESS[stage] })
  }

  private pump() {
    while (this.active < this.deps.config.GENERATION_CONCURRENCY && this.queue.length) {
      const id = this.queue.shift()!
      this.active++
      void this.run(id).finally(() => {
        this.active--
        this.pump()
        if (this.active === 0 && this.queue.length === 0) this.waiters.splice(0).forEach((w) => w())
      })
    }
  }

  private async run(id: string): Promise<void> {
    const { db, storage, provider, config } = this.deps
    const started = Date.now()
    const job0 = this.get(id)
    const attempts = job0.attempts + 1
    const firstStart = job0.startedAt ?? new Date().toISOString()
    this.update(id, { status: 'running', stage: 'preparing', progress: PROGRESS.preparing, attempts, startedAt: firstStart })
    // every attempt shares one budget, so the customer's page (which waits a little longer) always hears how it ended
    const left = () => config.GENERATION_BUDGET_MS - (Date.now() - Date.parse(firstStart))

    try {
      const job = this.get(id)
      const assets = { storage, assetsDir: config.assetsDir }

      // a step other than place edits the picture it changes; its size is the room photo's, so the frame never moves
      const step = job.scene && job.scene.action !== 'place' ? job.scene : undefined
      const roomBytes = await loadImageByUrl(step?.baseImageUrl ?? job.roomPhotoUrl, assets).catch(() => {
        throw new ProviderError('INVALID_REQUEST', step ? 'base picture missing' : 'room photo missing')
      })
      const room = db.uploads.get(job.input.roomPhotoId)
      const roomSize = { width: room?.width ?? 1024, height: room?.height ?? 768 }

      // the model decides how many photos fit; the prompt is written for exactly the photos that are sent
      const { maxReferences } = await (provider.limits?.() ?? Promise.resolve({ maxReferences: 14 })).catch(() => ({ maxReferences: 3 }))
      // the model gets a lighter copy (1600 px): a third of the upload on a slow route, the same result; the output keeps the photo's size
      const roomForModel = await prepareReference(roomBytes, 1600).then((r) => r.data).catch(() => roomBytes)
      const images: ProviderImage[] = [{ role: 'room', mime: 'image/jpeg', data: roomForModel }]
      const effective = this.deps.settings?.effective()
      const or = effective?.openrouter
      // the room is measured while the reference photos are prepared, not before them
      const template = effective?.promptTemplate
      // measure the room when needed for prompt scale/analysis or for perspective footprint projection on a tapped spot
      const needsScene = !job.studio && Boolean(or) && ((!step && (template ?? DEFAULT_TEMPLATE).includes('{{room_analysis}}')) || (!step || step.action === 'add') && Boolean(job.scene?.spot))
      const scene = needsScene && or
        ? this.measure(job.input.roomPhotoId, () => (step ? loadImageByUrl(job.roomPhotoUrl, assets).catch(() => roomBytes) : Promise.resolve(roomBytes)), or)
        : Promise.resolve(null)
      let prompt: { text: string; version: string }
      let measured: RoomScene | null = null
      if (job.studio) {
        prompt = await this.studioRequest(job.studio, images, maxReferences, assets)
      } else if (step) {
        prompt = await this.stepRequest(step, job, images, maxReferences, assets)
        measured = await scene
        if (step.action === 'add' && measured?.perspective) {
          prompt = { ...prompt, text: `${prompt.text}\n\n${perspectiveSummary(measured.perspective)}` }
        }
      } else {
        const share = allocateReferences(maxReferences)
        const productCount = await this.attach(images, 'product', job.snapshot.product.images, share.product, assets, undefined, job.scene?.target?.mirror)
        const fabricCount = await this.attach(images, 'fabric', job.snapshot.fabric.images, share.fabric, assets, FABRIC_REF_EDGE)
        measured = await scene
        // the customer's own answer about the furniture already there wins over the category's rule, as in the prompt itself
        const keep = job.scene?.keepExisting
        const policy = keep === true ? 'none' : keep === false ? 'sofas' : job.snapshot.guidance?.existing
        const roomAnalysis = measured ? describeScene(measured, { name: job.snapshot.product.name, dimensions: effectiveDimensions(job.snapshot.product, job.snapshot.guidance) }, policy, { spotChosen: Boolean(job.scene?.spot) }).slice(0, 1400) : ''
        prompt = buildPrompt({
          product: job.snapshot.product, guidance: job.snapshot.guidance, fabric: job.snapshot.fabric, productImageCount: productCount, fabricImageCount: fabricCount,
          notes: job.input.notes, profile: job.input.profile, roomAnalysis, keepExisting: job.scene?.keepExisting,
        }, template)
      }

      // a modular sofa: the plan of its arrangement after the photos, and the block that explains it (also for an add)
      const built = !job.studio && (!step || step.action === 'add') ? (job.scene?.target?.product ?? job.snapshot.product) : undefined
      if (built?.arrangement) {
        const guide = await arrangementGuide(built, Boolean(job.scene?.target?.mirror), images.length + 1)
        if (guide) {
          if (guide.image) images.push(guide.image)
          prompt = { ...prompt, text: `${prompt.text}\n\n${guide.text}` }
        }
      }

      // the customer tapped where the piece goes: a copy of the base picture with a ring + perspective floor footprint
      const spot = job.scene?.spot
      if (spot && !job.studio && (!step || step.action === 'add')) {
        const dims = built ? effectiveDimensions(built, step?.target?.guidance ?? job.snapshot.guidance) : undefined
        const marked = await markSpot(roomBytes, spot, 1024, { dimensions: dims, perspective: measured?.perspective }).catch(() => null)
        if (marked) {
          images.push({ role: 'guide', mime: 'image/jpeg', data: marked })
          prompt = {
            ...prompt,
            text: `${prompt.text}\n\n${spotRule(spot, images.length, { aspect: roomSize.width / Math.max(1, roomSize.height), dimensions: dims, perspective: measured?.perspective })}`,
          }
        }
      }

      this.update(id, { requestedModel: this.deps.settings?.effective().openrouter.imageModel })
      this.setStage(id, 'composing')
      const timeoutMs = Math.max(10_000, Math.min(config.GENERATION_TIMEOUT_MS, left() - 3000))
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      let output
      try {
        output = await provider.generate({ prompt: prompt.text, images, size: roomSize, timeoutMs, signal: controller.signal, preferFallback: attempts >= config.GENERATION_MAX_ATTEMPTS })
      } finally {
        clearTimeout(timer)
      }

      this.setStage(id, 'finishing')
      const final = await finalizeResult(output.image, roomSize).catch((e: unknown) => {
        throw new ProviderError('NO_IMAGE', e instanceof Error ? e.message : 'bad output')
      })
      const saved = await storage.put(`generated/${id}.jpg`, final.data)

      this.update(id, {
        status: 'succeeded', stage: 'done', progress: PROGRESS.done, finishedAt: new Date().toISOString(), error: null,
        result: { imageUrl: saved.url, width: final.width, height: final.height, model: output.model, promptVersion: prompt.version, guidanceHash: job.snapshot.guidance?.hash, durationMs: Date.now() - started, ...(output.costUsd !== undefined ? { costUsd: output.costUsd } : {}) },
      })
      const done = this.deps.db.generations.get(id)
      if (done) this.deps.onSucceeded?.(done)
    } catch (e) {
      const err = e instanceof ProviderError ? e : new ProviderError('UNKNOWN', e instanceof Error ? e.message : 'unknown')
      const log = [...(this.get(id).attemptErrors ?? []), { code: err.code, detail: err.message.slice(0, 200), at: new Date().toISOString() }].slice(-5)
      const wait = (BACKOFF_MS[attempts - 1] ?? 8000) * (this.deps.backoffScale ?? 1)
      if (err.retryable && attempts < config.GENERATION_MAX_ATTEMPTS && left() - wait >= MIN_ATTEMPT_MS) {
        this.update(id, { status: 'queued', stage: 'queued', progress: PROGRESS.queued, attemptErrors: log })
        this.active++ // keep idle() honest while waiting to retry
        setTimeout(() => {
          this.active--
          this.queue.push(id)
          this.pump()
        }, wait)
        return
      }
      // the admin sees every attempt, e.g. "1: ROUTE (ECONNRESET) · 2: TIMEOUT"
      const detail = log.length > 1 ? log.map((l, i) => `${i + 1}: ${l.code} (${l.detail.slice(0, 90)})`).join(' · ') : err.message
      this.update(id, { status: 'failed', stage: 'done', progress: PROGRESS.done, finishedAt: new Date().toISOString(), attemptErrors: log, error: { code: err.code, message: failureMessage(err.code), detail: detail.slice(0, 400) } })
    }
  }

  /** The guide image, then each piece's photos and fabric, and a prompt written for exactly what was attached. */
  private async studioRequest(info: StudioJobInfo, images: ProviderImage[], maxReferences: number, assets: { storage: Storage; assetsDir: string }) {
    const guide = await loadImageByUrl(info.guideUrl, assets).catch(() => {
      throw new ProviderError('INVALID_REQUEST', 'layout guide missing')
    })
    images.push({ role: 'guide', mime: 'image/jpeg', data: guide })
    const share = allocateStudioReferences(info.pieces, maxReferences)
    const counts: { product: number; fabric: number }[] = []
    for (const [i, piece] of info.pieces.entries()) {
      const product = await this.attach(images, 'product', piece.product.images, share[i].product, assets)
      const fabric = piece.fabric ? await this.attach(images, 'fabric', piece.fabric.images, share[i].fabric, assets) : 0
      counts.push({ product, fabric })
    }
    return buildStudioPrompt({ info, counts })
  }

  /** A step on an earlier picture: only the piece it is about is shown, so nothing can be mixed up with the others. */
  private async stepRequest(step: SceneInfo, job: GenerationJob, images: ProviderImage[], maxReferences: number, assets: { storage: Storage; assetsDir: string }) {
    const target = step.target
    const share = allocateReferences(maxReferences)
    // add shows the new piece and its fabric; fabric shows the piece (to find it) and the new cloth; remove only the piece
    const productCount = target && step.action !== 'edit' ? await this.attach(images, 'product', target.product.images, step.action === 'add' ? share.product : 1, assets, undefined, target.mirror) : 0
    const fabricCount = target?.fabric && (step.action === 'add' || step.action === 'fabric') ? await this.attach(images, 'fabric', target.fabric.images, share.fabric, assets, FABRIC_REF_EDGE) : 0
    return buildStepPrompt({
      action: step.action as 'add' | 'fabric' | 'remove' | 'edit', target, main: step.pieces[0], productImageCount: productCount, fabricImageCount: fabricCount,
      notes: job.input.notes, instruction: step.instruction, hasSpot: Boolean(step.spot),
    })
  }

  /** The room's measurement, once per photo and model (kept for half an hour, failures too, so a retry does not wait on it again). */
  private measure(uploadId: string, loadRoom: Buffer | (() => Promise<Buffer>), or: { analysisEnabled: boolean; analysisModel: string }): Promise<RoomScene | null> {
    if (!or.analysisEnabled) return Promise.resolve(null)
    const key = `${uploadId}|${or.analysisModel}`
    const hit = this.scenes.get(key)
    if (hit && Date.now() - hit.at < SCENE_TTL_MS) return hit.scene
    const scene = (typeof loadRoom === 'function' ? loadRoom() : Promise.resolve(loadRoom))
      .then((bytes) => prepareReference(bytes, 1024))
      .then((small) => measureRoom(small.data, 'image/jpeg', this.deps.settings!.openrouter(), { enabled: true, model: or.analysisModel }))
      .catch(() => null)
    this.scenes.set(key, { at: Date.now(), scene })
    if (this.scenes.size > SCENE_CACHE_MAX) this.scenes.delete(this.scenes.keys().next().value!)
    return scene
  }

  /** Loads up to `limit` reference images; missing files are skipped instead of failing the job. */
  private async attach(into: ProviderImage[], role: 'product' | 'fabric', urls: string[], limit: number, assets: { storage: Storage; assetsDir: string }, maxEdge?: number, mirror?: boolean): Promise<number> {
    let count = 0
    for (const url of urls) {
      if (count >= limit) break
      try {
        const ref = await prepareReference(await loadImageByUrl(url, assets), maxEdge)
        // the chaise on the other side: the photo itself is mirrored, which the model copies far more surely than words
        into.push({ role, mime: ref.mime, data: mirror ? await mirrorImage(ref.data) : ref.data })
        count++
      } catch {
        /* skip unreadable reference */
      }
    }
    return count
  }
}
