import '@fastify/multipart'
import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { CreateGenerationSchema } from '../contracts'
import type { Product, Upload } from '../contracts'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { badRequest, notFound } from '../lib/errors'
import { legalVersion } from '../legal'
import { normalizeUpload } from '../lib/image'
import { isFabricReady, isProductReady, offered } from '../ops/health'
import { clientIdOf, publicJob } from './context'
import { customerIdOf } from './customers'
import type { Ctx } from './context'

export async function readUpload(req: import('fastify').FastifyRequest): Promise<Buffer> {
  const file = await req.file()
  if (!file) throw badRequest('FILE_REQUIRED', 'فایلی ارسال نشد.')
  const buf = await file.toBuffer()
  if (file.file.truncated) throw badRequest('FILE_TOO_LARGE', 'حجم عکس باید حداکثر ۱۰ مگابایت باشد.')
  return buf
}

export function registerPublic(app: FastifyInstance, { config, db, storage, jobs, settings }: Ctx) {
  /** Returns the customer id (or undefined) and enforces sign-in when the server requires it. */
  const who = (req: import('fastify').FastifyRequest) => customerIdOf(req)
  app.get('/api/health', async () => ({ ok: true, ai: settings.effective().openrouter.apiKey ? 'openrouter' : 'offline', time: new Date().toISOString() }))

  /** The terms and the privacy statement the sign-up form links to. */
  app.get('/api/legal', async () => {
    const { legal, ops } = settings.effective()
    const days = String(ops.guestRetentionDays || 'بدون محدودیت')
    return { terms: legal.terms, privacy: legal.privacy.replace(/\{\{days\}\}/g, days), version: legalVersion(legal) }
  })

  /* catalog (read-only) */
  // With the quality gate on, customers only see what the AI can reproduce faithfully: a product with a photo, a fabric with a texture photo.
  const gate = () => settings.effective().ops.requireCompleteCatalog
  const activeProducts = () => offered(db.products.filter((p) => p.status === 'active'), isProductReady, gate())
  const allFabrics = () => offered(db.fabrics.list(), isFabricReady, gate())
  // what the team knows about prices and stock stays inside the panel
  const open = <T extends { commercial?: unknown }>(x: T): Omit<T, 'commercial'> => { const { commercial: _c, ...rest } = x; return rest }
  // a modular sofa's module prices stay inside too
  const openProduct = (p: Product) => {
    const out = open(p)
    return p.modular ? { ...out, modular: { ...p.modular, modules: p.modular.modules.map(open) } } : out
  }
  app.get('/api/catalog/products', async () => activeProducts().map(openProduct))
  app.get('/api/catalog/fabrics', async () => allFabrics().map(open))
  app.get('/api/catalog/collections', async () => db.collections.list())

  /* room photo upload */
  app.post('/api/uploads', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const clientId = clientIdOf(req)
    await who(req)
    const img = await normalizeUpload(await readUpload(req))
    const id = `up_${randomUUID().replace(/-/g, '').slice(0, 20)}`
    const saved = await storage.put(`rooms/${id}.jpg`, img.data)
    const upload: Upload = { id, url: saved.url, width: img.width, height: img.height, mime: img.mime, size: img.data.length, scope: 'room', clientId, createdAt: new Date().toISOString() }
    db.uploads.upsert(upload)
    const { clientId: _c, ...out } = upload
    return reply.code(201).send(out)
  })

  /* image generation */
  app.post('/api/generations', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const clientId = clientIdOf(req)
    const customerId = await who(req)
    const input = CreateGenerationSchema.parse(req.body)
    if (gate()) {
      const products = activeProducts()
      const fabrics = allFabrics()
      // only a step that brings in a product or a fabric is checked; remove and edit work on what is already in the picture
      const brings = input.action === 'place' || input.action === 'add' || input.action === 'fabric'
      if (brings && (!products.some((x) => x.id === input.productId) || (input.fabricId && !fabrics.some((f) => f.id === input.fabricId)))) throw badRequest('CATALOG_INCOMPLETE', 'این مبل یا پارچه هنوز برای ساخت پیش‌نمایش آماده نیست. گزینهٔ دیگری انتخاب کنید.')
    }
    const key = req.headers['idempotency-key']
    const job = jobs.create(clientId, input, typeof key === 'string' && key.length <= 80 ? key : undefined, customerId)
    return reply.code(202).send(publicJob(job))
  })

  app.get<{ Params: { id: string } }>('/api/generations/:id', async (req) => publicJob(jobs.get(req.params.id, clientIdOf(req))))

  app.get<{ Querystring: { projectId?: string } }>('/api/generations', async (req) => jobs.list(clientIdOf(req), req.query.projectId).map(publicJob))

  /* catalog images (also what the image provider fetches when PUBLIC_BASE_URL is set) */
  app.get<{ Params: { '*': string } }>('/images/*', async (req, reply) => {
    const rel = req.params['*']
    if (!/^[\w./-]+\.(jpe?g|png|webp)$/i.test(rel) || rel.includes('..')) throw notFound()
    const file = path.join(config.assetsDir, 'images', rel)
    const data = await readFile(file).catch(() => { throw notFound() })
    const type = rel.endsWith('.png') ? 'image/png' : rel.endsWith('.webp') ? 'image/webp' : 'image/jpeg'
    return reply.header('content-type', type).header('cache-control', 'public, max-age=86400').header('x-content-type-options', 'nosniff').send(data)
  })

  /* generated + uploaded files */
  app.get<{ Params: { '*': string } }>('/files/*', async (req, reply) => {
    const key = req.params['*']
    const data = await storage.get(key)
    const type = key.endsWith('.png') ? 'image/png' : key.endsWith('.webp') ? 'image/webp' : key.endsWith('.glb') ? 'model/gltf-binary' : 'image/jpeg'
    return reply.header('content-type', type).header('cache-control', 'private, max-age=3600').header('x-content-type-options', 'nosniff').send(data)
  })
}
