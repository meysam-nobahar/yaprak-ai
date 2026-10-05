import type { GenerationProgress, GenerationRequest, GenerationResult, GenerationStage, ProfileDraft } from '@/types/journey'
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

export interface IGenerationService {
  generate(request: GenerationRequest, versionNumber: number, onProgress?: OnProgress): Promise<GenerationResult>
}

/* ---------- offline mock: simulated stages, canned result ---------- */

const MOCK_STAGES: { stage: GenerationStage; percent: number; wait: number }[] = [
  { stage: 'preparing', percent: 20, wait: 600 },
  { stage: 'composing', percent: 60, wait: 1500 },
  { stage: 'finishing', percent: 90, wait: 700 },
]

export const mockGenerationService: IGenerationService = {
  async generate(_request, versionNumber, onProgress) {
    for (const s of MOCK_STAGES) {
      onProgress?.({ stage: s.stage, percent: s.percent })
      await delay(null, s.wait)
    }
    onProgress?.({ stage: 'done', percent: 100 })
    return { versionNumber, imageUrl: '/images/result-compare.jpg', processingSeconds: 3, productId: _request.productId, fabricId: _request.fabricId, notes: _request.notes }
  },
}

/* ---------- real API: upload -> job -> poll ---------- */

interface UploadResponse { id: string; url: string }
interface JobResponse {
  id: string
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  stage: GenerationStage
  progress: number
  result: { imageUrl: string; durationMs: number } | null
  error: { code: string; message: string } | null
}

const POLL_MS = 1200
const MAX_WAIT_MS = 3 * 60 * 1000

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

export const httpGenerationService: IGenerationService = {
  async generate(request, versionNumber, onProgress) {
    onProgress?.({ stage: 'queued', percent: 3 })

    const uploadRoom = async (): Promise<UploadResponse> => {
      const form = new FormData()
      form.append('file', await roomFile(request.roomPhoto))
      return apiFetch<UploadResponse>('/api/uploads', { method: 'POST', body: form })
    }
    const start = (roomPhotoId: string) =>
      apiFetch<JobResponse>('/api/generations', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        json: { roomPhotoId, productId: request.productId, fabricId: request.fabricId, notes: request.notes || undefined, profile: profileHint(request.profile) },
      })

    // Edits reuse the photo that is already on the server; if it was cleaned up there, upload it once more.
    let upload: UploadResponse | undefined = request.roomPhoto.uploadId ? { id: request.roomPhoto.uploadId, url: request.roomPhoto.uploadUrl ?? '' } : undefined
    let created: JobResponse
    try {
      created = await start((upload ??= await uploadRoom()).id)
    } catch (e) {
      if (!(e instanceof ApiError) || e.code !== 'ROOM_PHOTO_NOT_FOUND') throw e
      upload = await uploadRoom()
      created = await start(upload.id)
    }

    const deadline = Date.now() + MAX_WAIT_MS
    let job = created
    for (;;) {
      onProgress?.({ stage: job.stage, percent: job.progress })
      if (job.status === 'succeeded' && job.result) {
        return { versionNumber, imageUrl: apiUrl(job.result.imageUrl), beforeUrl: upload.url ? apiUrl(upload.url) : undefined, uploadId: upload.id, productId: request.productId, fabricId: request.fabricId, notes: request.notes, processingSeconds: Math.max(1, Math.round(job.result.durationMs / 1000)) }
      }
      if (job.status === 'failed') throw new GenerationError(job.error?.message ?? 'ساخت تصویر انجام نشد.', job.error?.code ?? 'UNKNOWN')
      if (Date.now() > deadline) throw new GenerationError('ساخت تصویر بیش از حد طول کشید. دوباره امتحان کنید.', 'TIMEOUT')
      await delay(null, POLL_MS)
      job = await apiFetch<JobResponse>(`/api/generations/${created.id}`)
    }
  },
}

export const generationService: IGenerationService = API_ENABLED ? httpGenerationService : mockGenerationService
