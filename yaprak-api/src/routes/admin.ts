import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { CollectionInputSchema, FabricInputSchema, LoginSchema, ProductInputSchema } from '../contracts'
import type { Collection, Fabric, Product, Upload } from '../contracts'
import { verifyPassword } from '../db/seed'
import { badRequest, conflict, notFound, unauthorized } from '../lib/errors'
import { normalizeUpload } from '../lib/image'
import { readUpload } from './public'
import { z } from 'zod'
import { buildPrompt, TEMPLATE_VARS, validateTemplate } from '../generation/prompts'
import { registerConversationsAdmin } from './conversations'
import { registerMessagingAdmin } from './messaging'
import { makeAdminGuard } from './auth-guard'
import { registerTeamAdmin } from './team'
import { registerQuotesAdmin } from './quotes'
import { registerStaffPreview } from './staff-preview'
import { registerOpsAdmin } from './ops'
import { registerCategoriesAdmin } from './categories'
import { resolveGuidance } from '../catalog/categories'
import { registerCrmAdmin } from './crm'
import { registerSmsAdmin } from './sms'
import type { Ctx } from './context'

const SKU_PREFIX: Record<Product['category'], string> = { sofa: 'SF', chair: 'CH', table: 'TB', storage: 'ST' }

function autoSku(category: Product['category'], taken: string[]): string {
  for (let i = 0; i < 50; i++) {
    const sku = `${SKU_PREFIX[category]}-${Math.floor(1000 + Math.random() * 9000)}`
    if (!taken.includes(sku)) return sku
  }
  return `${SKU_PREFIX[category]}-${Date.now().toString().slice(-6)}`
}

const imageUrl = (u: string) => u.startsWith('/') && !u.startsWith('//')

