import { API_ENABLED, apiFetch } from '@/lib/api'
import type { CrmCustomer, CrmDetail, CrmFilter, NewCustomerInput, Stage } from '@/types/admin'
import { crmCustomers } from '@/data/admin'
import { delay } from './delay'

export interface ICrmService {
  list(filter?: CrmFilter): Promise<CrmCustomer[]>
  get(id: string): Promise<CrmCustomer | undefined>
  create(input: NewCustomerInput, ownerId?: string): Promise<CrmCustomer>
  moveStage(id: string, stage: Stage): Promise<CrmCustomer>
  update(id: string, patch: Partial<Pick<CrmCustomer, 'ownerId' | 'tags' | 'stage' | 'images'>>): Promise<CrmCustomer>
  addNote(id: string, author: string, text: string): Promise<CrmCustomer>
  /** The full profile: history and the previews this customer built. */
  detail(id: string): Promise<CrmDetail>
  /** Gives every customer without an owner to the least-busy team members. */
  assignUnowned(): Promise<{ assigned: number }>
}

const db: CrmCustomer[] = crmCustomers.map((c) => ({ ...c, tags: [...c.tags], notes: [...c.notes], images: [...c.images] }))

const find = (id: string) => {
  const c = db.find((x) => x.id === id)
  if (!c) throw new Error('مشتری پیدا نشد.')
  return c
}

const mock: ICrmService = {
  assignUnowned: async () => ({ assigned: 0 }),
  list: (filter = {}) => {
    const q = filter.query?.trim().toLowerCase()
    const rows = db.filter(
      (c) =>
        (!filter.stage || filter.stage === 'all' || c.stage === filter.stage) &&
        (!filter.ownerId || filter.ownerId === 'all' || c.ownerId === filter.ownerId) &&
        (!q || [c.name, c.phone, c.product, c.fabric?.name, ...c.tags].some((v) => v?.toLowerCase().includes(q)))
    )
    return delay(rows.map((c) => ({ ...c })), 200)
  },
  get: (id) => delay(db.find((c) => c.id === id), 100),
  create: (input, ownerId) => {
    const customer: CrmCustomer = {
      id: `cus-${Date.now()}`, name: input.name, phone: input.phone, stage: input.stage, ownerId, tags: [],
      lastActivityAt: new Date().toISOString(), images: [], notes: [], source: input.source,
      badge: { label: 'جدید', tone: 'amber' },
    }
    db.unshift(customer)
    return delay({ ...customer }, 300)
  },
  moveStage: (id, stage) => {
    const c = find(id)
    c.stage = stage
    c.lastActivityAt = new Date().toISOString()
    return delay({ ...c }, 120)
  },
  update: (id, patch) => {
    const c = find(id)
    Object.assign(c, patch, { lastActivityAt: new Date().toISOString() })
    return delay({ ...c }, 250)
  },
  addNote: (id, author, text) => {
    const c = find(id)
    c.notes = [{ id: `n-${Date.now()}`, author, text, at: new Date().toISOString() }, ...c.notes]
    return delay({ ...c }, 200)
  },
  detail: (id) => {
    const c = find(id)
    return delay<CrmDetail>(
      {
        ...c,
        createdAt: c.lastActivityAt,
        lastLoginAt: null,
        memory: null,
        conversations: [],
        timeline: c.notes.map((n) => ({ id: n.id, at: n.at, kind: 'note' as const, title: n.text, by: n.author })),
        previewList: c.images.map((src, i) => ({ id: `p-${i}`, at: c.lastActivityAt, status: 'succeeded' as const, before: src, after: null, product: c.product ?? '', fabric: c.fabric?.name ?? '', hex: c.fabric?.hex ?? '#cccccc', room: 'اتاق' })),
      },
      150
    )
  },
}

const qs = (filter: CrmFilter) => {
  const p = new URLSearchParams()
  if (filter.query?.trim()) p.set('query', filter.query.trim())
  if (filter.stage && filter.stage !== 'all') p.set('stage', filter.stage)
  if (filter.ownerId && filter.ownerId !== 'all') p.set('ownerId', filter.ownerId)
  if (filter.funnel) {
    p.set('funnel', filter.funnel)
    p.set('days', String(filter.days ?? 30))
  }
  const s = p.toString()
  return s ? `?${s}` : ''
}

const http: ICrmService = {
  list: (filter = {}) => apiFetch<CrmCustomer[]>(`/api/admin/crm/customers${qs(filter)}`),
  get: (id) => apiFetch<CrmDetail>(`/api/admin/crm/customers/${id}`),
  detail: (id) => apiFetch<CrmDetail>(`/api/admin/crm/customers/${id}`),
  create: (input) => apiFetch<CrmCustomer>('/api/admin/crm/customers', { method: 'POST', json: input }),
  moveStage: (id, stage) => apiFetch<CrmDetail>(`/api/admin/crm/customers/${id}`, { method: 'PATCH', json: { stage } }),
  update: (id, patch) => apiFetch<CrmDetail>(`/api/admin/crm/customers/${id}`, { method: 'PATCH', json: { stage: patch.stage, ...('ownerId' in patch ? { ownerId: patch.ownerId ?? null } : {}), tags: patch.tags } }),
  addNote: (id, _author, text) => apiFetch<CrmDetail>(`/api/admin/crm/customers/${id}/notes`, { method: 'POST', json: { text } }),
  assignUnowned: () => apiFetch<{ assigned: number }>('/api/admin/crm/assign-unowned', { method: 'POST' }),
}

export const crmService: ICrmService = API_ENABLED ? http : mock
