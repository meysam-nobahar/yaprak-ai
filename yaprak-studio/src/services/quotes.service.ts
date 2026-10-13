import { API_ENABLED, apiFetch } from '@/lib/api'
import type { Quote, QuoteInput, QuoteSettings, QuoteSheetData, QuoteStatus, QuoteSummary, QuoteTemplate } from '@/types/quotes'

export type ShareChannel = 'sms' | 'bale' | 'whatsapp' | 'rubika' | 'link'
export interface ShareResult { url: string; text: string; delivered: boolean; quote: Quote }
export interface PublicQuote extends QuoteSheetData { validDays: number; preparedBy: string; template: QuoteTemplate }

export interface IQuotesService {
  list(filter?: { customerId?: string; status?: string; query?: string }): Promise<QuoteSummary[]>
  get(id: string): Promise<Quote>
  create(customerId: string, input: QuoteInput): Promise<Quote>
  update(id: string, input: QuoteInput): Promise<Quote>
  setStatus(id: string, status: Exclude<QuoteStatus, 'viewed' | 'expired'>): Promise<Quote>
  duplicate(id: string): Promise<Quote>
  /** sms and bale are sent by the server; the others return the text and link for the team member to send. */
  share(id: string, channel: ShareChannel): Promise<ShareResult>
  /** The customer's page (no sign-in; the token is the key). */
  publicView(token: string): Promise<PublicQuote>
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
  share: (id, channel) => apiFetch<ShareResult>(`/api/admin/quotes/${id}/share`, { method: 'POST', json: { channel } }),
  publicView: (token) => apiFetch<PublicQuote>(`/api/public/quotes/${encodeURIComponent(token)}`),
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
  share: needsServer,
  publicView: needsServer,
  remove: needsServer,
  settings: needsServer,
  saveSettings: needsServer,
}

export const quotesService: IQuotesService = API_ENABLED ? http : offline
