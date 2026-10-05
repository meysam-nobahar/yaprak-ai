import { API_ENABLED, apiFetch, apiUrl } from '@/lib/api'
import { delay } from './delay'

export interface UploadedImage {
  id: string
  url: string
  name: string
  size: number
  width?: number
  height?: number
}

export interface UploadOptions {
  onProgress?: (percent: number) => void
}

export interface IUploadService {
  upload(file: File, options?: UploadOptions): Promise<UploadedImage>
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export class UploadError extends Error {}

export function validateImage(file: File): void {
  if (!ACCEPTED_TYPES.includes(file.type)) throw new UploadError(`«${file.name}»: فقط JPG، PNG یا WebP پذیرفته می‌شود.`)
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError(`«${file.name}»: حجم عکس باید حداکثر ۱۰ مگابایت باشد.`)
}

function readSize(url: string): Promise<{ width: number; height: number } | undefined> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => resolve(undefined)
    img.src = url
  })
}

/** Browser-only mock: keeps the file as an object URL for the session. Swap for the HTTP uploader in phase 2. */
export const mockUploadService: IUploadService = {
  async upload(file, options) {
    validateImage(file)
    for (const p of [20, 55, 85]) {
      options?.onProgress?.(p)
      await delay(null, 120)
    }
    const url = URL.createObjectURL(file)
    const size = await readSize(url)
    options?.onProgress?.(100)
    return { id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, url, name: file.name, size: file.size, ...size }
  },
}

/** Catalog images (product gallery, fabric textures) go to the server; the server re-encodes and strips metadata. */
export const httpUploadService: IUploadService = {
  async upload(file, options) {
    validateImage(file)
    options?.onProgress?.(30)
    const form = new FormData()
    form.append('file', file)
    const saved = await apiFetch<{ id: string; url: string; width: number; height: number; size: number }>('/api/admin/uploads', { method: 'POST', body: form })
    options?.onProgress?.(100)
    return { id: saved.id, url: apiUrl(saved.url), name: file.name, size: saved.size, width: saved.width, height: saved.height }
  },
}

export const uploadService: IUploadService = API_ENABLED ? httpUploadService : mockUploadService
