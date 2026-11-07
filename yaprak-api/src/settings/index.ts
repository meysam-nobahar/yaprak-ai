import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { MockChat } from '../chat/mock'
import type { ChatProvider, ChatRequest } from '../chat/types'
import type { Config } from '../config'
import type { Db } from '../db/store'
import { MockProvider } from '../generation/providers/mock'
import type { ImageProvider, ProviderRequest, ProviderResult } from '../generation/providers/types'
import { DEFAULT_TEMPLATE, promptVersionFor, validateTemplate } from '../generation/prompts'
import { badRequest } from '../lib/errors'
import { AssistantPatchSchema, DEFAULT_ASSISTANT, PERSONA_PRESETS } from '../assistant/settings'
import type { AssistantPatch, AssistantSettings } from '../assistant/settings'
import { OpenRouterClient } from '../openrouter/client'
import {
  CHAT_MODELS, CHAT_MODEL_IDS, DEFAULT_ANALYSIS_MODEL, DEFAULT_CHAT_FALLBACK, DEFAULT_CHAT_MODEL, DEFAULT_IMAGE_MODEL, IMAGE_MODELS, IMAGE_MODEL_IDS, QUALITIES, RESOLUTIONS,
  imageModel, isChatModel, isImageModel,
} from '../openrouter/catalog'
import type { Quality, Resolution } from '../openrouter/catalog'
import { OpenRouterChat } from '../openrouter/chat'
import { OpenRouterError } from '../openrouter/errors'
import { OpenRouterImageProvider } from '../openrouter/image-provider'
import { DEFAULT_PRIVACY, DEFAULT_TERMS } from '../legal/defaults'
import { ZarinpalGateway } from '../payments/zarinpal'
import { DEFAULT_OPS, OpsPatchSchema } from '../ops/settings'
import type { OpsSettings } from '../ops/settings'
import { MockSms } from '../sms/mock'
import { SmsIrProvider } from '../sms/smsir'
import type { BulkResult, SmsProvider } from '../sms/types'

/** Everything the admin can set about OpenRouter, the only AI service. One key serves images, chat and room analysis. */
export interface OpenRouterStored {
  apiKey?: string
  /** A relay outside Iran (Cloudflare Worker) that forwards to openrouter.ai; the server's own route is filtered and unstable. */
  relayUrl?: string
  relayKey?: string
  imageModel?: string
  imageFallbackModel?: string
  quality?: Quality
  resolution?: Resolution
  chatModel?: string
  chatFallbackModel?: string
  analysisEnabled?: boolean
  analysisModel?: string
}

export interface StoredSettings {
  id: 'main'
  openrouter?: OpenRouterStored
  /** The layout before OpenRouter became the only service. Read once to carry the key over, never written again. */
  image?: { openrouterApiKey?: string; openrouterModel?: string }
  chat?: unknown
  analysis?: { enabled?: boolean; model?: string }
  auth?: Partial<AuthSettings>
  ops?: Partial<OpsSettings>
  legal?: { terms?: string; privacy?: string }
  sms?: { provider?: 'smsir' | 'mock'; apiKey?: string; lineNumber?: number; templateId?: number; paramName?: string }
  assistant?: AssistantPatch
  /** Online payment of quotes (Zarinpal). The merchant id is a secret. */
  payment?: { merchantId?: string; sandbox?: boolean }
  promptTemplate?: string
  /** Which built-in fabric catalog this database has been given (see db/seed.ts). */
  fabricCatalog?: string
  updatedAt: string
}

/** Sign-up and verification-code rules the admin can change. */
export interface AuthSettings {
  freeGenerations: number
  askAge: boolean
  ageRequired: boolean
  minAge: number
  otpLength: number
  otpTtlSeconds: number
  resendSeconds: number
  maxAttempts: number
  maxSendsPerDay: number
  signupMessage: string
}

export const DEFAULT_SIGNUP_MESSAGE = 'پیش‌نمایش‌های رایگان شما تمام شد. برای ادامه، ثبت‌نام کنید.'

