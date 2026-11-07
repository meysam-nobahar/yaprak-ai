import { runReminders } from './quotes/schedule'
import cors from '@fastify/cors'
import jwt from '@fastify/jwt'
import multipart from '@fastify/multipart'
import rateLimit from '@fastify/rate-limit'
import fastifyStatic from '@fastify/static'
import { existsSync } from 'node:fs'
import Fastify, { LogController } from 'fastify'
import type { FastifyInstance } from 'fastify'
import { ZodError } from 'zod'
import { DynamicChat, DynamicImageProvider, DynamicSms, SettingsService } from './settings'
import { ConversationService } from './assistant/service'
import { OtpService } from './sms/otp'
import type { SmsProvider } from './sms/types'
import type { ChatProvider } from './chat/types'
import type { Config } from './config'
import { hashPassword, seedCatalogIfEmpty } from './db/seed'
import type { Db } from './db/store'
import { JobService } from './generation/service'
import type { ImageProvider } from './generation/providers/types'
import { AppError, tooMany } from './lib/errors'
import { MAX_UPLOAD_BYTES } from './lib/image'
import { registerAdmin } from './routes/admin'
import { registerChat } from './routes/chat'
import { registerConversations } from './routes/conversations'
import { registerCategories } from './routes/categories'
import { registerMessaging } from './routes/messaging'
import { MessagingService } from './messaging/service'
import type { AdapterFactory } from './messaging/service'
import { registerCustomers } from './routes/customers'
import type { Ctx } from './routes/context'
import { purgeGuestData } from './ops/retention'
import { registerPublic } from './routes/public'
import { registerBookingsPublic } from './routes/bookings'
import { registerWhatsAppGateway } from './routes/whatsapp'
import { WhatsAppService } from './whatsapp/service'
import { registerQuotesPublic } from './routes/quotes'
import type { Storage } from './storage'
import { AdminBotService } from './adminbot/service'
import type { AdminBotDeps } from './adminbot/service'

export interface AppDeps {
  config: Config
  db: Db
  storage: Storage
  /** Omit to use whatever the admin settings select (the normal case). */
  provider?: ImageProvider
  chat?: ChatProvider
  /** Omit to use the SMS service selected in the admin settings. */
  sms?: SmsProvider
  logger?: boolean
  backoffScale?: number
  /** Test hook: replaces the real messenger client. */
  messagingAdapter?: AdapterFactory
  /** Test hook: replaces the network call the payment gateway makes. */
  payFetch?: typeof fetch
  /** Test hooks for the manager's assistant bot: the messenger client and the chat model. */
  adminBotApi?: AdminBotDeps['apiFactory']
  adminBotLlm?: AdminBotDeps['llmFactory']
}

/**
 * How long a browser may keep each file of the website. Hashed build files never change under the same name (a year);
 * the page itself, the service worker and the manifest must be checked on every visit, or a phone keeps an old page
 * that points at build files the new release has deleted; pictures, fonts and icons may be kept for a week.
 */
