import { OpenRouterError, fromErrorBody, fromResponse } from './errors'

/**
 * The one place that talks to OpenRouter. Everything else (image provider, chat, room analysis, the admin
 * panel's tests) goes through this class, so the key, the attribution headers, timeouts, error mapping and
 * the model-capability cache live in exactly one file.
 *
 * Endpoints used (https://openrouter.ai/docs):
 *  - POST /images                    dedicated image API: prompt + input_references, aspect_ratio, resolution, quality
 *  - GET  /images/models             which parameters each image model accepts (the capability list)
 *  - POST /chat/completions          text and vision, SSE streaming, `models` fallback list
 *  - GET  /key                       is the key valid, how much credit is left
 */

export const DEFAULT_BASE_URL = 'https://openrouter.ai/api/v1'
const CAPABILITY_TTL_MS = 10 * 60 * 1000

export interface ClientOptions {
  apiKey: string
  baseUrl?: string
  /** Sent as HTTP-Referer / X-OpenRouter-Title so the app shows up under its own name in OpenRouter's activity log. */
  referer?: string
  title?: string
  fetchImpl?: typeof fetch
  /** Sent with every request (the relay's key). */
  extraHeaders?: Record<string, string>
}

export interface Reference {
  mime: string
  data: Buffer
}

export interface ImageRequest {
  model: string
  prompt: string
  /** In the order the prompt talks about them. */
  references: Reference[]
  aspectRatio?: string
  resolution?: string
  quality?: string
  signal?: AbortSignal
  timeoutMs?: number
}

export interface ImageResult {
  image: Buffer
  mime: string
  model: string
  costUsd?: number
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string | { type: 'text'; text: string }[] | ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[]
}

/** A message in a conversation where the model calls tools. */
export type ToolChatMessage =
  | ChatMessage
  | { role: 'assistant'; content: string | null; tool_calls: { id: string; type: 'function'; function: { name: string; arguments: string } }[] }
  | { role: 'tool'; tool_call_id: string; content: string }

export interface ToolDefinition {
  type: 'function'
  function: { name: string; description: string; parameters: Record<string, unknown> }
}

export interface ToolChatRequest {
  models: string[]
  messages: ToolChatMessage[]
  tools: ToolDefinition[]
  maxTokens?: number
  temperature?: number
  signal?: AbortSignal
  timeoutMs?: number
}

export interface ToolChatResult {
  text: string
  calls: { id: string; name: string; arguments: string }[]
  model: string
  costUsd?: number
}

export interface ChatRequest {
  /** First is preferred; the rest are tried by OpenRouter in order if it fails (provider down, rate limit, refusal). */
  models: string[]
  messages: ChatMessage[]
  maxTokens?: number
  temperature?: number
  signal?: AbortSignal
  timeoutMs?: number
  /** Ask the model for one JSON object (used by the room analysis). */
  json?: boolean
  /** How much a reasoning model may think first; its thinking counts against maxTokens, so a short answer wants 'low'. */
  reasoning?: 'low' | 'medium' | 'high'
}

/** One entry of GET /images/models, reduced to what we use. */
export interface ImageModelInfo {
  id: string
  aspectRatios: string[]
  resolutions: string[]
  qualities: string[]
  maxReferences?: number
}

export interface KeyInfo {
  label?: string
  /** Credit left in USD; null = no limit set. */
  remaining: number | null
  usage: number
  isFreeTier: boolean
}

interface RawCapability {
  type?: string
  values?: string[]
  min?: number
  max?: number
}

/** Node's fetch hides the real reason in `cause` ("ECONNRESET", "ENOTFOUND"...); the panel shows it. */
function networkReason(e: unknown): string {
  if (!(e instanceof Error)) return 'network error'
  const cause = (e as Error & { cause?: { code?: string; message?: string } }).cause
  return [e.message, cause?.code ?? cause?.message].filter(Boolean).join(': ').slice(0, 200)
}

const dataUrl = (r: Reference) => `data:${r.mime};base64,${r.data.toString('base64')}`

/** Combines the caller's abort signal with a timeout (so a stuck provider never holds a worker). */
function withTimeout(signal: AbortSignal | undefined, ms: number | undefined): AbortSignal | undefined {
  if (!ms) return signal
  const t = AbortSignal.timeout(ms)
  return signal ? AbortSignal.any([signal, t]) : t
}

export class OpenRouterClient {
  private readonly base: string
  private readonly doFetch: typeof fetch
  private caps?: { at: number; byId: Map<string, ImageModelInfo> }

