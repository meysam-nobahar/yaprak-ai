export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface ChatRequest {
  system: string
  messages: ChatTurn[]
  signal?: AbortSignal
}

export type ChatErrorCode = 'UNAVAILABLE' | 'RATE_LIMIT' | 'AUTH' | 'TIMEOUT' | 'UNKNOWN'

export class ChatError extends Error {
  readonly code: ChatErrorCode
  constructor(code: ChatErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

export interface ChatProvider {
  readonly name: string
  readonly model: string
  /** Yields text fragments as they arrive. */
  stream(req: ChatRequest): AsyncGenerator<string>
}
