import { API_ENABLED, apiFetch } from '@/lib/api'
import type { PaymentInfo, PaymentMethod, Quote, QuoteInput, QuoteSettings, QuoteSheetData, QuoteStatus, QuoteSummary, QuoteTemplate } from '@/types/quotes'

export type ShareChannel = 'sms' | 'bale' | 'whatsapp' | 'wa' | 'rubika' | 'link'
export interface ShareResult { url: string; text: string; delivered: boolean; quote: Quote }
export interface ScheduleInput { amount: number; dueAt: string; note?: string }
export interface ScheduleSendResult { text: string; waUrl: string; webUrl: string }

export interface PublicQuote extends QuoteSheetData {
  validDays: number
  preparedBy: string
  template: QuoteTemplate
  depositPercent?: number
  payment: PaymentInfo
  /** Payments that arrived (no staff names or card details). */
  payments: { id: string; amount: number; method: PaymentMethod; at: string }[]
  /** True when the shop has connected the online gateway. */
  payOnline: boolean
}

export interface IQuotesService {
  list(filter?: { customerId?: string; status?: string; query?: string }): Promise<QuoteSummary[]>
  get(id: string): Promise<Quote>
  create(customerId: string, input: QuoteInput): Promise<Quote>
  update(id: string, input: QuoteInput): Promise<Quote>
  setStatus(id: string, status: Exclude<QuoteStatus, 'viewed' | 'expired'>): Promise<Quote>
  duplicate(id: string): Promise<Quote>
  /** The agreed quote becomes a numbered sales invoice and is locked. */
  toInvoice(id: string): Promise<Quote>
  /** Hides it from the list (kept for the record) or brings it back. */
  archive(id: string, archived: boolean): Promise<Quote>
  /** sms and bale are sent by the server; the others return the text and link for the team member to send. */
  share(id: string, channel: ShareChannel): Promise<ShareResult>
  /** The customer's page (no sign-in; the token is the key). */
  publicView(token: string): Promise<PublicQuote>
  remove(id: string): Promise<void>
  addPayment(id: string, input: { amount: number; method: Exclude<PaymentMethod, 'gateway'>; ref?: string; note?: string }): Promise<Quote>
  voidPayment(id: string, paymentId: string, reason: string): Promise<Quote>
  addScheduled(id: string, input: ScheduleInput): Promise<Quote>
  updateScheduled(id: string, sid: string, input: Partial<ScheduleInput>): Promise<Quote>
  removeScheduled(id: string, sid: string): Promise<Quote>
  /** The instalment arrived: recorded as a payment and closed. */
  payScheduled(id: string, sid: string, method: Exclude<PaymentMethod, 'gateway'>, ref?: string): Promise<Quote>
  /** sms and wa are sent by the server; whatsapp only returns the addresses to open. */
  sendScheduled(id: string, sid: string, channel: 'sms' | 'wa' | 'whatsapp'): Promise<ScheduleSendResult>
  /** The customer pays the deposit or the rest online; returns the bank page to open. */
  payOnline(token: string, kind: 'deposit' | 'rest'): Promise<{ url: string }>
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
  toInvoice: (id) => apiFetch<Quote>(`/api/admin/quotes/${id}/invoice`, { method: 'POST' }),
  archive: (id, archived) => apiFetch<Quote>(`/api/admin/quotes/${id}/archive`, { method: 'POST', json: { archived } }),
  share: (id, channel) => apiFetch<ShareResult>(`/api/admin/quotes/${id}/share`, { method: 'POST', json: { channel } }),
  publicView: (token) => apiFetch<PublicQuote>(`/api/public/quotes/${encodeURIComponent(token)}`),
  remove: (id) => apiFetch<unknown>(`/api/admin/quotes/${id}`, { method: 'DELETE' }).then(() => undefined),
  addPayment: (id, input) => apiFetch<Quote>(`/api/admin/quotes/${id}/payments`, { method: 'POST', json: input }),
  voidPayment: (id, paymentId, reason) => apiFetch<Quote>(`/api/admin/quotes/${id}/payments/${paymentId}`, { method: 'DELETE', json: { reason } }),
  addScheduled: (id, input) => apiFetch<Quote>(`/api/admin/quotes/${id}/schedule`, { method: 'POST', json: input }),
  updateScheduled: (id, sid, input) => apiFetch<Quote>(`/api/admin/quotes/${id}/schedule/${sid}`, { method: 'PATCH', json: input }),
  removeScheduled: (id, sid) => apiFetch<Quote>(`/api/admin/quotes/${id}/schedule/${sid}`, { method: 'DELETE' }),
  payScheduled: (id, sid, method, ref) => apiFetch<Quote>(`/api/admin/quotes/${id}/schedule/${sid}/paid`, { method: 'POST', json: { method, ref } }),
  sendScheduled: (id, sid, channel) => apiFetch<ScheduleSendResult>(`/api/admin/quotes/${id}/schedule/${sid}/send`, { method: 'POST', json: { channel } }),
  payOnline: (token, kind) => apiFetch<{ url: string }>(`/api/public/quotes/${encodeURIComponent(token)}/pay`, { method: 'POST', json: { kind } }),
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
  toInvoice: needsServer,
  archive: needsServer,
  share: needsServer,
  publicView: needsServer,
  remove: needsServer,
  addPayment: needsServer,
  voidPayment: needsServer,
  addScheduled: needsServer,
  updateScheduled: needsServer,
  removeScheduled: needsServer,
  payScheduled: needsServer,
  sendScheduled: needsServer,
  payOnline: needsServer,
  settings: needsServer,
  saveSettings: needsServer,
}

export const quotesService: IQuotesService = API_ENABLED ? http : offline
