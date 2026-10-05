import type { ImageRole } from '../prompts'

export interface ProviderImage {
  role: ImageRole
  mime: string
  data: Buffer
  /** Publicly reachable URL of the same image, when the server is public. Providers may use it instead of uploading `data`. */
  url?: string
}

export interface ProviderRequest {
  prompt: string
  /** Order is the order sent to the model; index 0 is the room photo. */
  images: ProviderImage[]
  timeoutMs: number
  signal?: AbortSignal
}

export interface ProviderResult {
  image: Buffer
  mime: string
  model: string
}

export type ProviderErrorCode = 'RATE_LIMIT' | 'TIMEOUT' | 'UNAVAILABLE' | 'SAFETY_BLOCKED' | 'NO_IMAGE' | 'INVALID_REQUEST' | 'QUOTA' | 'UNKNOWN'

const RETRYABLE: ProviderErrorCode[] = ['RATE_LIMIT', 'TIMEOUT', 'UNAVAILABLE']

export class ProviderError extends Error {
  readonly retryable: boolean
  constructor(
    public readonly code: ProviderErrorCode,
    message: string
  ) {
    super(message)
    this.retryable = RETRYABLE.includes(code)
  }
}

export interface ImageProvider {
  readonly name: string
  generate(req: ProviderRequest): Promise<ProviderResult>
}
