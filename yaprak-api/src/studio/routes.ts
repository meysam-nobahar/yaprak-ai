import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { resolveGuidance } from '../catalog/categories'
import type { GenerationJob, Product, Upload } from '../contracts'
import { badRequest, notFound } from '../lib/errors'
import { normalizeUpload } from '../lib/image'
import type { Ctx } from '../routes/context'
import { readUpload } from '../routes/public'
import { MASK_COLORS, StudioRenderSchema, StudioSceneInputSchema } from './types'
import type { StudioJobPiece, StudioScene } from './types'

const MAX_MODEL_BYTES = 10 * 1024 * 1024

/** A binary glTF file starts with "glTF", version 2, and states its own length. */
export function isGlb(buf: Buffer): boolean {
  return buf.length >= 12 && buf.readUInt32LE(0) === 0x46546c67 && buf.readUInt32LE(4) === 2 && buf.readUInt32LE(8) === buf.length
}

const renderView = (j: GenerationJob) => ({
  id: j.id,
  status: j.status,
  progress: j.progress,
  method: j.studio?.method ?? 'proxy',
  imageUrl: j.result?.imageUrl ?? null,
  guideUrl: j.studio?.guideUrl ?? null,
  width: j.result?.width ?? null,
  height: j.result?.height ?? null,
  savedToCustomer: Boolean(j.customerId),
  error: j.error ? { code: j.error.code, message: j.error.message } : null,
  createdAt: j.createdAt,
})