export function webCacheControl(file: string): string {
  const f = file.replace(/\\/g, '/')
  if (/\/assets\//.test(f)) return 'public, max-age=31536000, immutable'
  if (/(index\.html|sw\.js|\.webmanifest)$/.test(f)) return 'no-cache'
  if (/\/(images|fonts|icons)\//.test(f)) return 'public, max-age=604800'
  return 'public, max-age=3600'
}

export async function buildApp(deps: AppDeps): Promise<{ app: FastifyInstance; jobs: JobService; conversations: ConversationService; messaging: MessagingService; adminBots: AdminBotService }> {
  const { config, db, storage } = deps
  const app = Fastify({ logger: deps.logger ?? false, trustProxy: true, bodyLimit: 1024 * 1024, logController: new LogController({ disableRequestLogging: true }) })
  // Log what matters (changes and failures), not the 2-second status polling of every open browser.
  app.addHook('onResponse', (req, reply, done) => {
    if (req.method !== 'GET' || reply.statusCode >= 400) req.log.info({ method: req.method, url: req.url.split('?')[0], status: reply.statusCode, ms: Math.round(reply.elapsedTime) }, 'request')
    done()
  })

  await app.register(cors, { origin: config.CORS_ORIGIN.split(',').map((s) => s.trim()), allowedHeaders: ['content-type', 'authorization', 'x-client-id', 'idempotency-key'] })
  await app.register(rateLimit, {
    max: 240, timeWindow: '1 minute',
    // thrown as a real error so the handler below answers 429 with this message (a plain object became a 500)
    errorResponseBuilder: () => tooMany('درخواست‌ها زیاد است. کمی بعد دوباره امتحان کنید.'),
  })
  await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 4 } })
  await app.register(jwt, { secret: config.JWT_SECRET })

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof AppError) return reply.code(err.status).send({ error: { code: err.code, message: err.message } })
    if (err instanceof ZodError) {
      const first = err.issues[0]
      const field = first?.path.join('.')
      // the built-in validator messages are English; show a clear Persian one instead
      const message = first?.message && /[؀-ۿ]/.test(first.message) ? first.message : field ? `مقدار واردشده برای «${field}» معتبر نیست.` : 'اطلاعات واردشده معتبر نیست.'
      return reply.code(400).send({ error: { code: 'VALIDATION', message, field } })
    }
    const status = (err as { statusCode?: number }).statusCode
    if (status && status < 500) return reply.code(status).send({ error: { code: 'BAD_REQUEST', message: 'درخواست معتبر نیست.' } })
    app.log.error(err)
    return reply.code(500).send({ error: { code: 'INTERNAL', message: 'مشکلی پیش آمد. دوباره امتحان کنید.' } })
  })
  const webDir = config.webDir && existsSync(config.webDir) ? config.webDir : undefined
  if (webDir) await app.register(fastifyStatic, { root: webDir, wildcard: false, index: 'index.html', cacheControl: false, setHeaders: (reply, file) => { reply.header('cache-control', webCacheControl(file)) } })
  app.setNotFoundHandler((req, reply) => {
    const api = /^\/(api|files|images)(\/|$)/.test(req.url)
    // single-page app: any other page address gets index.html so client-side routes survive a refresh
    if (webDir && !api && req.method === 'GET') return reply.header('cache-control', 'no-cache').sendFile('index.html')
    return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'پیدا نشد.' } })
  })

  seedCatalogIfEmpty(db)
  const owner = db.users.find((u) => u.email === config.ADMIN_EMAIL)
  // The owner account always exists, is an active manager of everything, and starts with ADMIN_PASSWORD. Once someone changes
  // the password in the panel the environment value no longer overrides it, unless RESET_ADMIN_PASSWORD=true (lost password).
  const useEnvPassword = !owner || (!config.generatedAdminPassword && (!owner.passwordChangedAt || config.RESET_ADMIN_PASSWORD === 'true'))
  const base = owner ?? { id: 'adm-1', name: 'مدیر یاپراک', email: config.ADMIN_EMAIL, passwordHash: '', createdAt: new Date().toISOString() }
  db.users.upsert({ ...base, role: 'admin', active: true, passwordHash: useEnvPassword ? hashPassword(config.ADMIN_PASSWORD) : base.passwordHash })

  const settings = new SettingsService(db, config, deps.payFetch)
  const provider = deps.provider ?? new DynamicImageProvider(settings)
  const messaging = new MessagingService({ db, config, storage, adapterFactory: deps.messagingAdapter })
  const jobs = new JobService({ db, storage, provider, config, settings: deps.provider ? undefined : settings, freeGenerations: () => settings.effective().auth.freeGenerations, backoffScale: deps.backoffScale, onSucceeded: (job) => void messaging.deliverResult(job) })
  const sms = deps.sms ?? new DynamicSms(settings)
  const otp = new OtpService({ db, sms, policy: () => settings.effective().auth, secret: config.JWT_SECRET })
  const chat = deps.chat ?? new DynamicChat(settings)
  const conversations = new ConversationService(db, settings, chat)
  const whatsapp = new WhatsAppService(db)
  // the bot reads and acts through the panel's own API, in-process, as the linked team member (same permissions, same logic)
  const adminBots = new AdminBotService({
    db, config, storage, jobs, settings,
    apiFactory: deps.adminBotApi, llmFactory: deps.adminBotLlm, poll: config.NODE_ENV !== 'test',
    callApi: async (adminId, method, url, body) => {
      const role = db.users.get(adminId)?.role ?? 'support'
      const token = app.jwt.sign({ sub: adminId, role }, { expiresIn: '2m' })
      const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, ...(body === undefined ? {} : { payload: body as object }) })
      let parsed: unknown = res.body
      try { parsed = res.json() } catch { /* not JSON */ }
      return { status: res.statusCode, body: parsed }
    },
  })
  const ctx: Ctx = { config, db, storage, jobs, chat, settings, sms, otp, conversations, messaging, whatsapp, adminBots }
  registerPublic(app, ctx)
  registerQuotesPublic(app, ctx)
  registerBookingsPublic(app, ctx)
  registerWhatsAppGateway(app, ctx)
  registerAdmin(app, ctx)
  registerCustomers(app, ctx)
  registerChat(app, ctx)
  registerConversations(app, ctx)
  registerMessaging(app, ctx)
  registerCategories(app, ctx)
  jobs.recover()
  adminBots.start()
  app.addHook('onClose', async () => adminBots.stop())

  // privacy promise: what a visitor who never signed up left behind is erased after the retention period (checked at start and every 6 hours)
  const sweep = () => void purgeGuestData(db, storage, settings.effective().ops.guestRetentionDays).catch((e) => app.log.error(e, 'guest data cleanup failed'))
  if (config.NODE_ENV !== 'test') {
    setTimeout(sweep, 30_000).unref()
    const timer = setInterval(sweep, 6 * 3_600_000)
    timer.unref()
    app.addHook('onClose', async () => clearInterval(timer))
    // instalment reminders: checked every minute
    const remind = setInterval(() => void runReminders({ db, sms, settings }).catch((e) => app.log.error(e, 'payment reminders failed')), 60_000)
    remind.unref()
    app.addHook('onClose', async () => clearInterval(remind))
  }

  return { app, jobs, conversations, messaging, adminBots }
}