  constructor(private readonly opts: ClientOptions) {
    this.base = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '')
    this.doFetch = opts.fetchImpl ?? fetch
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      authorization: `Bearer ${this.opts.apiKey}`,
      'content-type': 'application/json',
      'x-openrouter-title': this.opts.title ?? 'YAPRAK AI Studio',
      ...(this.opts.referer ? { 'http-referer': this.opts.referer } : {}),
      ...(this.opts.extraHeaders ?? {}),
      ...extra,
    }
  }

  /** fetch + the three ways it fails: network, timeout/abort, HTTP error. Returns only successful responses. */
  private async send(path: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
    let res: Response
    try {
      res = await this.doFetch(`${this.base}${path}`, { ...init, signal })
    } catch (e) {
      if (signal?.aborted || (e instanceof Error && (e.name === 'AbortError' || e.name === 'TimeoutError'))) throw new OpenRouterError('TIMEOUT', 'request timed out or was cancelled')
      // no answer at all (refused, reset, DNS, TLS cut by a filter): the route failed, not OpenRouter
      throw new OpenRouterError('ROUTE', networkReason(e))
    }
    if (!res.ok) throw await fromResponse(res)
    return res
  }

  /* ---------- images ---------- */

  async generateImage(req: ImageRequest): Promise<ImageResult> {
    const body: Record<string, unknown> = {
      model: req.model,
      prompt: req.prompt,
      ...(req.references.length ? { input_references: req.references.map((r) => ({ type: 'image_url', image_url: { url: dataUrl(r) } })) } : {}),
      ...(req.aspectRatio ? { aspect_ratio: req.aspectRatio } : {}),
      ...(req.resolution ? { resolution: req.resolution } : {}),
      ...(req.quality ? { quality: req.quality } : {}),
    }
    const res = await this.send('/images', { method: 'POST', headers: this.headers(), body: JSON.stringify(body) }, withTimeout(req.signal, req.timeoutMs))
    const json = (await res.json().catch(() => ({}))) as { data?: { b64_json?: string; url?: string; media_type?: string }[]; usage?: { cost?: number }; error?: { code?: number; message?: string } }
    // A failure can also arrive inside a 200 body.
    if (json.error) throw fromErrorBody(Number(json.error.code) || 502, json)

    const first = json.data?.[0]
    if (first?.b64_json) return { image: Buffer.from(first.b64_json, 'base64'), mime: first.media_type ?? 'image/png', model: req.model, costUsd: json.usage?.cost }
    if (first?.url && /^https:\/\//.test(first.url)) {
      const img = await this.doFetch(first.url, { signal: withTimeout(req.signal, req.timeoutMs) }).catch(() => undefined)
      if (img?.ok) return { image: Buffer.from(await img.arrayBuffer()), mime: img.headers.get('content-type') ?? first.media_type ?? 'image/png', model: req.model, costUsd: json.usage?.cost }
    }
    throw new OpenRouterError('NO_OUTPUT', 'the response contained no image')
  }

  /** Capabilities of every image model (cached). Never throws: callers fall back to the curated catalog values. */
  async imageModels(): Promise<Map<string, ImageModelInfo>> {
    if (this.caps && Date.now() - this.caps.at < CAPABILITY_TTL_MS) return this.caps.byId
    try {
      const res = await this.send('/images/models', { headers: this.headers() }, AbortSignal.timeout(15_000))
      const json = (await res.json()) as { data?: { id: string; supported_parameters?: Record<string, RawCapability> }[] }
      const byId = new Map<string, ImageModelInfo>()
      for (const m of json.data ?? []) {
        const p = m.supported_parameters ?? {}
        byId.set(m.id, { id: m.id, aspectRatios: p.aspect_ratio?.values ?? [], resolutions: p.resolution?.values ?? [], qualities: p.quality?.values ?? [], maxReferences: p.input_references?.max })
      }
      this.caps = { at: Date.now(), byId }
      return byId
    } catch {
      return this.caps?.byId ?? new Map()
    }
  }

  /* ---------- chat ---------- */

  private chatBody(req: ChatRequest, stream: boolean): string {
    const [first, ...rest] = req.models
    return JSON.stringify({
      ...(rest.length ? { models: req.models } : { model: first }),
      stream,
      max_tokens: req.maxTokens ?? 600,
      temperature: req.temperature ?? 0.6,
      messages: req.messages,
      ...(req.json ? { response_format: { type: 'json_object' } } : {}),
      ...(req.reasoning ? { reasoning: { effort: req.reasoning } } : {}),
    })
  }

  /** The whole answer as one string (no streaming). */
  async completeChat(req: ChatRequest): Promise<string> {
    const res = await this.send('/chat/completions', { method: 'POST', headers: this.headers(), body: this.chatBody(req, false) }, withTimeout(req.signal, req.timeoutMs))
    const json = (await res.json().catch(() => ({}))) as { choices?: { message?: { content?: unknown } }[]; error?: { code?: number; message?: string } }
    if (json.error) throw fromErrorBody(Number(json.error.code) || 502, json)
    const content = json.choices?.[0]?.message?.content
    if (typeof content !== 'string' || !content.trim()) throw new OpenRouterError('NO_OUTPUT', 'empty answer')
    return content
  }

  /**
   * One step of a conversation in which the model may call functions (OpenAI-style tools). Returns its text and the
   * calls it wants made; the caller runs them and asks again with their results.
   */
  async chatWithTools(req: ToolChatRequest): Promise<ToolChatResult> {
    const [first, ...rest] = req.models
    const body = JSON.stringify({
      ...(rest.length ? { models: req.models } : { model: first }),
      max_tokens: req.maxTokens ?? 1200,
      temperature: req.temperature ?? 0.4,
      messages: req.messages,
      usage: { include: true },
      ...(req.tools.length ? { tools: req.tools, tool_choice: 'auto' } : {}),
    })
    const res = await this.send('/chat/completions', { method: 'POST', headers: this.headers(), body }, withTimeout(req.signal, req.timeoutMs ?? 90_000))
    const json = (await res.json().catch(() => ({}))) as {
      model?: string
      choices?: { message?: { content?: unknown; tool_calls?: { id?: string; function?: { name?: string; arguments?: string } }[] } }[]
      usage?: { cost?: number }
      error?: { code?: number; message?: string }
    }
    if (json.error) throw fromErrorBody(Number(json.error.code) || 502, json)
    const msg = json.choices?.[0]?.message
    const calls = (msg?.tool_calls ?? []).filter((c) => c.id && c.function?.name).map((c) => ({ id: c.id!, name: c.function!.name!, arguments: c.function!.arguments ?? '{}' }))
    const text = typeof msg?.content === 'string' ? msg.content : ''
    if (!text.trim() && calls.length === 0) throw new OpenRouterError('NO_OUTPUT', 'empty answer')
    return { text, calls, model: json.model ?? first, costUsd: json.usage?.cost }
  }

  /** Text pieces as they arrive (Server-Sent Events). */
  async *streamChat(req: ChatRequest): AsyncGenerator<string> {
    const res = await this.send(
      '/chat/completions',
      { method: 'POST', headers: this.headers({ accept: 'text/event-stream' }), body: this.chatBody(req, true) },
      withTimeout(req.signal, req.timeoutMs),
    )
    if (!res.body) throw new OpenRouterError('UNAVAILABLE', 'no response body')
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
        // lines starting with ":" are keep-alive comments (": OPENROUTER PROCESSING")
        if (!line.startsWith('data:')) continue
        const payload = line.slice(5).trim()
        if (payload === '[DONE]') {
          if (produced === 0) throw new OpenRouterError('NO_OUTPUT', 'empty answer')
          return
        }
        let json: { choices?: { delta?: { content?: string }; finish_reason?: string }[]; error?: { code?: number; message?: string } }
        try {
          json = JSON.parse(payload)
        } catch {
          continue
        }
        // Errors after the first token arrive as an SSE event, not as an HTTP status.
        if (json.error) throw fromErrorBody(Number(json.error.code) || 502, json)
        const piece = json.choices?.[0]?.delta?.content
        if (piece) {
          produced++
          yield piece
        }
      }
    }
    if (produced === 0) throw new OpenRouterError('NO_OUTPUT', 'empty answer')
  }

  /* ---------- account ---------- */

  async keyInfo(): Promise<KeyInfo> {
    const res = await this.send('/key', { headers: this.headers() }, AbortSignal.timeout(15_000))
    const json = (await res.json().catch(() => ({}))) as { data?: { label?: string; limit_remaining?: number | null; usage?: number; is_free_tier?: boolean } }
    return { label: json.data?.label, remaining: typeof json.data?.limit_remaining === 'number' ? json.data.limit_remaining : null, usage: json.data?.usage ?? 0, isFreeTier: Boolean(json.data?.is_free_tier) }
  }
}