/** The layout studio: the team places pieces in 3D on a room photo or an empty stage and has the AI render it. */
export function registerStudio(admin: FastifyInstance, { db, storage, jobs }: Ctx) {
  const scene = (id: string) => {
    const s = db.studioScenes.get(id)
    if (!s) throw notFound('صحنه پیدا نشد.')
    return s
  }
  const rendersOf = (id: string) => db.generations.filter((j) => j.studio?.sceneId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const customerName = (id?: string | null) => (id ? db.customers.get(id)?.name || db.customers.get(id)?.mobile || null : null)

  const summary = (s: StudioScene) => {
    const done = rendersOf(s.id).find((j) => j.status === 'succeeded')
    return {
      id: s.id, title: s.title, background: s.background, customerId: s.customerId ?? null, customerName: customerName(s.customerId),
      items: s.items.length, coverUrl: done?.result?.imageUrl ?? (s.background.kind === 'room' ? s.background.url : null),
      createdBy: s.createdBy, createdAt: s.createdAt, updatedAt: s.updatedAt,
    }
  }
  const full = (s: StudioScene) => ({ ...s, customerName: customerName(s.customerId), renders: rendersOf(s.id).map(renderView) })

  /** Checks what a scene points at, so a stale product or a foreign photo is refused when saved, not when rendered. */
  const validate = (input: z.infer<typeof StudioSceneInputSchema>) => {
    if (input.customerId && !db.customers.get(input.customerId)) throw badRequest('CUSTOMER_NOT_FOUND', 'مشتری پیدا نشد.')
    if (input.background.kind === 'room') {
      const up = db.uploads.get(input.background.uploadId)
      if (!up || (up.scope !== 'room' && up.scope !== 'studio')) throw badRequest('ROOM_PHOTO_NOT_FOUND', 'عکس اتاق پیدا نشد.')
      input.background = { kind: 'room', uploadId: up.id, url: up.url, width: up.width, height: up.height }
    }
    for (const it of input.items) {
      const p = db.products.get(it.productId)
      if (!p) throw badRequest('PRODUCT_NOT_FOUND', 'یکی از محصول‌های چیدمان پیدا نشد.')
      if (it.fabricId && !db.fabrics.get(it.fabricId)) throw badRequest('FABRIC_NOT_FOUND', 'یکی از پارچه‌های چیدمان پیدا نشد.')
    }
    if (new Set(input.items.map((i) => i.id)).size !== input.items.length) throw badRequest('DUPLICATE_ITEM', 'شناسهٔ قطعه‌ها تکراری است.')
    return input
  }

  admin.get('/api/admin/studio/scenes', async () => db.studioScenes.list().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(summary))

  admin.post('/api/admin/studio/scenes', async (req, reply) => {
    const input = validate(StudioSceneInputSchema.parse(req.body))
    const now = new Date().toISOString()
    const s: StudioScene = { ...input, id: `scn_${randomUUID().replace(/-/g, '').slice(0, 16)}`, createdBy: req.adminUser?.name ?? 'تیم یاپراک', createdAt: now, updatedAt: now }
    db.studioScenes.upsert(s)
    return reply.code(201).send(full(s))
  })

  admin.get<{ Params: { id: string } }>('/api/admin/studio/scenes/:id', async (req) => full(scene(req.params.id)))

  admin.put<{ Params: { id: string } }>('/api/admin/studio/scenes/:id', async (req) => {
    const old = scene(req.params.id)
    const input = validate(StudioSceneInputSchema.parse(req.body))
    const next: StudioScene = { ...old, ...input, updatedAt: new Date().toISOString() }
    db.studioScenes.upsert(next)
    return full(next)
  })

  admin.delete<{ Params: { id: string } }>('/api/admin/studio/scenes/:id', async (req) => {
    scene(req.params.id)
    db.studioScenes.remove(req.params.id)
    return { ok: true }
  })

  /** Room photos, stage renders and guide images of the studio. */
  admin.post('/api/admin/studio/uploads', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    const img = await normalizeUpload(await readUpload(req))
    const id = `up_${randomUUID().replace(/-/g, '').slice(0, 20)}`
    const saved = await storage.put(`studio/${id}.jpg`, img.data)
    const upload: Upload = { id, url: saved.url, width: img.width, height: img.height, mime: img.mime, size: img.data.length, scope: 'studio', clientId: 'staff-studio', createdAt: new Date().toISOString() }
    db.uploads.upsert(upload)
    return reply.code(201).send({ id, url: upload.url, width: upload.width, height: upload.height })
  })

  /** Room photos a customer already has: their own uploads behind their previews, and the ones the team took for them. */
  admin.get<{ Params: { id: string } }>('/api/admin/studio/customers/:id/rooms', async (req) => {
    const c = db.customers.get(req.params.id)
    if (!c) throw notFound('مشتری پیدا نشد.')
    const ids = new Set(db.generations.filter((j) => j.customerId === c.id && !j.studio).map((j) => j.input.roomPhotoId))
    const ups = db.uploads.filter((u) => u.scope === 'room' && (ids.has(u.id) || u.clientId === `staff-${c.id}`))
    return ups.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((u) => ({ id: u.id, url: u.url, width: u.width, height: u.height, createdAt: u.createdAt }))
  })

  admin.post<{ Params: { id: string } }>('/api/admin/studio/scenes/:id/renders', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const s = scene(req.params.id)
    const body = StudioRenderSchema.parse(req.body)
    const guide = db.uploads.get(body.guideUploadId)
    if (!guide || guide.scope !== 'studio') throw badRequest('GUIDE_NOT_FOUND', 'تصویر راهنما پیدا نشد.')
    const base = db.uploads.get(body.baseUploadId)
    if (!base) throw badRequest('BASE_NOT_FOUND', 'تصویر پایه پیدا نشد.')
    if (s.background.kind === 'room' ? base.id !== s.background.uploadId : base.scope !== 'studio') throw badRequest('BASE_MISMATCH', 'تصویر پایه با زمینهٔ صحنه یکی نیست.')
    if (body.saveToCustomer && !s.customerId) throw badRequest('NO_CUSTOMER', 'این صحنه به مشتری‌ای وصل نیست.')

    const categories = db.categories.list()
    const pieces: StudioJobPiece[] = body.items.map((m, i) => {
      const item = s.items.find((x) => x.id === m.itemId)
      if (!item) throw badRequest('ITEM_NOT_FOUND', 'چیدمان تغییر کرده است؛ صفحه را دوباره باز کنید.')
      const p = db.products.get(item.productId)
      if (!p) throw badRequest('PRODUCT_NOT_FOUND', 'یکی از محصول‌های چیدمان پیدا نشد.')
      const f = item.fabricId ? db.fabrics.get(item.fabricId) : undefined
      return {
        product: { id: p.id, name: p.name, category: p.category, seats: p.seats, aiNotes: p.aiNotes || undefined, dimensions: p.dimensions, images: [...new Set([...p.referenceImages, ...p.images])] },
        guidance: resolveGuidance(categories, p.categoryId),
        fabric: f ? { id: f.id, name: f.name, hex: f.hex, properties: f.properties, images: [...new Set(f.textures.length ? f.textures : f.texture ? [f.texture] : [])] } : undefined,
        region: m.region, turn: m.turn, distance: m.distance, mirror: item.mirror,
        color: s.method === 'mask' ? MASK_COLORS[i % MASK_COLORS.length] : undefined,
      }
    })

    const customerId = body.saveToCustomer ? s.customerId ?? undefined : undefined
    const job = jobs.createStudio({
      clientId: customerId ? `staff-${customerId}` : 'staff-studio',
      customerId,
      base: { id: base.id, url: base.url },
      info: { sceneId: s.id, method: s.method, stage: s.background.kind === 'stage' ? s.background.tone : undefined, removeExisting: s.removeExisting, guideUrl: guide.url, notes: s.notes || undefined, pieces },
    })
    return reply.code(202).send(renderView(job))
  })

  admin.get<{ Params: { jobId: string } }>('/api/admin/studio/renders/:jobId', async (req) => {
    const j = db.generations.get(req.params.jobId)
    if (!j?.studio) throw notFound('رندر پیدا نشد.')
    return renderView(j)
  })

  /** Puts a finished render into a product's gallery (it is never sent to the image model as a reference). */
  admin.post<{ Params: { jobId: string } }>('/api/admin/studio/renders/:jobId/to-product', async (req) => {
    const { productId } = z.object({ productId: z.string().min(1) }).parse(req.body)
    const j = db.generations.get(req.params.jobId)
    if (!j?.studio || !j.result) throw notFound('رندر آماده‌ای پیدا نشد.')
    const p = db.products.get(productId)
    if (!p) throw notFound('محصول پیدا نشد.')
    if (p.images.includes(j.result.imageUrl)) return p
    if (p.images.length >= 12) throw badRequest('GALLERY_FULL', 'گالری این محصول پر است (حداکثر ۱۲ عکس).')
    const next: Product = { ...p, images: [...p.images, j.result.imageUrl], updatedAt: new Date().toISOString() }
    return db.products.upsert(next)
  })

  /** A 3D model for a product (binary glTF). */
  admin.post('/api/admin/uploads/model', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const buf = await readUpload(req)
    if (buf.length > MAX_MODEL_BYTES) throw badRequest('FILE_TOO_LARGE', 'حجم مدل باید حداکثر ۱۰ مگابایت باشد.')
    if (!isGlb(buf)) throw badRequest('UNSUPPORTED_TYPE', 'فقط فایل GLB (glTF دودویی، نسخهٔ ۲) پذیرفته می‌شود.')
    const id = randomUUID().replace(/-/g, '').slice(0, 20)
    const saved = await storage.put(`models/${id}.glb`, buf)
    return reply.code(201).send({ url: saved.url, size: buf.length })
  })
}