export interface EffectiveOpenRouter {
  apiKey?: string
  relayUrl?: string
  relayKey?: string
  imageModel: string
  imageFallbackModel?: string
  quality: Quality
  resolution: Resolution
  chatModel: string
  chatFallbackModel?: string
  analysisEnabled: boolean
  analysisModel: string
}

export interface EffectiveSettings {
  openrouter: EffectiveOpenRouter
  auth: AuthSettings
  ops: OpsSettings
  legal: { terms: string; privacy: string; custom: { terms: boolean; privacy: boolean } }
  sms: { provider: 'smsir' | 'mock'; apiKey?: string; lineNumber?: number; templateId?: number; paramName: string }
  assistant: AssistantSettings
  payment: { merchantId?: string; sandbox: boolean }
  promptTemplate?: string
}

const key = z.string().trim().min(8).max(300)
const imageId = z.enum(IMAGE_MODEL_IDS)
const chatId = z.enum(CHAT_MODEL_IDS)

/** `undefined` = leave as is, `null` = remove the admin override (fall back to the server environment / default). */
export const SettingsPatchSchema = z.object({
  openrouter: z.object({
    apiKey: key.nullish(),
    relayUrl: z.string().trim().regex(/^https:\/\/[\w.-]+(\/[\w./-]*)?$/, 'نشانی رله باید با https:// شروع شود.').transform((u) => u.replace(/\/+$/, '')).nullish(),
    relayKey: z.string().trim().min(8).max(200).nullish(),
    imageModel: imageId.nullish(),
    imageFallbackModel: imageId.nullish(),
    quality: z.enum(QUALITIES).nullish(),
    resolution: z.enum(RESOLUTIONS).nullish(),
    chatModel: chatId.nullish(),
    chatFallbackModel: chatId.nullish(),
    analysisEnabled: z.boolean().nullish(),
    analysisModel: chatId.nullish(),
  }).partial().optional(),
  auth: z.object({
    freeGenerations: z.number().int().min(0).max(100).nullish(),
    askAge: z.boolean().nullish(),
    ageRequired: z.boolean().nullish(),
    minAge: z.number().int().min(0).max(40).nullish(),
    otpLength: z.number().int().min(4).max(6).nullish(),
    otpTtlSeconds: z.number().int().min(60).max(900).nullish(),
    resendSeconds: z.number().int().min(20).max(600).nullish(),
    maxAttempts: z.number().int().min(3).max(10).nullish(),
    maxSendsPerDay: z.number().int().min(3).max(50).nullish(),
    signupMessage: z.string().trim().min(5).max(200).nullish(),
  }).partial().optional(),
  ops: OpsPatchSchema.optional(),
  /** `null` puts a text back to the built-in draft. */
  legal: z.object({ terms: z.string().trim().min(50).max(30_000).nullish(), privacy: z.string().trim().min(50).max(30_000).nullish() }).partial().optional(),
  /** `null` puts every assistant setting back to the built-in defaults. */
  assistant: AssistantPatchSchema.nullable().optional(),
  sms: z.object({
    provider: z.enum(['smsir', 'mock']).nullish(),
    apiKey: key.nullish(),
    lineNumber: z.number().int().positive().nullish(),
    templateId: z.number().int().positive().nullish(),
    paramName: z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_]{0,30}$/, 'نام متغیر قالب فقط حرف و عدد انگلیسی باشد.').nullish(),
  }).partial().optional(),
  payment: z.object({ merchantId: z.string().trim().regex(/^[0-9a-fA-F-]{30,40}$/, 'کد پذیرندهٔ زرین‌پال (مرچنت) را همان‌طور که در پنل زرین‌پال است وارد کنید.').nullish(), sandbox: z.boolean().nullish() }).partial().optional(),
  promptTemplate: z.string().max(8000).nullish(),
})
export type SettingsPatch = z.infer<typeof SettingsPatchSchema>

const mask = (k?: string) => (k ? '••••' + k.slice(-4) : null)

