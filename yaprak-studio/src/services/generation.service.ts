import { uuid } from '@/lib/uuid'
import type { GenerationProgress, GenerationRequest, GenerationResult, GenerationStage, ProfileDraft, ScenePiece, StepAction } from '@/types/journey'
import { nextScene } from '@/lib/scene'
import { API_ENABLED, ApiError, apiFetch, apiUrl } from '@/lib/api'
import { delay } from './delay'

export class GenerationError extends Error {
  readonly code: string
  constructor(message: string, code: string) {
    super(message)
    this.code = code
  }
}

export type OnProgress = (progress: GenerationProgress) => void

/** One finished preview from this device, for the account page. */
export interface PastPreview {
  id: string
  imageUrl: string
  roomUrl?: string
  productName: string
  fabricName: string
  fabricHex: string
  createdAt: string
}

export interface IGenerationService {
  generate(request: GenerationRequest, versionNumber: number, onProgress?: OnProgress): Promise<GenerationResult>
  /** Previews built on this device, newest first. */
  listMine(): Promise<PastPreview[]>
}

/* ---------- offline mock: simulated stages, canned result ---------- */

const MOCK_STAGES: { stage: GenerationStage; percent: number; wait: number }[] = [
  { stage: 'preparing', percent: 20, wait: 600 },
  { stage: 'composing', percent: 60, wait: 1500 },
  { stage: 'finishing', percent: 90, wait: 700 },
]

export const mockGenerationService: IGenerationService = {
  listMine: async () => [],
  async generate(_request, versionNumber, onProgress) {
    for (const s of MOCK_STAGES) {
      onProgress?.({ stage: s.stage, percent: s.percent })
      await delay(null, s.wait)
    }
    onProgress?.({ stage: 'done', percent: 100 })
    return { versionNumber, imageUrl: '/images/result-compare.jpg', processingSeconds: 3, productId: _request.productId, fabricId: _request.fabricId, notes: _request.notes, jobId: uuid(), action: _request.action ?? 'place', scene: nextScene(_request), arrangementId: _request.arrangementId || undefined, arrangementMirror: (_request.arrangementId && _request.mirror) || undefined }
  },
}

/* ---------- real API: upload -> job -> poll ---------- */

interface UploadResponse { id: string; url: string }
interface JobResponse {
  id: string
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  stage: GenerationStage
  progress: number
  result: { imageUrl: string; durationMs: number; width?: number; height?: number } | null
  error: { code: string; message: string } | null
  product?: { id?: string; name: string }
  fabric?: { id?: string; name: string; hex: string }
  scene?: { action: StepAction; pieces: { product: { id: string; name: string }; fabric: { id: string; name: string; hex: string } | null; mirror: boolean }[] }
}

const pieceOf = (p: NonNullable<JobResponse['scene']>['pieces'][number]): ScenePiece => ({ productId: p.product.id, productName: p.product.name, fabricId: p.fabric?.id ?? null, fabricName: p.fabric?.name, fabricHex: p.fabric?.hex, mirror: p.mirror })

const POLL_MS = 1200
/** The server gives one picture 4 minutes in all (every retry included); the page waits longer, so it hears the end. */
const MAX_WAIT_MS = 6 * 60 * 1000
/** A phone on a weak connection misses some checks; only this long a silence ends the wait. */
const MAX_SILENCE_MS = 75 * 1000
const POLL_TIMEOUT_MS = 15 * 1000

/** Worth asking again: no connection, a request that hung, or the server restarting behind its proxy. */
const transient = (e: unknown) => (e instanceof ApiError && (e.status === 0 || e.status >= 500)) || (e instanceof DOMException && (e.name === 'AbortError' || e.name === 'TimeoutError'))

/** One more try for a step that failed on the way (the job request is safe to repeat: it carries one idempotency key). */
async function twice<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    if (!transient(e)) throw e
    await delay(null, 2000)
    return fn()
  }
}

function profileHint(p: ProfileDraft | undefined) {
  if (!p) return undefined
  return {
    type: p.type,
    dimensions: p.dimensions.length > 0 && p.dimensions.width > 0 ? { length: p.dimensions.length, width: p.dimensions.width } : undefined,
    naturalLight: p.naturalLight,
    stylePreference: p.stylePreference,
    colorPreferences: p.colorPreferences,
  }
}

async function roomFile(photo: GenerationRequest['roomPhoto']): Promise<File> {
  if (photo.file) return photo.file
  const res = await fetch(photo.url)
  if (!res.ok) throw new GenerationError('عکس اتاق خوانده نشد. دوباره آن را انتخاب کنید.', 'ROOM_PHOTO_UNREADABLE')
  const blob = await res.blob()
  return new File([blob], 'room.jpg', { type: blob.type || 'image/jpeg' })
}

