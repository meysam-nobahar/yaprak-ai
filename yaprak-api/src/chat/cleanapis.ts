import { ChatError } from './types'
import type { ChatProvider, ChatRequest } from './types'

export interface CleanApisOptions {
  apiKey: string
  model: string
  fallbackModel?: string
  baseUrl?: string
  fetchImpl?: typeof fetch
  maxTokens?: number
}

/** OpenAI-compatible chat completions (https://cleanapis.com/v1) with SSE streaming and one model fallback. */
export class CleanApisChat implements ChatProvider {
  readonly name = 'cleanapis'
  private readonly baseUrl: string
  private readonly doFetch: typeof fetch
  private readonly opts: CleanApisOptions

  constructor(opts: CleanApisOptions) {
    this.opts = opts
    this.baseUrl = (opts.baseUrl ?? 'https://cleanapis.com/v1').replace(/\/+$/, '')
    this.doFetch = opts.fetchImpl ?? fetch
  }

  get model() {
    return this.opts.model
  }

  async *stream(req: ChatRequest): AsyncGenerator<string> {
    const models = [this.opts.model, ...(this.opts.fallbackModel && this.opts.fallbackModel !== this.opts.model ? [this.opts.fallbackModel] : [])]
    let lastError: ChatError | undefined
    for (const model of models) {
      let started = false
      try {
        for await (const piece of this.once(model, req)) {
          started = true
          yield piece
        }
        return
      } catch (e) {
        lastError = e instanceof ChatError ? e : new ChatError('UNKNOWN', e instanceof Error ? e.message : 'chat failed')
        // Never switch models mid-answer, and never retry auth problems.
        if (started || lastError.code === 'AUTH' || req.signal?.aborted) throw lastError
      }
    }
    throw lastError ?? new ChatError('UNAVAILABLE', 'no model available')
  }

  private async *once(model: string, req: ChatRequest): AsyncGenerator<string> {
    let res: Response
    try {
      res = await this.doFetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${this.opts.apiKey}`, 'content-type': 'application/json', accept: 'text/event-stream' },
        body: JSON.stringify({
          model,
          stream: true,
          max_tokens: this.opts.maxTokens ?? 600,
          temperature: 0.6,
          messages: [{ role: 'system', content: req.system }, ...req.messages],
        }),
        signal: req.signal,
      })
    } catch (e) {
      if (req.signal?.aborted) throw new ChatError('TIMEOUT', 'aborted')
      throw new ChatError('UNAVAILABLE', e instanceof Error ? e.message : 'network error')
    }

    if (!res.ok || !res.body) {
      if (res.status === 401 || res.status === 403) throw new ChatError('AUTH', 'api key rejected')
      if (res.status === 429) throw new ChatError('RATE_LIMIT', 'rate limited')
      throw new ChatError('UNAVAILABLE', `HTTP ${res.status}`)
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let produced = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let nl: number
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim()
        buffer = buffer.slice(nl + 1)
        if (!line.startsWith('data:')) continue
        const payload = line.slice(5).trim()
        if (payload === '[DONE]') {
          if (produced === 0) throw new ChatError('UNAVAILABLE', 'empty answer')
          return
        }
        let json: { choices?: { delta?: { content?: string } }[]; error?: { message?: string; code?: string } }
        try {
          json = JSON.parse(payload)
        } catch {
          continue // keep-alive or partial line
        }
        // The gateway reports upstream problems (billing, quota...) inside the stream.
        if (json.error) throw new ChatError(/auth|key/i.test(json.error.message ?? '') ? 'AUTH' : 'UNAVAILABLE', json.error.message ?? 'upstream error')
        const piece = json.choices?.[0]?.delta?.content
        if (piece) {
          produced++
          yield piece
        }
      }
    }
    if (produced === 0) throw new ChatError('UNAVAILABLE', 'empty answer')
  }
}