/** Carries a pre-OpenRouter-only database forward: the OpenRouter key and model survive, every other service's key is dropped on the next save. */
function migrate(raw: StoredSettings): StoredSettings {
  const legacy: OpenRouterStored = {}
  if (raw.image?.openrouterApiKey) legacy.apiKey = raw.image.openrouterApiKey
  if (isImageModel(raw.image?.openrouterModel)) legacy.imageModel = raw.image!.openrouterModel
  if (typeof raw.analysis?.enabled === 'boolean') legacy.analysisEnabled = raw.analysis.enabled
  const merged = { ...legacy, ...(raw.openrouter ?? {}) }
  const { image: _i, chat: _c, analysis: _a, ...rest } = raw
  return { ...rest, ...(Object.keys(merged).length ? { openrouter: merged } : {}) }
}

/** Admin-editable runtime settings stored in the database, layered over the server environment. */
export class SettingsService {
  private readonly image = new Map<string, ImageProvider>()
  private readonly chat = new Map<string, ChatProvider>()
  private readonly sms = new Map<string, SmsProvider>()
  private clientCache?: { id: string; client: OpenRouterClient }
  /** One shared offline sender, so a code requested before sms.ir is configured can still be read in tests. */
  private readonly mockSms: MockSms

  constructor(
    private readonly db: Db,
    private readonly config: Config,
    /** Test hook: the network call the payment gateway makes. */
    private readonly payFetch?: typeof fetch
  ) {
    this.mockSms = new MockSms(config.NODE_ENV !== 'test')
  }

  private stored(): StoredSettings {
    return migrate(this.db.settings.get('main') ?? { id: 'main', updatedAt: new Date(0).toISOString() })
  }

  effective(): EffectiveSettings {
    const s = this.stored()
    const c = this.config
    const o = s.openrouter ?? {}
    const apiKey = o.apiKey ?? c.OPENROUTER_API_KEY
    const pick = <T extends string>(stored: unknown, env: string | undefined, fallback: T, ok: (x: unknown) => x is string): T => (ok(stored) ? stored : ok(env) ? env : fallback) as T
    const imageModelId = pick(o.imageModel, c.OPENROUTER_IMAGE_MODEL, DEFAULT_IMAGE_MODEL, isImageModel)
    const chatModelId = pick(o.chatModel, c.OPENROUTER_CHAT_MODEL, DEFAULT_CHAT_MODEL, isChatModel)
    // a stand-in model only when the owner chose one: a picture drawn by a model nobody picked looks like the setting is ignored
    const imageFallback = o.imageFallbackModel ?? c.OPENROUTER_IMAGE_FALLBACK_MODEL
    const chatFallback = o.chatFallbackModel ?? c.OPENROUTER_CHAT_FALLBACK_MODEL ?? DEFAULT_CHAT_FALLBACK
    return {
      openrouter: {
        apiKey,
        relayUrl: o.relayUrl,
        relayKey: o.relayKey,
        imageModel: imageModelId,
        imageFallbackModel: isImageModel(imageFallback) && imageFallback !== imageModelId ? imageFallback : undefined,
        quality: o.quality ?? 'auto',
        resolution: o.resolution ?? 'auto',
        chatModel: chatModelId,
        chatFallbackModel: isChatModel(chatFallback) && chatFallback !== chatModelId ? chatFallback : undefined,
        analysisEnabled: o.analysisEnabled ?? Boolean(apiKey),
        analysisModel: isChatModel(o.analysisModel) ? o.analysisModel : DEFAULT_ANALYSIS_MODEL,
      },
      auth: {
        freeGenerations: s.auth?.freeGenerations ?? c.FREE_GENERATIONS,
        askAge: s.auth?.askAge ?? true,
        ageRequired: s.auth?.ageRequired ?? false,
        minAge: s.auth?.minAge ?? 15,
        otpLength: s.auth?.otpLength ?? 5,
        otpTtlSeconds: s.auth?.otpTtlSeconds ?? 120,
        resendSeconds: s.auth?.resendSeconds ?? 60,
        maxAttempts: s.auth?.maxAttempts ?? 5,
        maxSendsPerDay: s.auth?.maxSendsPerDay ?? 8,
        signupMessage: s.auth?.signupMessage ?? DEFAULT_SIGNUP_MESSAGE,
      },
      ops: { ...DEFAULT_OPS, ...(c.REQUIRE_COMPLETE_CATALOG ? { requireCompleteCatalog: c.REQUIRE_COMPLETE_CATALOG === 'true' } : {}), ...(s.ops ?? {}) },
      legal: { terms: s.legal?.terms ?? DEFAULT_TERMS, privacy: s.legal?.privacy ?? DEFAULT_PRIVACY, custom: { terms: Boolean(s.legal?.terms), privacy: Boolean(s.legal?.privacy) } },
      sms: {
        provider: s.sms?.provider ?? (s.sms?.apiKey ?? c.SMSIR_API_KEY ? 'smsir' : 'mock'),
        apiKey: s.sms?.apiKey ?? c.SMSIR_API_KEY,
        lineNumber: s.sms?.lineNumber ?? c.SMSIR_LINE_NUMBER,
        templateId: s.sms?.templateId ?? c.SMSIR_OTP_TEMPLATE_ID,
        paramName: s.sms?.paramName ?? 'Code',
      },
      assistant: { ...DEFAULT_ASSISTANT, ...(s.assistant ?? {}) },
      payment: { merchantId: s.payment?.merchantId, sandbox: s.payment?.sandbox ?? false },
      promptTemplate: s.promptTemplate,
    }
  }

