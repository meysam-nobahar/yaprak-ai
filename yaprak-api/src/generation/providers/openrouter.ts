import { ProviderError } from './types'
import type { ImageProvider, ProviderRequest, ProviderResult } from './types'

interface ORImagePart {
  type?: string
  image_url?: { url?: string }
}
interface ORResponse {
  choices?: { finish_reason?: string; message?: { content?: unknown; images?: ORImagePart[] } }[]
  error?: { code?: number | string; message?: string; metadata?: { reasons?: string[] } }
}

export interface OpenRouterOptions {
  apiKey: string
  model: string
  baseUrl?: string
  fetchImpl?: typeof fetch
}

/**
 * Image generation / editing over OpenRouter's OpenAI-compatible chat endpoint.
 * Request: one user message = text + the input photos as data URLs, `modalities: ['image', 'text']`.
 * Response: the picture arrives in `choices[0].message.images[].image_url.url` (a data URL).
 */
export class OpenRouterProvider implements ImageProvider {
  readonly name = 'openrouter'
  private readonly baseUrl: string
  private readonly doFetch: typeof fetch

  constructor(private readonly opts: OpenRouterOptions) {
    this.baseUrl = (opts.baseUrl ?? 'https://openrouter.ai/api/v1').replace(/\/+$/, '')
    this.doFetch = opts.fetchImpl ?? fetch
  }

  async generate(req: ProviderRequest): Promise<ProviderResult> {
    const body = {
      model: this.opts.model,
      modalities: ['image', 'text'],
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: req.prompt },
            ...req.images.map((i) => ({ type: 'image_url', image_url: { url: `data:${i.mime};base64,${i.data.toString('base64')}` } })),
          ],
        },
      ],
    }

    let res: Response
    try {
      res = await this.doFetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${this.opts.apiKey}`, 'content-type': 'application/json', 'x-title': 'YAPRAK AI Studio' },
        body: JSON.stringify(body),
        signal: req.signal,
      })
    } catch (e) {
      if (req.signal?.aborted || (e instanceof Error && e.name === 'AbortError')) throw new ProviderError('TIMEOUT', 'request timed out')
      throw new ProviderError('UNAVAILABLE', e instanceof Error ? e.message : 'network error')
    }

    const json = (await res.json().catch(() => ({}))) as ORResponse
    const status = res.ok ? Number(json.error?.code) || 0 : res.status
    if (json.error || !res.ok) {
      const msg = json.error?.message ?? `HTTP ${res.status}`
      if (status === 402) throw new ProviderError('QUOTA', `OpenRouter credits exhausted: ${msg}`)
      if (status === 429) throw new ProviderError('RATE_LIMIT', msg)
      if (status === 408) throw new ProviderError('TIMEOUT', msg)
      if (status === 403 && json.error?.metadata?.reasons) throw new ProviderError('SAFETY_BLOCKED', `moderation: ${json.error.metadata.reasons.join(', ')}`)
      if (status >= 500 || status === 502 || status === 503) throw new ProviderError('UNAVAILABLE', msg)
      throw new ProviderError('INVALID_REQUEST', `HTTP ${status || res.status}: ${msg}`)
    }

    const choice = json.choices?.[0]
    if (choice?.finish_reason === 'content_filter') throw new ProviderError('SAFETY_BLOCKED', 'finish: content_filter')

    const parts: ORImagePart[] = [...(choice?.message?.images ?? [])]
    if (Array.isArray(choice?.message?.content)) parts.push(...(choice.message.content as ORImagePart[]))
    for (const part of parts) {
      const url = part.image_url?.url
      if (!url) continue
      const m = /^data:([^;,]+);base64,(.+)$/s.exec(url)
      if (m) return { image: Buffer.from(m[2], 'base64'), mime: m[1], model: this.opts.model }
      if (/^https:\/\//.test(url)) {
        const img = await this.doFetch(url, { signal: req.signal }).catch(() => undefined)
        if (img?.ok) return { image: Buffer.from(await img.arrayBuffer()), mime: img.headers.get('content-type') ?? 'image/png', model: this.opts.model }
      }
    }
    throw new ProviderError('NO_IMAGE', 'response contained no image')
  }
}
