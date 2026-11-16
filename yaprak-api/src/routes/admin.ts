import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { CollectionInputSchema, FabricInputSchema, LoginSchema, ProductInputSchema } from '../contracts'
import type { Collection, Fabric, Product, Upload } from '../contracts'
import { verifyPassword } from '../db/seed'
import { AppError, badRequest, conflict, notFound, unauthorized } from '../lib/errors'
import { normalizeUpload } from '../lib/image'
import { readUpload } from './public'
import { z } from 'zod'
import { buildPrompt, DEFAULT_TEMPLATE, TEMPLATE_VARS, validateTemplate } from '../generation/prompts'
import { registerConversationsAdmin } from './conversations'
import { registerMessagingAdmin } from './messaging'
import { makeAdminGuard } from './auth-guard'
import { registerTeamAdmin } from './team'
import { registerBookingsAdmin } from './bookings'
import { registerWhatsAppAdmin } from './whatsapp'
import { registerQuotesAdmin } from './quotes'
import { registerReminders } from './reminders'
import { registerTagsAdmin } from './tags'
import { registerStaffPreview } from './staff-preview'
import { registerStudio } from '../studio/routes'
import { registerAdminBot } from '../adminbot/routes'
import { registerOpsAdmin } from './ops'
import { probe, serverHealth } from '../ops/connectivity'
import { auditHook, recordAudit } from '../audit'
import { maskMobile } from '../sms/mobile'
import { permissionMatrix } from './permissions'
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

  const who = (u: { id: string; name: string; role: string }) => ({ id: u.id, name: u.name, role: u.role })
  const userView = (u: { id: string; name: string; email: string; role: string }) => ({ id: u.id, name: u.name, email: u.email, role: u.role })
  const logLogin = (u: { id: string; name: string; role: string } | undefined, email: string, ok: boolean, summary: string) => {
    try {
      recordAudit(db, { by: u ? who(u) : { id: '-', name: email.slice(0, 80), role: '-' }, method: 'POST', path: '/api/auth/login', status: ok ? 200 : 401, summary })
    } catch {
      /* the log must never break sign-in */
    }
  }
  const showCode = ctx.sms.name === 'mock' && config.NODE_ENV !== 'production'

  app.post('/api/auth/login', { config: { rateLimit: { max: 8, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { email, password } = LoginSchema.parse(req.body)
    const user = db.users.find((u) => u.email.toLowerCase() === email.toLowerCase())
    // Same message for unknown user and wrong password.
    if (!user || user.active === false || !verifyPassword(password, user.passwordHash)) {
      logLogin(user, email, false, 'ورود ناموفق (ایمیل یا رمز اشتباه)')
      throw unauthorized('ایمیل یا رمز عبور درست نیست.')
    }
    if (user.twoFactor && user.mobile) {
      // password is right: now the person must prove they hold the phone. The short token below opens nothing else.
      let sent: { length: number; resendSeconds: number; code?: string }
      try {
        sent = await ctx.otp.request(user.mobile)
      } catch (e) {
        // tried again within the resend wait (closed the tab, mistyped the password): the code already sent still works
        const policy = settings.effective().auth
        if (e instanceof AppError && e.code === 'OTP_COOLDOWN' && ctx.otp.hasLiveCode(user.mobile)) sent = { length: policy.otpLength, resendSeconds: policy.resendSeconds }
        else throw e
      }
      const challenge = app.jwt.sign({ sub: user.id, role: '2fa' }, { expiresIn: '5m' })
      return reply.headers(noStore).send({ twoFactor: true, challenge, mobileHint: maskMobile(user.mobile), length: sent.length, resendSeconds: sent.resendSeconds, ...(showCode && sent.code ? { devCode: sent.code } : {}) })
    }
    logLogin(user, email, true, 'وارد پنل شد')
    const token = app.jwt.sign({ sub: user.id, role: user.role }, { expiresIn: '12h' })
    return reply.headers(noStore).send({ token, user: userView(user) })
  })

  app.post('/api/auth/login/verify', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { challenge, code } = z.object({ challenge: z.string().min(10), code: z.string().min(4).max(8) }).parse(req.body)
    let sub: string | undefined
    try {
      const claims = app.jwt.verify<{ sub?: string; role?: string }>(challenge)
      if (claims.role !== '2fa') throw new Error('wrong token')
      sub = claims.sub
    } catch {
      throw unauthorized('مهلت ورود تمام شده است. دوباره با رمز وارد شوید.')
    }
    const user = sub ? db.users.get(sub) : undefined
    if (!user || user.active === false || !user.twoFactor || !user.mobile) throw unauthorized('مهلت ورود تمام شده است. دوباره با رمز وارد شوید.')
    try {
      ctx.otp.verify(user.mobile, code.replace(/\D/g, ''))
    } catch (e) {
      logLogin(user, user.email, false, 'ورود ناموفق (کد پیامکی اشتباه)')
      throw e
    }
    logLogin(user, user.email, true, 'وارد پنل شد (با کد پیامکی)')
    const token = app.jwt.sign({ sub: user.id, role: user.role }, { expiresIn: '12h' })
    return reply.headers(noStore).send({ token, user: userView(user) })
  })

  app.register(async (admin) => {
    admin.addHook('onRequest', guard)
    admin.addHook('onResponse', auditHook(db))
    registerSmsAdmin(admin, ctx)
    registerCrmAdmin(admin, ctx)
    registerConversationsAdmin(admin, ctx)
    registerMessagingAdmin(admin, ctx)
    registerCategoriesAdmin(admin, ctx)
    registerTeamAdmin(admin, ctx)
    registerQuotesAdmin(admin, ctx)
    registerReminders(admin, ctx)
    registerTagsAdmin(admin, ctx)
    registerBookingsAdmin(admin, ctx)
    registerWhatsAppAdmin(admin, ctx)
    registerStaffPreview(admin, ctx)
    registerStudio(admin, ctx)
    registerAdminBot(admin, ctx.adminBots)
    registerOpsAdmin(admin, ctx)

    /* products */
    admin.get('/api/admin/products', async () => db.products.list())

    const saveProduct = (id: string | undefined, body: unknown): Product => {
      const input = ProductInputSchema.parse(body)
      const modularImages = input.modular ? [...input.modular.modules.flatMap((m) => m.images), ...input.modular.arrangements.flatMap((a) => a.images)] : []
      for (const u of [...input.images, ...input.referenceImages, ...modularImages]) if (!imageUrl(u)) throw badRequest('INVALID_IMAGE_URL', 'آدرس تصویر معتبر نیست.')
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
      return db.products.upsert({ ...(existing ?? { id: `prd-${randomUUID().slice(0, 8)}`, createdAt: now }), ...input, chaiseSide: input.chaiseSide ?? undefined, modular: input.modular, sku, updatedAt: now } as Product)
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
    admin.put('/api/admin/settings', async (req) => settings.update(req.body, req.adminUser?.name))
    /* where the route to outside services breaks: OpenRouter direct and through the relay, the bots, the server itself */
    admin.post('/api/admin/settings/connectivity', { config: { rateLimit: { max: 6, timeWindow: '1 minute' } } }, async () => {
      const o = settings.effective().openrouter
      const auth: Record<string, string> = o.apiKey ? { authorization: `Bearer ${o.apiKey}` } : {}
      const targets = [{ id: 'openrouter-direct', label: 'OpenRouter (مستقیم از سرور)', url: `${config.OPENROUTER_BASE_URL.replace(/\/+$/, '')}/key`, headers: auth }]
      if (o.relayUrl) targets.push({ id: 'openrouter-relay', label: 'OpenRouter (از راه رله)', url: `${o.relayUrl}/openrouter/api/v1/key`, headers: { ...auth, ...(o.relayKey ? { 'x-relay-key': o.relayKey } : {}) } })
      return { probes: await probe([...targets, ...ctx.adminBots.probeTargets()]), server: serverHealth(), relayInUse: Boolean(o.relayUrl), checkedAt: new Date().toISOString() }
    })
    admin.post('/api/admin/settings/test', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
      const { target } = z.object({ target: z.enum(['image', 'chat']) }).parse(req.body)
      return settings.test(target)
    })
    /* the models the admin may choose from, with what OpenRouter says about them right now */
    admin.get('/api/admin/openrouter/models', async () => settings.modelCatalog())
    /* the prompt's history: compare any two versions, restore an old one */
    admin.get('/api/admin/prompt/history', async () => ({ items: settings.promptHistory(), live: settings.effective().promptTemplate ?? DEFAULT_TEMPLATE }))
    admin.get<{ Params: { id: string } }>('/api/admin/prompt/history/:id', async (req) => {
      const v = db.promptVersions.get(req.params.id)
      if (!v) throw notFound('این نسخه پیدا نشد.')
      return v
    })
    admin.post<{ Params: { id: string } }>('/api/admin/prompt/history/:id/restore', async (req) => {
      const v = db.promptVersions.get(req.params.id)
      if (!v) throw notFound('این نسخه پیدا نشد.')
      settings.update({ promptTemplate: v.template }, `${req.adminUser?.name ?? 'تیم'} (بازگردانی)`)
      return { items: settings.promptHistory() }
    })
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
        limits: { concurrency: config.GENERATION_CONCURRENCY, timeoutSeconds: Math.round(config.GENERATION_TIMEOUT_MS / 1000), budgetSeconds: Math.round(config.GENERATION_BUDGET_MS / 1000), maxAttempts: config.GENERATION_MAX_ATTEMPTS, dailyPerClient: config.DAILY_GENERATIONS_PER_CLIENT },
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

    /* who may do what, and who did what */
    admin.get('/api/admin/permissions', async () => permissionMatrix())
    admin.get<{ Querystring: { limit?: string; query?: string; by?: string } }>('/api/admin/audit', async (req) => {
      const q = req.query.query?.trim().toLowerCase()
      const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100))
      return db.auditLog
        .filter((e) => (!req.query.by || e.by.id === req.query.by) && (!q || [e.summary, e.path, e.by.name].some((v) => v.toLowerCase().includes(q))))
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, limit)
    })

    /* monitoring */
    admin.get('/api/admin/generations', async () => db.generations.list().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200))
  })

  void config
}