  /** What the admin panel sees: no secrets, only whether each key exists and where it comes from. */
  view() {
    const s = this.stored()
    const e = this.effective()
    const o = e.openrouter
    const src = (admin?: string, env?: string) => (admin ? 'admin' : env ? 'env' : 'none')
    const template = e.promptTemplate ?? DEFAULT_TEMPLATE
    return {
      openrouter: {
        key: { configured: Boolean(o.apiKey), hint: mask(o.apiKey), source: src(s.openrouter?.apiKey, this.config.OPENROUTER_API_KEY) },
        ready: Boolean(o.apiKey),
        relay: { url: o.relayUrl ?? null, keyConfigured: Boolean(o.relayKey) },
        image: { model: o.imageModel, fallbackModel: o.imageFallbackModel ?? null, quality: o.quality, resolution: o.resolution },
        chat: { model: o.chatModel, fallbackModel: o.chatFallbackModel ?? null },
        analysis: { enabled: o.analysisEnabled, model: o.analysisModel },
        catalog: { image: IMAGE_MODELS, chat: CHAT_MODELS, qualities: QUALITIES, resolutions: RESOLUTIONS },
      },
      auth: e.auth,
      ops: e.ops,
      legal: e.legal,
      assistant: { ...e.assistant, presets: Object.entries(PERSONA_PRESETS).map(([key, v]) => ({ key, label: v.label, text: v.text })), isDefault: !s.assistant, defaults: DEFAULT_ASSISTANT },
      sms: {
        provider: e.sms.provider,
        providerSource: s.sms?.provider ? 'admin' : 'env',
        key: { configured: Boolean(e.sms.apiKey), hint: mask(e.sms.apiKey), source: src(s.sms?.apiKey, this.config.SMSIR_API_KEY) },
        lineNumber: e.sms.lineNumber ?? null,
        templateId: e.sms.templateId ?? null,
        paramName: e.sms.paramName,
        ready: e.sms.provider === 'smsir' && Boolean(e.sms.apiKey && e.sms.templateId),
      },
      payment: { key: { configured: Boolean(e.payment.merchantId), hint: mask(e.payment.merchantId), source: s.payment?.merchantId ? 'admin' : 'none' }, sandbox: e.payment.sandbox, ready: Boolean(e.payment.merchantId) },
      prompt: { template, isDefault: !e.promptTemplate, version: promptVersionFor(e.promptTemplate), defaultTemplate: DEFAULT_TEMPLATE },
      updatedAt: s.updatedAt,
    }
  }

