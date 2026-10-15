import type { FastifyInstance } from 'fastify'
import { catalogHealth } from '../ops/health'
import { buildInbox } from '../ops/inbox'
import type { Ctx } from './context'

/** The team's "what needs me today" list and the catalog's data health. Everything is computed from real records. */
export function registerOpsAdmin(admin: FastifyInstance, { db, settings }: Ctx) {
  admin.get('/api/admin/ops/inbox', async () => {
    const items = buildInbox(db, settings.effective())
    return {
      items,
      generatedAt: new Date().toISOString(),
      counts: { critical: items.filter((i) => i.severity === 'critical').length, high: items.filter((i) => i.severity === 'high').length, all: items.length },
    }
  })

  admin.get('/api/admin/ops/health', async () => catalogHealth(db))
}