interface JobListItem extends JobResponse {
  createdAt: string
  roomPhotoUrl: string
  product: { name: string }
  fabric: { name: string; hex: string }
}

export const httpGenerationService: IGenerationService = {
  async listMine() {
    const jobs = await apiFetch<JobListItem[]>('/api/generations')
    return jobs
      .filter((j) => j.status === 'succeeded' && j.result)
      .map((j) => ({ id: j.id, imageUrl: apiUrl(j.result!.imageUrl), roomUrl: j.roomPhotoUrl ? apiUrl(j.roomPhotoUrl) : undefined, productName: j.product.name, fabricName: j.fabric.name, fabricHex: j.fabric.hex, createdAt: j.createdAt }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },
  async generate(request, versionNumber, onProgress) {
    onProgress?.({ stage: 'queued', percent: 3 })

    const uploadRoom = async (): Promise<UploadResponse> => {
      const form = new FormData()
      form.append('file', await roomFile(request.roomPhoto))
      return apiFetch<UploadResponse>('/api/uploads', { method: 'POST', body: form })
    }
    const idempotencyKey = uuid()
    const start = (roomPhotoId: string) =>
      apiFetch<JobResponse>('/api/generations', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        json: {
          roomPhotoId, productId: request.productId, fabricId: request.fabricId || undefined, notes: request.notes || undefined, profile: profileHint(request.profile),
          action: request.action ?? 'place', parentJobId: request.parentJobId, piece: request.piece, mirror: request.mirror || undefined, arrangementId: request.arrangementId || undefined, keepExisting: request.keepExisting, instruction: request.instruction || undefined, spot: request.spot,
        },
      })

    // Edits reuse the photo that is already on the server; if it was cleaned up there, upload it once more.
    let upload: UploadResponse | undefined = request.roomPhoto.uploadId ? { id: request.roomPhoto.uploadId, url: request.roomPhoto.uploadUrl ?? '' } : undefined
    let created: JobResponse
    try {
      upload ??= await twice(uploadRoom)
      const roomId = upload.id
      created = await twice(() => start(roomId))
    } catch (e) {
      if (!(e instanceof ApiError) || e.code !== 'ROOM_PHOTO_NOT_FOUND') throw e
      upload = await twice(uploadRoom)
      const roomId = upload.id
      created = await twice(() => start(roomId))
    }

    const deadline = Date.now() + MAX_WAIT_MS
    let job = created
    let heardAt = Date.now()
    for (;;) {
      onProgress?.({ stage: job.stage, percent: job.progress })
      if (job.status === 'succeeded' && job.result) {
        return { versionNumber, imageUrl: apiUrl(job.result.imageUrl), width: job.result.width, height: job.result.height, beforeUrl: upload.url ? apiUrl(upload.url) : undefined, uploadId: upload.id, productId: request.productId, fabricId: request.fabricId, notes: request.notes, productName: job.product?.name, fabricName: job.fabric?.name, fabricHex: job.fabric?.hex, processingSeconds: Math.max(1, Math.round(job.result.durationMs / 1000)), jobId: job.id, action: job.scene?.action ?? request.action ?? 'place', scene: job.scene ? job.scene.pieces.map(pieceOf) : undefined, arrangementId: request.arrangementId || undefined, arrangementMirror: (request.arrangementId && request.mirror) || undefined }
      }
      if (job.status === 'failed') throw new GenerationError(job.error?.message ?? 'ساخت تصویر انجام نشد.', job.error?.code ?? 'UNKNOWN')
      if (Date.now() > deadline) throw new GenerationError('ساخت تصویر بیش از حد طول کشید. اگر کامل شود، در «حساب من › پیش‌نمایش‌های من» دیده می‌شود.', 'TIMEOUT')
      await delay(null, POLL_MS)
      try {
        job = await apiFetch<JobResponse>(`/api/generations/${created.id}`, { signal: AbortSignal.timeout(POLL_TIMEOUT_MS) })
        heardAt = Date.now()
      } catch (e) {
        // the picture is still being made on the server: a missed check on a weak connection is not a failure
        if (!transient(e)) throw e
        if (Date.now() - heardAt > MAX_SILENCE_MS) throw new GenerationError('اتصال اینترنت شما قطع شد. ساخت تصویر روی سرور ادامه دارد؛ بعد از وصل شدن، آن را در «حساب من › پیش‌نمایش‌های من» ببینید.', 'NETWORK')
      }
    }
  },
}

export const generationService: IGenerationService = API_ENABLED ? httpGenerationService : mockGenerationService