  update(raw: unknown, by = 'تیم') {
    const patch = SettingsPatchSchema.parse(raw)
    const before = this.stored()
    const next: StoredSettings = structuredClone(before)
    const apply = <T extends object>(current: T | undefined, p: Partial<Record<keyof T, unknown>> | undefined): T | undefined => {
      if (!p) return current
      const out = { ...(current ?? {}) } as Record<string, unknown>
      for (const [k, v] of Object.entries(p)) {
        if (v === undefined) continue
        if (v === null) delete out[k]
        else out[k] = v
      }
      return Object.keys(out).length ? (out as T) : undefined
    }
    next.openrouter = apply(next.openrouter, patch.openrouter)
    next.auth = apply(next.auth, patch.auth)
    next.sms = apply(next.sms, patch.sms)
    next.ops = apply(next.ops, patch.ops)
    next.legal = apply(next.legal, patch.legal)
    next.payment = apply(next.payment, patch.payment)
    if (patch.assistant === null) delete next.assistant
    else if (patch.assistant) next.assistant = { ...(next.assistant ?? {}), ...patch.assistant }
    const asst = { ...DEFAULT_ASSISTANT, ...(next.assistant ?? {}) }
    if (asst.preset === 'custom' && !asst.customPersona.trim()) throw badRequest('PERSONA_REQUIRED', 'برای شخصیت سفارشی، متن شخصیت را بنویسید.')
    if (patch.promptTemplate !== undefined) {
      if (patch.promptTemplate === null || patch.promptTemplate.trim() === DEFAULT_TEMPLATE.trim()) delete next.promptTemplate
      else {
        const problem = validateTemplate(patch.promptTemplate)
        if (problem) throw badRequest('INVALID_TEMPLATE', problem)
        next.promptTemplate = patch.promptTemplate
      }
    }
    const ops = { ...DEFAULT_OPS, ...(next.ops ?? {}) }
    if (ops.slaCriticalMinutes <= ops.slaMinutes) throw badRequest('BAD_SLA', 'زمان «بحرانی» باید از زمان هدف پاسخ‌گویی بیشتر باشد.')
    const or = next.openrouter
    if (or?.imageFallbackModel && or.imageFallbackModel === (or.imageModel ?? this.effective().openrouter.imageModel)) throw badRequest('SAME_MODEL', 'مدل جایگزین نباید با مدل اصلی یکی باشد.')
    if (or?.chatFallbackModel && or.chatFallbackModel === (or.chatModel ?? this.effective().openrouter.chatModel)) throw badRequest('SAME_MODEL', 'مدل جایگزین گفتگو نباید با مدل اصلی یکی باشد.')
    if (next.sms?.provider === 'smsir' && !(next.sms.apiKey ?? this.config.SMSIR_API_KEY)) throw badRequest('KEY_REQUIRED', 'برای sms.ir کلید API لازم است.')
    if (next.sms?.provider === 'smsir' && !(next.sms.templateId ?? this.config.SMSIR_OTP_TEMPLATE_ID)) throw badRequest('TEMPLATE_REQUIRED', 'برای ارسال کد تأیید، شناسهٔ قالب sms.ir لازم است.')
    next.updatedAt = new Date().toISOString()
    this.db.settings.upsert(next)
    if ((before.promptTemplate ?? null) !== (next.promptTemplate ?? null)) this.recordPrompt(next.promptTemplate, by)
    this.image.clear()
    this.chat.clear()
    this.sms.clear()
    this.clientCache = undefined
    return this.view()
  }

  /** The online payment gateway, or null while no merchant id is set. */
  paymentGateway(): ZarinpalGateway | null {
    const p = this.effective().payment
    return p.merchantId ? new ZarinpalGateway(p.merchantId, p.sandbox, this.payFetch) : null
  }

