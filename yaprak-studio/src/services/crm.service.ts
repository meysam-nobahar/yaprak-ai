import type { CrmCustomer, CrmFilter, NewCustomerInput, Stage } from '@/types/admin'
import { crmCustomers } from '@/data/admin'
import { delay } from './delay'

export interface ICrmService {
  list(filter?: CrmFilter): Promise<CrmCustomer[]>
  get(id: string): Promise<CrmCustomer | undefined>
  create(input: NewCustomerInput, ownerId?: string): Promise<CrmCustomer>
  moveStage(id: string, stage: Stage): Promise<CrmCustomer>
  update(id: string, patch: Partial<Pick<CrmCustomer, 'ownerId' | 'tags' | 'stage' | 'images'>>): Promise<CrmCustomer>
  addNote(id: string, author: string, text: string): Promise<CrmCustomer>
}

const db: CrmCustomer[] = crmCustomers.map((c) => ({ ...c, tags: [...c.tags], notes: [...c.notes], images: [...c.images] }))

const find = (id: string) => {
  const c = db.find((x) => x.id === id)
  if (!c) throw new Error('مشتری پیدا نشد.')
  return c
}

export const crmService: ICrmService = {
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
}
