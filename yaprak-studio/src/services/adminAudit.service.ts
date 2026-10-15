import { API_ENABLED, apiFetch } from '@/lib/api'

export interface PromptVersionRow {
  id: string
  version: string
  at: string
  by: string
  characters: number
  current: boolean
}

export interface AuditRow {
  id: string
  at: string
  by: { id: string; name: string; role: string }
  method: string
  path: string
  status: number
  summary: string
  fields?: string[]
}

export interface PermissionMatrix {
  roles: { id: string; label: string }[]
  rows: { label: string; allowed: string[] }[]
}

export interface IAdminAuditService {
  promptHistory(): Promise<{ items: PromptVersionRow[]; live: string }>
  promptVersion(id: string): Promise<{ id: string; template: string }>
  restorePrompt(id: string): Promise<void>
  audit(query?: { query?: string; by?: string; limit?: number }): Promise<AuditRow[]>
  permissions(): Promise<PermissionMatrix | null>
}

const http: IAdminAuditService = {
  promptHistory: () => apiFetch<{ items: PromptVersionRow[]; live: string }>('/api/admin/prompt/history'),
  promptVersion: (id) => apiFetch(`/api/admin/prompt/history/${id}`),
  restorePrompt: async (id) => { await apiFetch<unknown>(`/api/admin/prompt/history/${id}/restore`, { method: 'POST' }) },
  audit: (q = {}) => {
    const p = new URLSearchParams()
    if (q.query) p.set('query', q.query)
    if (q.by) p.set('by', q.by)
    p.set('limit', String(q.limit ?? 150))
    return apiFetch<AuditRow[]>(`/api/admin/audit?${p}`)
  },
  permissions: () => apiFetch<PermissionMatrix>('/api/admin/permissions'),
}

const offline: IAdminAuditService = {
  promptHistory: async () => ({ items: [], live: '' }),
  promptVersion: () => Promise.reject(new Error('نیاز به اتصال سرور')),
  restorePrompt: () => Promise.reject(new Error('نیاز به اتصال سرور')),
  audit: async () => [],
  permissions: async () => null,
}

export const adminAuditService: IAdminAuditService = API_ENABLED ? http : offline
