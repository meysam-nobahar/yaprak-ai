import { z } from 'zod'
import { CleanApisChat } from '../chat/cleanapis'
import { MockChat } from '../chat/mock'
import type { ChatProvider, ChatRequest } from '../chat/types'
import type { Config } from '../config'
import type { Db } from '../db/store'
import { GeminiProvider } from '../generation/providers/gemini'
import { KieProvider } from '../generation/providers/kie'
import { MockProvider } from '../generation/providers/mock'
import { OpenRouterProvider } from '../generation/providers/openrouter'
import type { ImageProvider, ProviderRequest, ProviderResult } from '../generation/providers/types'
import { DEFAULT_TEMPLATE, promptVersionFor, validateTemplate } from '../generation/prompts'
import { badRequest } from '../lib/errors'
import path from 'node:path'

export type ImageService = 'mock' | 'kie' | 'gemini' | 'openrouter'

export interface StoredSettings {
  id: 'main'
  image?: { provider?: ImageService; kieModel?: string; geminiModel?: string; kieApiKey?: string; geminiApiKey?: string; openrouterModel?: string; openrouterApiKey?: string }
  chat?: { model?: string; fallbackModel?: string; apiKey?: string; baseUrl?: string }
  analysis?: { enabled?: boolean; model?: string }
  promptTemplate?: string
  updatedAt: string
}

export interface EffectiveSettings {
  image: { provider: ImageService; kieModel: string; geminiModel: string; openrouterModel: string; kieApiKey?: string; geminiApiKey?: string; openrouterApiKey?: string }
  chat: { model: string; fallbackModel: string; apiKey?: string; baseUrl: string }
  analysis: { enabled: boolean; model: string }
  promptTemplate?: string
}

const key = z.string().trim().min(8).max(300)
const text = z.string().trim().min(1).max(120)

/** `undefined` = leave as is, `null` = remove the admin override (fall back to the server environment). */
export const SettingsPatchSchema = z.object({
  image: z.object({
    provider: z.enum(['mock', 'kie', 'gemini', 'openrouter']).nullish(),
    openrouterModel: text.nullish(),
    openrouterApiKey: key.nullish(),
    kieModel: text.nullish(),
    geminiModel: text.nullish(),
    kieApiKey: key.nullish(),
    geminiApiKey: key.nullish(),
  }).partial().optional(),
  chat: z.object({
    model: text.nullish(),
    fallbackModel: text.nullish(),
    apiKey: key.nullish(),
    baseUrl: z.string().trim().url().max(200).nullish(),
  }).partial().optional(),
  analysis: z.object({ enabled: z.boolean().nullish(), model: text.nullish() }).partial().optional(),
  promptTemplate: z.string().max(8000).nullish(),
})
export type SettingsPatch = z.infer<typeof SettingsPatchSchema>

const mask = (k?: string) => (k ? '••••' + k.slice(-4) : null)

/** Admin-editable runtime settings stored in the database, layered over the server environment. */
export class SettingsService {
  private readonly image = new Map<string, ImageProvider>()
  private readonly chat = new Map<string, ChatProvider>()

  constructor(
    private readonly db: Db,
    private readonly config: Config
  ) {}

  private stored(): StoredSettings {
    return this.db.settings.get('main') ?? { id: 'main', updatedAt: new Date(0).toISOString() }
  }

  effective(): EffectiveSettings {
    const s = this.stored()
    const c = this.config
    const kieApiKey = s.image?.kieApiKey ?? c.KIE_API_KEY
    const geminiApiKey = s.image?.geminiApiKey ?? c.GEMINI_API_KEY
    const openrouterApiKey = s.image?.openrouterApiKey ?? c.OPENROUTER_API_KEY
    const chatKey = s.chat?.apiKey ?? c.CLEANAPIS_API_KEY
    const provider = s.image?.provider ?? c.provider
    return {
      image: { provider, kieModel: s.image?.kieModel ?? c.KIE_IMAGE_MODEL, geminiModel: s.image?.geminiModel ?? c.GEMINI_IMAGE_MODEL, openrouterModel: s.image?.openrouterModel ?? c.OPENROUTER_IMAGE_MODEL, kieApiKey, geminiApiKey, openrouterApiKey },
      chat: { model: s.chat?.model ?? c.CHAT_MODEL, fallbackModel: s.chat?.fallbackModel ?? c.CHAT_FALLBACK_MODEL, apiKey: chatKey, baseUrl: s.chat?.baseUrl ?? c.CLEANAPIS_BASE_URL },
      analysis: { enabled: s.analysis?.enabled ?? Boolean(chatKey), model: s.analysis?.model ?? 'gemini-3.7-flash' },
      promptTemplate: s.promptTemplate,
    }
  }

