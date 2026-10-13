import { API_ENABLED, apiFetch } from '@/lib/api'
import type { Quote, QuoteInput, QuoteSettings, QuoteStatus, QuoteSummary } from '@/types/quotes'

export interface IQuotesService {
  list(filter?: { customerId?: string; status?: string; query?: string }): Promise<QuoteSummary[]>
  get(id: string): Promise<Quote>
  create(customerId: string, input: QuoteInput): Promise<Quote>
  update(id: string, input: QuoteInput): Promise<Quote>
  setStatus(id: string, status: Exclude<QuoteStatus, 'viewed' | 'expired'>): Promise<Quote>
  duplicate(id: string): Promise<Quote>
  remove(id: string): Promise<void>
  settings(): Promise<QuoteSettings>
  saveSettings(s: QuoteSettings): Promise<QuoteSettings>
}

const qs = (o: Record<string, string | undefined>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v)
  const s = p.toString()
  return s ? `?${s}` : ''
}

const http: IQuotesService = {
  list: (f = {}) => apiFetch<QuoteSummary[]>(`/api/admin/quotes${qs(f)}`),
  get: (id) => apiFetch<Quote>(`/api/admin/quotes/${id}`),
  create: (customerId, input) => apiFetch<Quote>('/api/admin/quotes', { method: 'POST', json: { customerId, ...input } }),
  update: (id, input) => apiFetch<Quote>(`/api/admin/quotes/${id}`, { method: 'PATCH', json: input }),
  setStatus: (id, status) => apiFetch<Quote>(`/api/admin/quotes/${id}/status`, { method: 'POST', json: { status } }),
  duplicate: (id) => apiFetch<Quote>(`/api/admin/quotes/${id}/duplicate`, { method: 'POST' }),
  remove: (id) => apiFetch<unknown>(`/api/admin/quotes/${id}`, { method: 'DELETE' }).then(() => undefined),
  settings: () => apiFetch<QuoteSettings>('/api/admin/quotes/settings'),
  saveSettings: (s) => apiFetch<QuoteSettings>('/api/admin/quotes/settings', { method: 'PUT', json: s }),
}

const needsServer = () => Promise.reject(new Error('پیش‌فاکتور فقط وقتی برنامه به سرور وصل است کار می‌کند.'))

const offline: IQuotesService = {
  list: () => Promise.resolve([]),
  get: needsServer,
  create: needsServer,
  update: needsServer,
  setStatus: needsServer,
  duplicate: needsServer,
  remove: needsServer,
  settings: needsServer,
  saveSettings: needsServer,
}

export const quotesService: IQuotesService = API_ENABLED ? http : offline
