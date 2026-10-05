import { ProviderError } from './types'
import type { ImageProvider, ProviderRequest, ProviderResult } from './types'

interface GeminiPart {
  text?: string
  inlineData?: { mimeType?: string; data?: string }
  inline_data?: { mime_type?: string; data?: string }
}
interface GeminiResponse {
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: string }[]
  promptFeedback?: { blockReason?: string }
  error?: { code?: number; message?: string; status?: string }
}

const BLOCK_FINISH = new Set(['SAFETY', 'IMAGE_SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION'])

export interface GeminiOptions {
  apiKey: string
  model: string
  baseUrl?: string
  fetchImpl?: typeof fetch
}

/**
 * Google Gemini image model over REST (no SDK, so the contract is visible and testable).
 * Request: parts = [text, ...inline_data images]; responseModalities = TEXT + IMAGE.
 * Written without live API access: verify the model id and response shape against Google's current docs.
 */
export class GeminiProvider implements ImageProvider {
  readonly name = 'gemini'
  private readonly baseUrl: string
  private readonly doFetch: typeof fetch

  constructor(private readonly opts: GeminiOptions) {
    this.baseUrl = opts.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta'
    this.doFetch = opts.fetchImpl ?? fetch
  }

  async generate(req: ProviderRequest): Promise<ProviderResult> {
    const body = {
      contents: [
        {
          role: 'user',
          parts: [
            { text: req.prompt },
            ...req.images.map((i) => ({ inline_data: { mime_type: i.mime, data: i.data.toString('base64') } })),
          ],
        },
      ],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    }

    let res: Response
    try {
      res = await this.doFetch(`${this.baseUrl}/models/${encodeURIComponent(this.opts.model)}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.opts.apiKey },
        body: JSON.stringify(body),
        signal: req.signal,
      })
    } catch (e) {
      if (req.signal?.aborted || (e instanceof Error && e.name === 'AbortError')) throw new ProviderError('TIMEOUT', 'request timed out')
      throw new ProviderError('UNAVAILABLE', e instanceof Error ? e.message : 'network error')
    }

    const json = (await res.json().catch(() => ({}))) as GeminiResponse

    if (!res.ok) {
      const msg = json.error?.message ?? `HTTP ${res.status}`
      if (res.status === 429) throw new ProviderError('RATE_LIMIT', msg)
      if (res.status >= 500) throw new ProviderError('UNAVAILABLE', msg)
      throw new ProviderError('INVALID_REQUEST', msg)
    }

    if (json.promptFeedback?.blockReason) throw new ProviderError('SAFETY_BLOCKED', `blocked: ${json.promptFeedback.blockReason}`)

    const candidate = json.candidates?.[0]
    if (candidate?.finishReason && BLOCK_FINISH.has(candidate.finishReason)) throw new ProviderError('SAFETY_BLOCKED', `finish: ${candidate.finishReason}`)

    for (const part of candidate?.content?.parts ?? []) {
      const inline = part.inlineData ?? (part.inline_data ? { mimeType: part.inline_data.mime_type, data: part.inline_data.data } : undefined)
      if (inline?.data) return { image: Buffer.from(inline.data, 'base64'), mime: inline.mimeType ?? 'image/png', model: this.opts.model }
    }
    throw new ProviderError('NO_IMAGE', 'response contained no image part')
  }
}