  /** What the admin panel sees: no secrets, only whether each key exists and where it comes from. */
  view() {
    const s = this.stored()
    const e = this.effective()
    const src = (admin?: string, env?: string) => (admin ? 'admin' : env ? 'env' : 'none')
    const template = e.promptTemplate ?? DEFAULT_TEMPLATE
    return {
      image: {
        provider: e.image.provider,
        providerSource: s.image?.provider ? 'admin' : 'env',
        kieModel: e.image.kieModel,
        geminiModel: e.image.geminiModel,
        openrouterModel: e.image.openrouterModel,
        kieKey: { configured: Boolean(e.image.kieApiKey), hint: mask(e.image.kieApiKey), source: src(s.image?.kieApiKey, this.config.KIE_API_KEY) },
        geminiKey: { configured: Boolean(e.image.geminiApiKey), hint: mask(e.image.geminiApiKey), source: src(s.image?.geminiApiKey, this.config.GEMINI_API_KEY) },
        openrouterKey: { configured: Boolean(e.image.openrouterApiKey), hint: mask(e.image.openrouterApiKey), source: src(s.image?.openrouterApiKey, this.config.OPENROUTER_API_KEY) },
      },
      chat: {
        model: e.chat.model,
        fallbackModel: e.chat.fallbackModel,
        baseUrl: e.chat.baseUrl,
        key: { configured: Boolean(e.chat.apiKey), hint: mask(e.chat.apiKey), source: src(s.chat?.apiKey, this.config.CLEANAPIS_API_KEY) },
      },
      analysis: e.analysis,
      prompt: { template, isDefault: !e.promptTemplate, version: promptVersionFor(e.promptTemplate), defaultTemplate: DEFAULT_TEMPLATE },
      updatedAt: s.updatedAt,
    }
  }

  update(raw: unknown) {
    const patch = SettingsPatchSchema.parse(raw)
    const next: StoredSettings = structuredClone(this.stored())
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
    next.image = apply(next.image, patch.image)
    next.chat = apply(next.chat, patch.chat)
    next.analysis = apply(next.analysis, patch.analysis)
    if (patch.promptTemplate !== undefined) {
      if (patch.promptTemplate === null || patch.promptTemplate.trim() === DEFAULT_TEMPLATE.trim()) delete next.promptTemplate
      else {
        const problem = validateTemplate(patch.promptTemplate)
        if (problem) throw badRequest('INVALID_TEMPLATE', problem)
        next.promptTemplate = patch.promptTemplate
      }
    }
    const p = next.image?.provider
    if ((p ?? this.config.provider) === 'kie' && !(next.image?.kieApiKey ?? this.config.KIE_API_KEY)) throw badRequest('KEY_REQUIRED', 'برای KIE.AI کلید API لازم است.')
    if ((p ?? this.config.provider) === 'gemini' && !(next.image?.geminiApiKey ?? this.config.GEMINI_API_KEY)) throw badRequest('KEY_REQUIRED', 'برای Gemini کلید API لازم است.')
    // the built-in default may stay keyless (offline until a key is set); an explicit choice may not
    if (p === 'openrouter' && !(next.image?.openrouterApiKey ?? this.config.OPENROUTER_API_KEY)) throw badRequest('KEY_REQUIRED', 'برای OpenRouter کلید API لازم است.')
    next.updatedAt = new Date().toISOString()
    this.db.settings.upsert(next)
    this.image.clear()
    this.chat.clear()
    return this.view()
  }

  /* ---------- providers (rebuilt whenever the relevant settings change) ---------- */

  imageProvider(): ImageProvider {
    const e = this.effective().image
    const id = JSON.stringify(e)
    let p = this.image.get(id)
    if (!p) {
      if (e.provider === 'kie' && e.kieApiKey) p = new KieProvider({ apiKey: e.kieApiKey, model: e.kieModel, cacheFile: path.join(this.config.dataDir, 'kie-uploads.json') })
      else if (e.provider === 'openrouter' && e.openrouterApiKey) p = new OpenRouterProvider({ apiKey: e.openrouterApiKey, model: e.openrouterModel, baseUrl: this.config.OPENROUTER_BASE_URL })
      else if (e.provider === 'gemini' && e.geminiApiKey) p = new GeminiProvider({ apiKey: e.geminiApiKey, model: e.geminiModel })
      else p = new MockProvider(this.config.MOCK_DELAY_MS)
      this.image.set(id, p)
    }
    return p
  }

  chatProvider(): ChatProvider {
    const e = this.effective().chat
    const id = JSON.stringify(e)
    let p = this.chat.get(id)
    if (!p) {
      p = e.apiKey ? new CleanApisChat({ apiKey: e.apiKey, model: e.model, fallbackModel: e.fallbackModel, baseUrl: e.baseUrl }) : new MockChat()
      this.chat.set(id, p)
    }
    return p
  }

