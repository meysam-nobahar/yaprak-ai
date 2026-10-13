import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { badRequest, notFound } from '../lib/errors'
import { adminView, changeStatus, createQuote, duplicateQuote, effectiveStatus, getSettings, QuoteInputSchema, SettingsSchema, summaryView, updateQuote } from '../quotes/service'
import { QUOTE_STATUSES } from '../quotes/types'
import type { Ctx } from './context'

const CreateSchema = QuoteInputSchema.extend({ customerId: z.string().min(1) })

/** Team side of quotes. The permission table lets every team member write quotes; only admin/manager change the sheet settings. */
export function registerQuotesAdmin(admin: FastifyInstance, { db }: Ctx) {
  const by = (req: { adminUser?: { id: string; name: string } }) => ({ id: req.adminUser?.id ?? 'unknown', name: req.adminUser?.name || 'تیم' })
  const find = (id: string) => {
    const q = db.quotes.get(id)
    if (!q) throw notFound('پیش‌فاکتور پیدا نشد.')
    return q
  }

  admin.get<{ Querystring: { customerId?: string; status?: string; query?: string } }>('/api/admin/quotes', async (req) => {
    const text = req.query.query?.trim().toLowerCase()
    return db.quotes
      .filter((q) => !req.query.customerId || q.customerId === req.query.customerId)
      .filter((q) => !req.query.status || req.query.status === 'all' || effectiveStatus(q) === req.query.status)
      .filter((q) => !text || [q.number, q.customer.name, q.customer.phone].some((v) => v.toLowerCase().includes(text)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(summaryView)
  })

  admin.get('/api/admin/quotes/settings', async () => {
    const s = getSettings(db)
    return { template: s.template, defaults: s.defaults }
  })

  admin.put('/api/admin/quotes/settings', async (req) => {
    const body = SettingsSchema.parse(req.body)
    const saved = db.quoteSettings.upsert({ id: 'default', ...body, updatedAt: new Date().toISOString() })
    return { template: saved.template, defaults: saved.defaults }
  })

  admin.get<{ Params: { id: string } }>('/api/admin/quotes/:id', async (req) => adminView(find(req.params.id)))

  admin.post('/api/admin/quotes', async (req, reply) => {
    const { customerId, ...input } = CreateSchema.parse(req.body)
    const customer = db.customers.get(customerId)
    if (!customer) throw notFound('مشتری پیدا نشد.')
    return reply.code(201).send(adminView(createQuote(db, customer, by(req), input)))
  })

  admin.patch<{ Params: { id: string } }>('/api/admin/quotes/:id', async (req) => adminView(updateQuote(db, find(req.params.id), QuoteInputSchema.parse(req.body))))

  admin.post<{ Params: { id: string } }>('/api/admin/quotes/:id/status', async (req) => {
    const { status } = z.object({ status: z.enum(QUOTE_STATUSES) }).parse(req.body)
    if (status === 'expired' || status === 'viewed') throw badRequest('BAD_STATUS', 'این وضعیت دستی تعیین نمی‌شود.')
    return adminView(changeStatus(db, find(req.params.id), status, by(req).name))
  })

  admin.post<{ Params: { id: string } }>('/api/admin/quotes/:id/duplicate', async (req, reply) => reply.code(201).send(adminView(duplicateQuote(db, find(req.params.id), by(req)))))

  admin.delete<{ Params: { id: string } }>('/api/admin/quotes/:id', async (req, reply) => {
    const q = find(req.params.id)
    if (q.status !== 'draft') throw badRequest('QUOTE_LOCKED', 'فقط پیش‌نویس حذف می‌شود.')
    db.quotes.remove(q.id)
    return reply.code(204).send()
  })
}
