import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { CreateGenerationSchema } from '../contracts'
import type { Upload } from '../contracts'
import { normalizeUpload } from '../lib/image'
import { notFound } from '../lib/errors'
import { publicJob } from './context'
import type { Ctx } from './context'
import { readUpload } from './public'

/** Photos and previews made by a team member for a customer who is standing in the shop (often without an account). */
export function registerStaffPreview(admin: FastifyInstance, { db, storage, jobs }: Ctx) {
  /** Everything staff create for a customer is scoped to this id, so it never mixes with the customer's own browser. */
  const clientOf = (customerId: string) => `staff-${customerId}`
  const customer = (id: string) => {
    const c = db.customers.get(id)
    if (!c) throw notFound('مشتری پیدا نشد.')
    return c
  }

  admin.post<{ Params: { id: string } }>('/api/admin/crm/customers/:id/room-photo', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const c = customer(req.params.id)
    const img = await normalizeUpload(await readUpload(req))
    const id = `up_${randomUUID().replace(/-/g, '').slice(0, 20)}`
    const saved = await storage.put(`rooms/${id}.jpg`, img.data)
    const upload: Upload = { id, url: saved.url, width: img.width, height: img.height, mime: img.mime, size: img.data.length, scope: 'room', clientId: clientOf(c.id), createdAt: new Date().toISOString() }
    db.uploads.upsert(upload)
    const { clientId: _c, ...out } = upload
    return reply.code(201).send(out)
  })

  admin.post<{ Params: { id: string } }>('/api/admin/crm/customers/:id/previews', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const c = customer(req.params.id)
    const input = CreateGenerationSchema.parse(req.body)
    return reply.code(202).send(publicJob(jobs.create(clientOf(c.id), input, undefined, c.id)))
  })

  admin.get<{ Params: { jobId: string } }>('/api/admin/crm/previews/:jobId', async (req) => {
    const job = jobs.get(req.params.jobId)
    if (!job.clientId.startsWith('staff-')) throw notFound('درخواست پیدا نشد.')
    return publicJob(job)
  })
}