export function registerAdmin(app: FastifyInstance, ctx: Ctx) {
  const { config, db, storage, settings } = ctx
  const guard = makeAdminGuard(db)
  const noStore = { 'cache-control': 'no-store' }

  app.post('/api/auth/login', { config: { rateLimit: { max: 8, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { email, password } = LoginSchema.parse(req.body)
    const user = db.users.find((u) => u.email.toLowerCase() === email.toLowerCase())
    // Same message for unknown user and wrong password.
    if (!user || user.active === false || !verifyPassword(password, user.passwordHash)) throw unauthorized('ایمیل یا رمز عبور درست نیست.')
    const token = app.jwt.sign({ sub: user.id, role: user.role }, { expiresIn: '12h' })
    return reply.headers(noStore).send({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } })
  })

  app.register(async (admin) => {
    admin.addHook('onRequest', guard)
    registerSmsAdmin(admin, ctx)
    registerCrmAdmin(admin, ctx)
    registerConversationsAdmin(admin, ctx)
    registerMessagingAdmin(admin, ctx)
    registerCategoriesAdmin(admin, ctx)
    registerTeamAdmin(admin, ctx)
    registerQuotesAdmin(admin, ctx)
    registerStaffPreview(admin, ctx)
    registerOpsAdmin(admin, ctx)

    /* products */
    admin.get('/api/admin/products', async () => db.products.list())

    const saveProduct = (id: string | undefined, body: unknown): Product => {
      const input = ProductInputSchema.parse(body)
      for (const u of [...input.images, ...input.referenceImages]) if (!imageUrl(u)) throw badRequest('INVALID_IMAGE_URL', 'آدرس تصویر معتبر نیست.')
      const existing = id ? db.products.get(id) : undefined
      if (id && !existing) throw notFound('محصول پیدا نشد.')
      if (input.categoryId && !db.categories.get(input.categoryId)) throw badRequest('CATEGORY_NOT_FOUND', 'دسته‌بندی انتخاب‌شده پیدا نشد.')
      const sku = (input.sku ?? existing?.sku ?? autoSku(input.category, db.products.list().map((p) => p.sku))).toUpperCase()
      if (db.products.find((p) => p.sku.toLowerCase() === sku.toLowerCase() && p.id !== existing?.id)) throw conflict('DUPLICATE_SKU', `کد کالای «${sku}» قبلاً استفاده شده است.`)
      // a product with no photo cannot be reproduced by the AI: it may be saved as a draft, not published
      if (input.status === 'active' && settings.effective().ops.requireCompleteCatalog && new Set([...input.images, ...input.referenceImages]).size === 0) {
        throw badRequest('PRODUCT_INCOMPLETE', 'برای انتشار محصول دست‌کم یک عکس لازم است. می‌توانید آن را به‌عنوان پیش‌نویس ذخیره کنید.')
      }
      const now = new Date().toISOString()
      return db.products.upsert({ ...(existing ?? { id: `prd-${randomUUID().slice(0, 8)}`, createdAt: now }), ...input, sku, updatedAt: now } as Product)
    }
    admin.post('/api/admin/products', async (req, reply) => reply.code(201).send(saveProduct(undefined, req.body)))
    admin.put<{ Params: { id: string } }>('/api/admin/products/:id', async (req) => saveProduct(req.params.id, req.body))
    admin.delete<{ Params: { id: string } }>('/api/admin/products/:id', async (req, reply) => {
      const p = db.products.get(req.params.id)
      if (!p) throw notFound('محصول پیدا نشد.')
      db.products.upsert({ ...p, status: 'archived', updatedAt: new Date().toISOString() }) // soft delete: past generations keep their snapshot
      return reply.code(204).send()
    })

    /* fabrics */
    admin.get('/api/admin/fabrics', async () => db.fabrics.list())
    const saveFabric = (id: string | undefined, body: unknown): Fabric => {
      const input = FabricInputSchema.parse(body)
      for (const u of input.textures) if (!imageUrl(u)) throw badRequest('INVALID_IMAGE_URL', 'آدرس تصویر معتبر نیست.')
      const existing = id ? db.fabrics.get(id) : undefined
      if (id && !existing) throw notFound('پارچه پیدا نشد.')
      if (input.collectionId && !db.collections.get(input.collectionId)) throw badRequest('COLLECTION_NOT_FOUND', 'کلکسیون پیدا نشد.')
      const code = (input.code ?? existing?.code ?? `YF-${Math.floor(100 + Math.random() * 900)}`).toUpperCase()
      const now = new Date().toISOString()
      return db.fabrics.upsert({ ...(existing ?? { id: `fab-${randomUUID().slice(0, 8)}`, createdAt: now }), ...input, code, texture: input.textures[0], updatedAt: now } as Fabric)
    }
    admin.post('/api/admin/fabrics', async (req, reply) => reply.code(201).send(saveFabric(undefined, req.body)))
    admin.put<{ Params: { id: string } }>('/api/admin/fabrics/:id', async (req) => saveFabric(req.params.id, req.body))
    admin.delete<{ Params: { id: string } }>('/api/admin/fabrics/:id', async (req, reply) => {
      if (!db.fabrics.remove(req.params.id)) throw notFound('پارچه پیدا نشد.')
      for (const p of db.products.filter((x) => x.compatibleFabrics.includes(req.params.id))) {
        db.products.upsert({ ...p, compatibleFabrics: p.compatibleFabrics.filter((f) => f !== req.params.id) })
      }
      return reply.code(204).send()
    })

    /* collections */
    admin.get('/api/admin/collections', async () => db.collections.list())
    const saveCollection = (id: string | undefined, body: unknown): Collection => {
      const input = CollectionInputSchema.parse(body)
      const existing = id ? db.collections.get(id) : undefined
      if (id && !existing) throw notFound('کلکسیون پیدا نشد.')
      return db.collections.upsert({ ...(existing ?? { id: `col-${randomUUID().slice(0, 8)}`, createdAt: new Date().toISOString() }), ...input })
    }
    admin.post('/api/admin/collections', async (req, reply) => reply.code(201).send(saveCollection(undefined, req.body)))
    admin.put<{ Params: { id: string } }>('/api/admin/collections/:id', async (req) => saveCollection(req.params.id, req.body))
    admin.delete<{ Params: { id: string } }>('/api/admin/collections/:id', async (req) => {
      if (!db.collections.remove(req.params.id)) throw notFound('کلکسیون پیدا نشد.')
      const moved = db.fabrics.filter((f) => f.collectionId === req.params.id)
      moved.forEach((f) => db.fabrics.upsert({ ...f, collectionId: '' }))
      return { movedFabrics: moved.length }
    })

    /* catalog images (product gallery, reference photos, fabric textures) */
    admin.post('/api/admin/uploads', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
      const img = await normalizeUpload(await readUpload(req))
      const id = `up_${randomUUID().replace(/-/g, '').slice(0, 20)}`
      const saved = await storage.put(`catalog/${id}.jpg`, img.data)
      const upload: Upload = { id, url: saved.url, width: img.width, height: img.height, mime: img.mime, size: img.data.length, scope: 'catalog', createdAt: new Date().toISOString() }
      db.uploads.upsert(upload)
      return reply.code(201).send(upload)
    })

    /* monitoring + system settings (read-only: secrets stay in the server environment) */
    /* runtime settings: models, keys, prompt */
    admin.get('/api/admin/settings', async () => ({ ...settings.view(), templateVars: TEMPLATE_VARS, products: db.products.filter((p) => p.status === 'active').map((p) => ({ id: p.id, name: p.name })), fabrics: db.fabrics.list().map((f) => ({ id: f.id, name: f.name })) }))
    admin.put('/api/admin/settings', async (req) => settings.update(req.body))
    admin.post('/api/admin/settings/test', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
      const { target } = z.object({ target: z.enum(['image', 'chat']) }).parse(req.body)
      return settings.test(target)
    })
    /* the models the admin may choose from, with what OpenRouter says about them right now */
    admin.get('/api/admin/openrouter/models', async () => settings.modelCatalog())
    admin.post('/api/admin/prompt/preview', async (req) => {
      const body = z.object({ template: z.string().max(8000).optional(), productId: z.string(), fabricId: z.string(), categoryId: z.string().nullish(), notes: z.string().max(500).optional() }).parse(req.body)
      const product = db.products.get(body.productId)
      const fabric = db.fabrics.get(body.fabricId)
      if (!product || !fabric) throw notFound('محصول یا پارچه پیدا نشد.')
      if (body.template !== undefined) {
        const problem = validateTemplate(body.template)
        if (problem) throw badRequest('INVALID_TEMPLATE', problem)
      }
      const built = buildPrompt(
        {
          guidance: resolveGuidance(db.categories.list(), body.categoryId === undefined ? product.categoryId : body.categoryId),
          product: { id: product.id, name: product.name, category: product.category, seats: product.seats, aiNotes: product.aiNotes || undefined, dimensions: product.dimensions, images: [] },
          fabric: { id: fabric.id, name: fabric.name, hex: fabric.hex, properties: fabric.properties, images: [] },
          productImageCount: Math.min(3, new Set([...product.referenceImages, ...product.images]).size),
          fabricImageCount: Math.min(2, fabric.textures.length),
          notes: body.notes,
          roomAnalysis: 'Sample: a bright living room with warm wooden floor, a large window on the left giving soft daylight, no sofa yet, a free wall on the right about twice the width of the door.',
        },
        body.template ?? settings.effective().promptTemplate
      )
      return { text: built.text, version: built.version, characters: built.text.length }
    })

    admin.get('/api/admin/system', async () => {
      const s = settings.view()
      const o = s.openrouter
      const offline = !o.key.configured
      const jobs = db.generations.list()
      const done = jobs.filter((j) => j.status === 'succeeded')
      const day = Date.now() - 24 * 3600 * 1000
      return {
        provider: { name: offline ? 'mock' : 'openrouter', model: offline ? 'mock-compositor' : o.image.model, fallbackModel: offline ? null : o.image.fallbackModel, keyConfigured: o.key.configured, keyHint: o.key.hint },
        prompt: { version: s.prompt.version },
        chat: { provider: offline ? 'mock' : 'openrouter', model: offline ? 'rules' : o.chat.model, fallbackModel: offline ? null : o.chat.fallbackModel },
        analysis: { enabled: !offline && o.analysis.enabled, model: o.analysis.model },
        customers: db.customers.size,
        limits: { concurrency: config.GENERATION_CONCURRENCY, timeoutSeconds: Math.round(config.GENERATION_TIMEOUT_MS / 1000), maxAttempts: config.GENERATION_MAX_ATTEMPTS, dailyPerClient: config.DAILY_GENERATIONS_PER_CLIENT },
        stats: {
          total: jobs.length,
          succeeded: done.length,
          failed: jobs.filter((j) => j.status === 'failed').length,
          active: jobs.filter((j) => j.status === 'queued' || j.status === 'running').length,
          last24h: jobs.filter((j) => Date.parse(j.createdAt) > day).length,
          avgSeconds: done.length ? Math.round(done.reduce((s, j) => s + (j.result?.durationMs ?? 0), 0) / done.length / 1000) : 0,
        },
        server: { environment: config.NODE_ENV },
      }
    })

    /* monitoring */
    admin.get('/api/admin/generations', async () => db.generations.list().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200))
  })

  void config
}