  /** Every change of the image prompt is kept (the last 60): who, when, and the whole text. */
  private recordPrompt(template: string | undefined, by: string) {
    const text = template ?? DEFAULT_TEMPLATE
    this.db.promptVersions.upsert({ id: `pv-${randomUUID().slice(0, 8)}`, version: promptVersionFor(template), template: text, at: new Date().toISOString(), by })
    const all = this.db.promptVersions.list().sort((a, b) => b.at.localeCompare(a.at))
    for (const old of all.slice(60)) this.db.promptVersions.remove(old.id)
  }

  /** Newest first; the first entry equal to the live prompt is marked current. */
  promptHistory() {
    const live = this.effective().promptTemplate ?? DEFAULT_TEMPLATE
    const rows = this.db.promptVersions.list().sort((a, b) => b.at.localeCompare(a.at))
    const currentId = rows.find((r) => r.template.trim() === live.trim())?.id
    return rows.map((r) => ({ id: r.id, version: r.version, at: r.at, by: r.by, characters: r.template.length, current: r.id === currentId }))
  }

  /* ---------- OpenRouter: one client for everything ---------- */

  /** The shared OpenRouter client, or null while no key is set (the app then runs offline). */
  openrouter(): OpenRouterClient | null {
    const { apiKey: key, relayUrl, relayKey } = this.effective().openrouter
    if (!key) return null
    // through the relay when one is set: <relay>/openrouter/api/v1, with its key
    const baseUrl = relayUrl ? `${relayUrl}/openrouter/api/v1` : this.config.OPENROUTER_BASE_URL
    const id = `${key}|${baseUrl}|${relayKey ?? ''}`
    if (this.clientCache?.id !== id) {
      this.clientCache = {
        id,
        client: new OpenRouterClient({ apiKey: key, baseUrl, referer: this.config.PUBLIC_BASE_URL, title: 'YAPRAK AI Studio', extraHeaders: relayUrl && relayKey ? { 'x-relay-key': relayKey } : undefined }),
      }
    }
    return this.clientCache.client
  }

  /* ---------- providers (rebuilt whenever the relevant settings change) ---------- */

  imageProvider(): ImageProvider {
    const e = this.effective().openrouter
    const id = JSON.stringify(e)
    let p = this.image.get(id)
    if (!p) {
      const client = this.openrouter()
      p = client
        ? new OpenRouterImageProvider({ client, model: e.imageModel, fallbackModel: e.imageFallbackModel, quality: e.quality, resolution: e.resolution })
        : new MockProvider(this.config.MOCK_DELAY_MS)
      this.image.set(id, p)
    }
    return p
  }

  smsProvider(): SmsProvider {
    const e = this.effective().sms
    const id = JSON.stringify(e)
    let p = this.sms.get(id)
    if (!p) {
      p = e.provider === 'smsir' && e.apiKey ? new SmsIrProvider({ apiKey: e.apiKey, templateId: e.templateId, lineNumber: e.lineNumber, paramName: e.paramName }) : this.mockSms
      this.sms.set(id, p)
    }
    return p
  }

  chatProvider(): ChatProvider {
    const e = this.effective().openrouter
    const id = JSON.stringify(e)
    let p = this.chat.get(id)
    if (!p) {
      const client = this.openrouter()
      p = client ? new OpenRouterChat(client, e.chatModel, e.chatFallbackModel) : new MockChat()
      this.chat.set(id, p)
    }
    return p
  }

  /** The curated models with what OpenRouter says about them right now (is it listed, how many photos it takes, which sizes). */
  async modelCatalog() {
    const live = (await this.openrouter()?.imageModels()) ?? new Map()
    return {
      image: IMAGE_MODELS.map((m) => {
        const info = live.get(m.id)
        return { ...m, available: live.size === 0 ? null : Boolean(info), maxReferences: info?.maxReferences ?? m.maxReferences, aspectRatios: info?.aspectRatios ?? [], resolutions: info?.resolutions ?? [], qualities: info?.qualities ?? [] }
      }),
      chat: CHAT_MODELS,
    }
  }