  /** Lists the models the chat gateway offers (for the admin dropdowns). */
  async chatModels(): Promise<{ id: string; vision: boolean; webSearch: boolean }[]> {
    const e = this.effective().chat
    if (!e.apiKey) throw badRequest('KEY_REQUIRED', 'ابتدا کلید API گفتگو را وارد کنید.')
    const res = await fetch(`${e.baseUrl.replace(/\/+$/, '')}/models`, { headers: { authorization: `Bearer ${e.apiKey}` }, signal: AbortSignal.timeout(15_000) }).catch(() => undefined)
    if (!res?.ok) throw badRequest('MODELS_UNAVAILABLE', 'فهرست مدل‌ها دریافت نشد؛ کلید یا آدرس را بررسی کنید.')
    const json = (await res.json()) as { data?: { id: string; capabilities?: string[]; architecture?: { input_modalities?: string[] } }[] }
    return (json.data ?? []).map((m) => ({ id: m.id, vision: Boolean(m.capabilities?.includes('vision') || m.architecture?.input_modalities?.includes('image')), webSearch: Boolean(m.capabilities?.includes('web_search')) }))
  }

  /** Image-editing models OpenRouter offers (public list, no key needed) for the admin dropdown. */
  async imageModels(): Promise<{ id: string; name: string; note: string }[]> {
    const base = this.config.OPENROUTER_BASE_URL.replace(/\/+$/, '')
    const res = await fetch(`${base}/models?output_modalities=image`, { signal: AbortSignal.timeout(15_000) }).catch(() => undefined)
    if (!res?.ok) throw badRequest('MODELS_UNAVAILABLE', 'فهرست مدل‌ها دریافت نشد.')
    const json = (await res.json()) as { data?: { id: string; name?: string; architecture?: { input_modalities?: string[] }; pricing?: { image?: string; completion?: string } }[] }
    return (json.data ?? [])
      .filter((m) => m.architecture?.input_modalities?.includes('image') && !m.id.startsWith('openrouter/'))
      .map((m) => {
        const out = Number(m.pricing?.completion)
        return { id: m.id, name: m.name ?? m.id, note: out > 0 ? `$${(out * 1_000_000).toFixed(2)} / 1M` : Number(m.pricing?.image) > 0 ? `$${m.pricing!.image} / image` : '' }
      })
  }

  /** Cheap reachability check for a configured service; never generates anything. */
  async test(target: 'image' | 'chat'): Promise<{ ok: boolean; message: string }> {
    const e = this.effective()
    try {
      if (target === 'chat') {
        if (!e.chat.apiKey) return { ok: false, message: 'کلید API گفتگو تنظیم نشده است.' }
        const res = await fetch(`${e.chat.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
          method: 'POST',
          headers: { authorization: `Bearer ${e.chat.apiKey}`, 'content-type': 'application/json' },
          body: JSON.stringify({ model: e.chat.model, max_tokens: 8, messages: [{ role: 'user', content: 'ping' }] }),
          signal: AbortSignal.timeout(25_000),
        })
        const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } }
        return res.ok ? { ok: true, message: `اتصال برقرار است (${e.chat.model}).` } : { ok: false, message: body.error?.message ?? `خطای ${res.status}` }
      }
      if (e.image.provider === 'kie') {
        if (!e.image.kieApiKey) return { ok: false, message: 'کلید API تنظیم نشده است.' }
        const res = await fetch('https://api.kie.ai/api/v1/chat/credit', { headers: { authorization: `Bearer ${e.image.kieApiKey}` }, signal: AbortSignal.timeout(15_000) })
        const body = (await res.json().catch(() => ({}))) as { code?: number; msg?: string; data?: number }
        return body.code === 200 ? { ok: true, message: `اتصال برقرار است. اعتبار باقی‌مانده: ${body.data ?? '—'}` } : { ok: false, message: body.msg ?? `خطای ${res.status}` }
      }
      if (e.image.provider === 'openrouter') {
        if (!e.image.openrouterApiKey) return { ok: false, message: 'کلید API تنظیم نشده است.' }
        const res = await fetch(`${this.config.OPENROUTER_BASE_URL.replace(/\/+$/, '')}/key`, { headers: { authorization: `Bearer ${e.image.openrouterApiKey}` }, signal: AbortSignal.timeout(15_000) })
        const body = (await res.json().catch(() => ({}))) as { data?: { limit_remaining?: number | null; usage?: number }; error?: { message?: string } }
        if (!res.ok) return { ok: false, message: body.error?.message ?? `خطای ${res.status}؛ کلید را بررسی کنید.` }
        const left = body.data?.limit_remaining
        return { ok: true, message: `اتصال برقرار است (${e.image.openrouterModel}).${typeof left === 'number' ? ` اعتبار باقی‌مانده: $${left.toFixed(2)}` : ''}` }
      }
      if (e.image.provider === 'gemini') {
        if (!e.image.geminiApiKey) return { ok: false, message: 'کلید API تنظیم نشده است.' }
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(e.image.geminiModel)}`, { headers: { 'x-goog-api-key': e.image.geminiApiKey }, signal: AbortSignal.timeout(15_000) })
        return res.ok ? { ok: true, message: `مدل ${e.image.geminiModel} در دسترس است.` } : { ok: false, message: `خطای ${res.status}؛ کلید یا نام مدل را بررسی کنید.` }
      }
      return { ok: true, message: 'حالت آفلاین (آزمایشی) فعال است؛ سرویس بیرونی لازم نیست.' }
    } catch (err) {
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
