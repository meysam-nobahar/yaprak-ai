import { API_ENABLED, apiFetch } from '@/lib/api'
import type { CatalogHealth, OpsInbox } from '@/types/ops'

export interface IOpsService {
  inbox(): Promise<OpsInbox>
  health(): Promise<CatalogHealth>
}

const now = () => new Date().toISOString()

/** Offline demo only: clearly made up (the screen labels it "نمونه"); the real list is always built on the server from real records. */
const sample: IOpsService = {
  inbox: async () => ({
    sample: true,
    generatedAt: now(),
    counts: { critical: 0, high: 1, all: 2 },
    items: [
      { id: 's1', kind: 'sla', severity: 'high', title: 'نمونه: مشتری منتظر پاسخ کارشناس است', detail: 'با سرور وصل، اینجا گفتگوهای واقعی با زمان انتظار نشان داده می‌شود.', href: '/admin/conversations', at: now() },
      { id: 's2', kind: 'unowned', severity: 'normal', title: 'نمونه: چند مشتری بدون مسئول', detail: 'با سرور وصل، شمارش واقعی نشان داده می‌شود.', href: '/admin/customers', at: now() },
    ],
  }),
  health: async () => ({ issues: [], totals: { products: 0, fabrics: 0, blockedProducts: 0, blockedFabrics: 0 } }),
}

const http: IOpsService = {
  inbox: () => apiFetch<OpsInbox>('/api/admin/ops/inbox'),
  health: () => apiFetch<CatalogHealth>('/api/admin/ops/health'),
}

export const opsService: IOpsService = API_ENABLED ? http : sample
