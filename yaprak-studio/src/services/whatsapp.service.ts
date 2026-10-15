import { useEffect, useState } from 'react'
import { API_ENABLED, apiFetch } from '@/lib/api'

export type WaStatus = 'queued' | 'sending' | 'sent' | 'failed' | 'cancelled'

export const WA_STATUS_LABEL: Record<WaStatus, string> = {
  queued: 'در صف',
  sending: 'در حال ارسال',
  sent: 'ارسال شد',
  failed: 'ناموفق',
  cancelled: 'لغو شد',
}

export interface WaOutboxRow {
  id: string
  customerId: string
  kind: 'text' | 'image'
  text: string
  hasFile: boolean
  status: WaStatus
  attempts: number
  error: string | null
  by: string
  about: string | null
  createdAt: string
  sentAt: string | null
}

export interface WaGatewayStatus {
  enabled: boolean
  hourlyLimit: number
  minGapSeconds: number
  key: { configured: boolean; hint: string | null }
  gateway: { state: 'starting' | 'qr' | 'connected' | 'disconnected'; phone: string | null; lastSeenAt: string | null }
  /** Only the owner receives it. */
  qr: string | null
  stats: { queued: number; failed: number; sentToday: number; sentLastHour: number }
}

export interface IWhatsAppService {
  status(): Promise<WaGatewayStatus | null>
  saveSettings(patch: { enabled?: boolean; hourlyLimit?: number; minGapSeconds?: number }): Promise<void>
  newKey(): Promise<string>
  outbox(filter?: { customerId?: string; limit?: number }): Promise<WaOutboxRow[]>
  send(customerId: string, text: string): Promise<WaOutboxRow>
  sendPreview(jobId: string, customerId: string, caption?: string): Promise<WaOutboxRow>
  cancel(id: string): Promise<WaOutboxRow>
  retry(id: string): Promise<WaOutboxRow>
}

const http: IWhatsAppService = {
  status: () => apiFetch<WaGatewayStatus>('/api/admin/whatsapp/status'),
  saveSettings: async (patch) => { await apiFetch<unknown>('/api/admin/whatsapp/settings', { method: 'PUT', json: patch }) },
  newKey: async () => (await apiFetch<{ key: string }>('/api/admin/whatsapp/key', { method: 'POST' })).key,
  outbox: (f = {}) => apiFetch<WaOutboxRow[]>(`/api/admin/whatsapp/outbox?limit=${f.limit ?? 50}${f.customerId ? `&customerId=${f.customerId}` : ''}`),
  send: (customerId, text) => apiFetch<WaOutboxRow>('/api/admin/whatsapp/send', { method: 'POST', json: { customerId, text } }),
  sendPreview: (jobId, customerId, caption) => apiFetch<WaOutboxRow>('/api/admin/whatsapp/send-preview', { method: 'POST', json: { jobId, customerId, ...(caption ? { caption } : {}) } }),
  cancel: (id) => apiFetch<WaOutboxRow>(`/api/admin/whatsapp/${id}/cancel`, { method: 'POST' }),
  retry: (id) => apiFetch<WaOutboxRow>(`/api/admin/whatsapp/${id}/retry`, { method: 'POST' }),
}

const needsServer = () => Promise.reject(new Error('ارسال با واتس‌اپ فقط وقتی برنامه به سرور وصل است کار می‌کند.'))

const offline: IWhatsAppService = {
  status: async () => null,
  saveSettings: needsServer,
  newKey: needsServer,
  outbox: async () => [],
  send: needsServer,
  sendPreview: needsServer,
  cancel: needsServer,
  retry: needsServer,
}

export const whatsappService: IWhatsAppService = API_ENABLED ? http : offline

let cached: { at: number; value: Promise<boolean> } | null = null

/** Whether sending with WhatsApp is turned on (so the buttons only show when they can work). Cached for half a minute. */
export function useWhatsAppEnabled(): boolean {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!API_ENABLED) return
    if (!cached || Date.now() - cached.at > 30_000) cached = { at: Date.now(), value: whatsappService.status().then((s) => Boolean(s?.enabled)).catch(() => false) }
    let alive = true
    void cached.value.then((v) => alive && setOn(v))
    return () => { alive = false }
  }, [])
  return on
}

/** Forget the cached answer, after the settings changed. */
export const resetWhatsAppCache = () => { cached = null }
