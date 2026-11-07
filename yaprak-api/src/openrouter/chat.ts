import { ChatError } from '../chat/types'
import type { ChatProvider, ChatRequest } from '../chat/types'
import { OpenRouterError } from './errors'
import type { OpenRouterClient } from './client'

const KIND_TO_CODE: Record<OpenRouterError['kind'], ChatError['code']> = {
  AUTH: 'AUTH',
  QUOTA: 'UNAVAILABLE',
  MODERATION: 'UNKNOWN',
  RATE_LIMIT: 'RATE_LIMIT',
  TIMEOUT: 'TIMEOUT',
  UNAVAILABLE: 'UNAVAILABLE',
  ROUTE: 'UNAVAILABLE',
  RELAY: 'AUTH',
  BAD_REQUEST: 'UNKNOWN',
  NO_OUTPUT: 'UNAVAILABLE',
}

/**
 * The assistant's chat over OpenRouter. The fallback model is OpenRouter's own `models` list, so the switch
 * happens on their side (before the first word), in one request, and we never mix two models' words.
 */
export class OpenRouterChat implements ChatProvider {
  readonly name = 'openrouter'

  constructor(
    private readonly client: OpenRouterClient,
    readonly model: string,
    private readonly fallbackModel?: string,
    private readonly maxTokens = 600,
  ) {}

  async *stream(req: ChatRequest): AsyncGenerator<string> {
    const models = [this.model, ...(this.fallbackModel && this.fallbackModel !== this.model ? [this.fallbackModel] : [])]
    try {
      yield* this.client.streamChat({
        models,
        maxTokens: this.maxTokens,
        temperature: 0.6,
        messages: [{ role: 'system', content: req.system }, ...req.messages],
        signal: req.signal,
      })
    } catch (e) {
      if (e instanceof ChatError) throw e
      if (e instanceof OpenRouterError) throw new ChatError(KIND_TO_CODE[e.kind], e.message)
      throw new ChatError('UNKNOWN', e instanceof Error ? e.message : 'chat failed')
    }
  }
}
