/**
 * Thin client for yaprak-api. The app talks to the API only when VITE_API_URL is set
 * ("/" with the dev proxy, or a full origin like https://api.example.com); otherwise it uses the mock services.
 */
import { uuid } from '@/lib/uuid'
import { useCustomerStore } from '@/store/customer.store'

const RAW = (import.meta.env.VITE_API_URL as string | undefined)?.trim() ?? ''

export const API_ENABLED = RAW.length > 0
const BASE = RAW.replace(/\/+$/, '')

export const apiUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${BASE}${path}`)

export class ApiError extends Error {
  readonly code: string
  readonly status: number
  constructor(message: string, code: string, status: number) {
    super(message)
    this.code = code
    this.status = status
  }
}

const CLIENT_KEY = 'yaprak-client-id'

/** Anonymous per-browser id: scopes uploads, jobs and rate limits on the server. */
export function clientId(): string {
  try {
    const saved = localStorage.getItem(CLIENT_KEY)
    if (saved) return saved
    const fresh = uuid()
    localStorage.setItem(CLIENT_KEY, fresh)
    return fresh
  } catch {
    return 'anonymous-' + Math.random().toString(36).slice(2, 12)
  }
}

const TOKEN_KEY = 'yaprak-admin-token'
export const adminToken = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY) } catch { return null } },
  set: (t: string) => { try { localStorage.setItem(TOKEN_KEY, t) } catch { /* ignore */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY) } catch { /* ignore */ } },
}

interface FetchOptions {
  method?: string
  json?: unknown
  body?: FormData
  headers?: Record<string, string>
  signal?: AbortSignal
}

export async function apiFetch<T>(path: string, opts: FetchOptions = {}): Promise<T> {
  const headers: Record<string, string> = { 'x-client-id': clientId(), ...opts.headers }
  const isAdminPath = path.startsWith('/api/admin')
  const customerToken = useCustomerStore.getState().token
  const token = isAdminPath ? adminToken.get() : customerToken && customerToken !== 'local' ? customerToken : null
  if (token) headers.authorization = `Bearer ${token}`
  let body: BodyInit | undefined
  if (opts.json !== undefined) {
    headers['content-type'] = 'application/json'
    body = JSON.stringify(opts.json)
  } else if (opts.body) {
    body = opts.body
  }

  let res: Response
  try {
    res = await fetch(apiUrl(path), { method: opts.method ?? 'GET', headers, body, signal: opts.signal })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError('ارتباط با سرور برقرار نشد. اینترنت خود را بررسی کنید و دوباره امتحان کنید.', 'NETWORK', 0)
  }

  const data: unknown = await res.json().catch(() => undefined)
  if (res.status === 401 && path.startsWith('/api/admin')) {
    adminToken.clear()
    try { localStorage.removeItem('yaprak-admin-session') } catch { /* ignore */ }
    location.assign('/admin/login')
  }
  const errCode = (data as { error?: { code?: string } } | undefined)?.error?.code
  const isCredentialCall = path.startsWith('/api/auth/otp/')
  if (res.status === 401 && errCode === 'SIGNUP_REQUIRED') {
    // The free previews are used up: open the sign-up form (the caller keeps the build waiting).
    useCustomerStore.getState().openAuth('free-used')
  } else if (res.status === 401 && !isAdminPath && !isCredentialCall) {
    // Session expired or sign-in required: ask again instead of showing a dead end.
    useCustomerStore.getState().signOut()
    useCustomerStore.getState().openAuth()
  }
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } } | undefined)?.error
    throw new ApiError(err?.message ?? 'مشکلی پیش آمد. دوباره امتحان کنید.', err?.code ?? 'UNKNOWN', res.status)
  }
  return data as T
}
