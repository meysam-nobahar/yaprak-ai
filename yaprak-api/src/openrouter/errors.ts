/** Everything that can go wrong when talking to OpenRouter, reduced to a few kinds the rest of the app can act on. */
export type OpenRouterErrorKind =
  | 'AUTH' // 401, or 403 without moderation/budget details: the key is missing, wrong or disabled
  | 'QUOTA' // 402, or 403 from a spending limit: credits are used up
  | 'MODERATION' // 403 with moderation reasons: the input was refused
  | 'RATE_LIMIT' // 429
  | 'TIMEOUT' // 408, 504, 524 or our own abort
  | 'UNAVAILABLE' // 5xx, 503 "no provider": OpenRouter or the model's provider is down
  | 'ROUTE' // the internet route to OpenRouter failed: no connection, reset, a filter's web page, a broken relay
  | 'RELAY' // the relay answered but refused our relay key (the key in the panel and in Cloudflare differ)
  | 'BAD_REQUEST' // 400 and the rest of 4xx: our request was wrong
  | 'NO_OUTPUT' // 200, but the answer holds no image / no text

const RETRYABLE: OpenRouterErrorKind[] = ['RATE_LIMIT', 'TIMEOUT', 'UNAVAILABLE', 'ROUTE']

export class OpenRouterError extends Error {
  readonly retryable: boolean
  constructor(
    public readonly kind: OpenRouterErrorKind,
    message: string,
    public readonly status = 0,
    /** From the Retry-After header (429, 503), in milliseconds. */
    public readonly retryAfterMs?: number,
  ) {
    super(message)
    this.name = 'OpenRouterError'
    this.retryable = RETRYABLE.includes(kind)
  }
}

interface ErrorBody {
  error?: { code?: number | string; message?: string; metadata?: { reasons?: string[]; limit_source?: string } }
}

/** The error shape OpenRouter documents: `{ error: { code, message, metadata } }`, with the same code as the HTTP status. */
export function fromErrorBody(status: number, body: ErrorBody, retryAfter?: string | null): OpenRouterError {
  const code = Number(body.error?.code) || status
  const message = body.error?.message ?? `HTTP ${status}`
  const meta = body.error?.metadata
  const seconds = Number(retryAfter)
  const retryAfterMs = Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 120) * 1000 : undefined

  if (code === 403 && /relay key/i.test(message)) return new OpenRouterError('RELAY', message, code)
  if (code === 401 || code === 498) return new OpenRouterError('AUTH', message, code)
  if (code === 402) return new OpenRouterError('QUOTA', message, code, retryAfterMs)
  if (code === 403) {
    if (meta?.reasons?.length) return new OpenRouterError('MODERATION', `moderation: ${meta.reasons.join(', ')}`, code)
    if (meta?.limit_source || /budget|limit|credit/i.test(message)) return new OpenRouterError('QUOTA', message, code)
    return new OpenRouterError('AUTH', message, code)
  }
  if (code === 408 || code === 504 || code === 524) return new OpenRouterError('TIMEOUT', message, code)
  if (code === 429) return new OpenRouterError('RATE_LIMIT', message, code, retryAfterMs)
  if (code >= 500) return new OpenRouterError('UNAVAILABLE', message, code, retryAfterMs)
  return new OpenRouterError('BAD_REQUEST', message, code)
}

export async function fromResponse(res: Response): Promise<OpenRouterError> {
  const raw = await res.text().catch(() => '')
  let body: ErrorBody | undefined
  try {
    body = JSON.parse(raw) as ErrorBody
  } catch {
    body = undefined
  }
  // OpenRouter always answers errors in JSON. A web page instead (403 from a filter or a blocked edge, 502 from a proxy)
  // means the route to it failed, not the key or the request: worth retrying, and worth a relay outside Iran.
  if (!body?.error) {
    const title = /<title>([^<]{0,80})<\/title>/i.exec(raw)?.[1]?.trim()
    return new OpenRouterError(res.status === 408 || res.status === 504 || res.status === 524 ? 'TIMEOUT' : 'ROUTE', `route blocked or unstable (HTTP ${res.status}${title ? `: ${title}` : ''})`, res.status)
  }
  return fromErrorBody(res.status, body, res.headers.get('retry-after'))
}
