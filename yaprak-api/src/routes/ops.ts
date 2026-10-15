import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { aiStats } from '../ops/aiStats'
import { badRequest, notFound } from '../lib/errors'
import { catalogHealth } from '../ops/health'
import { buildInbox } from '../ops/inbox'
import type { Ctx } from './context'

/** The team's "what needs me today" list and the catalog's data health. Everything is computed from real records. */
export function registerOpsAdmin(admin: FastifyInstance, { db, settings, jobs }: Ctx) {
  admin.get('/api/admin/ops/inbox', async () => {
    const items = buildInbox(db, settings.effective())
    return {
      items,
      generatedAt: new Date().toISOString(),
      counts: { critical: items.filter((i) => i.severity === 'critical').length, high: items.filter((i) => i.severity === 'high').length, all: items.length },
    }
  })

  admin.get('/api/admin/ops/health', async () => catalogHealth(db))

  /** Cost, speed and failures of picture-making: p50/p95 seconds, USD from OpenRouter, by model and by reason. */
  admin.get<{ Querystring: { days?: string } }>('/api/admin/ops/ai-stats', async (req) => {
    const days = z.coerce.number().int().min(1).max(365).catch(30).parse(req.query.days)
    return aiStats(db, days)
  })

  /** Runs a past picture again with the same photo, sofa, fabric and notes (for a failed one, or to try the current model). */
  admin.post<{ Params: { id: string } }>('/api/admin/generations/:id/rerun', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const old = db.generations.get(req.params.id)
    if (!old) throw notFound('ساخت پیدا نشد.')
    if (!db.uploads.get(old.input.roomPhotoId)) throw badRequest('PHOTO_GONE', 'عکس اتاق این ساخت دیگر موجود نیست.')
    const job = jobs.create(old.clientId, old.input, undefined, old.customerId)
    db.generations.upsert({ ...(db.generations.get(job.id) ?? job), rerunOf: old.id })
    return reply.code(202).send({ id: job.id })
  })
}