  /** Cheap reachability check; never generates a picture. */
  async test(target: 'image' | 'chat'): Promise<{ ok: boolean; message: string }> {
    const e = this.effective().openrouter
    const client = this.openrouter()
    if (!client) return { ok: false, message: 'کلید OpenRouter تنظیم نشده است.' }
    try {
      if (target === 'chat') {
        await client.completeChat({ models: [e.chatModel], maxTokens: 8, messages: [{ role: 'user', content: 'ping' }], timeoutMs: 25_000 })
        return { ok: true, message: `گفتگو کار می‌کند (${e.chatModel}).` }
      }
      const key = await client.keyInfo()
      const info = (await client.imageModels()).get(e.imageModel)
      const credit = key.remaining === null ? '' : ` اعتبار باقی‌مانده: $${key.remaining.toFixed(2)}.`
      if (!info) return { ok: false, message: `کلید درست است، اما مدل ${e.imageModel} الان در فهرست OpenRouter نیست.${credit}` }
      const meta = imageModel(e.imageModel)
      return { ok: true, message: `اتصال برقرار است (${meta?.label ?? e.imageModel}؛ تا ${info.maxReferences ?? '؟'} عکس مرجع).${credit}` }
    } catch (err) {
      if (err instanceof OpenRouterError) {
        const why: Record<OpenRouterError['kind'], string> = {
          AUTH: 'کلید پذیرفته نشد؛ آن را بررسی کنید.',
          QUOTA: 'اعتبار حساب OpenRouter تمام شده است.',
          MODERATION: 'درخواست آزمایشی رد شد.',
          RATE_LIMIT: 'تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره امتحان کنید.',
          TIMEOUT: 'OpenRouter پاسخ نداد.',
          UNAVAILABLE: 'OpenRouter یا سرویس مدل الان پاسخ نمی‌دهد (مشکل از سمت آن‌هاست).',
          ROUTE: `مسیر اینترنت سرور به OpenRouter بسته یا ناپایدار است (${err.message}). اگر رله ندارید، رلهٔ کلادفلر را فعال کنید؛ اگر دارید، نشانی رله را بررسی کنید.`,
          RELAY: 'رله کلید را نپذیرفت: کلید رله در پنل با RELAY_KEY در کلادفلر یکی نیست.',
          BAD_REQUEST: `درخواست پذیرفته نشد: ${err.message}`,
          NO_OUTPUT: 'پاسخ خالی بود.',
        }
        return { ok: false, message: why[err.kind] }
      }
      return { ok: false, message: err instanceof Error ? err.message : 'اتصال برقرار نشد.' }
    }
  }
}

/** Looks up the current provider on every call, so admin changes apply without restarting the server. */
export class DynamicImageProvider implements ImageProvider {
  constructor(private readonly settings: SettingsService) {}
  get name() {
    return this.settings.imageProvider().name
  }
  limits() {
    return this.settings.imageProvider().limits?.() ?? Promise.resolve({ maxReferences: 14 })
  }
  generate(req: ProviderRequest): Promise<ProviderResult> {
    return this.settings.imageProvider().generate(req)
  }
}

export class DynamicChat implements ChatProvider {
  constructor(private readonly settings: SettingsService) {}
  get name() {
    return this.settings.chatProvider().name
  }
  get model() {
    return this.settings.chatProvider().model
  }
  stream(req: ChatRequest) {
    return this.settings.chatProvider().stream(req)
  }
}

/** Looks up the current SMS sender on every call, so admin changes apply without a restart. */
export class DynamicSms implements SmsProvider {
  constructor(private readonly settings: SettingsService) {}
  get name() {
    return this.settings.smsProvider().name
  }
  sendOtp(mobile: string, code: string) {
    return this.settings.smsProvider().sendOtp(mobile, code)
  }
  sendBulk(mobiles: string[], text: string, sendAt?: number): Promise<BulkResult> {
    return this.settings.smsProvider().sendBulk(mobiles, text, sendAt)
  }
  credit() {
    return this.settings.smsProvider().credit()
  }
}
