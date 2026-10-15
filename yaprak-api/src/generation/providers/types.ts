import type { ImageRole } from '../prompts'

export interface ProviderImage {
  role: ImageRole
  mime: string
  data: Buffer
}

export interface ProviderRequest {
  prompt: string
  /** Order is the order sent to the model; index 0 is the room photo. */
  images: ProviderImage[]
  timeoutMs: number
  signal?: AbortSignal
  /** Pixel size of the customer's room photo: the output should keep its shape. */
  size?: { width: number; height: number }
}

export interface ProviderResult {
  image: Buffer
  mime: string
  model: string
  /** Cost of this one picture in USD, when the service reports it. */
  costUsd?: number
}

export type ProviderErrorCode = 'RATE_LIMIT' | 'TIMEOUT' | 'UNAVAILABLE' | 'SAFETY_BLOCKED' | 'NO_IMAGE' | 'INVALID_REQUEST' | 'QUOTA' | 'AUTH' | 'UNKNOWN'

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
  /** How many reference photos the current model takes (room photo included); the job keeps within it. */
  limits?(): Promise<{ maxReferences: number }>
  generate(req: ProviderRequest): Promise<ProviderResult>
}
