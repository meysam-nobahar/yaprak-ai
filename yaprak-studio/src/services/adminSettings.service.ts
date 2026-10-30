import { API_ENABLED, apiFetch } from '@/lib/api'

export interface KeyState {
  configured: boolean
  hint: string | null
  source: 'admin' | 'env' | 'none'
}

export type Tier = 'quality' | 'balanced' | 'fast'
export type Quality = 'auto' | 'low' | 'medium' | 'high'
export type Resolution = 'auto' | '1K' | '2K' | '4K'

/** One model the admin may choose (the list is fixed in the server code). */
export interface ImageModelOption {
  id: string
  label: string
  tier: Tier
  note: string
  maxReferences: number
}

export interface ChatModelOption {
  id: string
  label: string
  tier: Tier
  note: string
}

/** The same models with what OpenRouter says about them right now. */
export interface ImageModelLive extends ImageModelOption {
  /** null = OpenRouter could not be asked (no key, offline). */
  available: boolean | null
  aspectRatios: string[]
  resolutions: string[]
  qualities: string[]
}

/** What the server measured on its routes to outside services. */
export interface ConnectivityReport {
  probes: { id: string; label: string; ok: boolean; status: number | null; ms: number | null; note: string }[]
  server: { uptimeSeconds: number; rssMb: number; heapMb: number; node: string }
  relayInUse: boolean
  checkedAt: string
}

export interface OpenRouterView {
  key: KeyState
  ready: boolean
  relay: { url: string | null; keyConfigured: boolean }
  image: { model: string; fallbackModel: string | null; quality: Quality; resolution: Resolution }
  chat: { model: string; fallbackModel: string | null }
  analysis: { enabled: boolean; model: string }
  catalog: { image: ImageModelOption[]; chat: ChatModelOption[]; qualities: Quality[]; resolutions: Resolution[] }
}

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

export interface OpsSettings {
  slaMinutes: number
  slaCriticalMinutes: number
  slaWorkingHoursOnly: boolean
  autoAssignHandoffs: boolean
  autoAssignCustomers: boolean
  requireCompleteCatalog: boolean
  guestRetentionDays: number
  bookingEnabled: boolean
  bookingSlotMinutes: number
  bookingDaysAhead: number
  bookingParallel: number
  bookingLeadHours: number
}

export interface SmsView {
  provider: 'smsir' | 'mock'
  providerSource: 'admin' | 'env'
  key: KeyState
  lineNumber: number | null
  templateId: number | null
  paramName: string
  ready: boolean
}

export interface SmsLogEntry {
  id: string
  at: string
  kind: 'otp' | 'single' | 'bulk' | 'test'
  to: string[]
  text: string
  ok: boolean
  error?: string
  cost?: number
  provider: string
}

export interface SmsSendInput {
  audience: 'numbers' | 'customers'
  mobiles?: string[]
  text: string
  sendAt?: string
  /** Set when sent from a customer's profile, so it appears in that customer's history. */
  customerId?: string
}

export type PersonaPreset = 'friendly' | 'professional' | 'expert' | 'concise' | 'custom'

/** Everything the admin can set about the customer assistant. */
export interface AssistantConfig {
  enabled: boolean
  name: string
  preset: PersonaPreset
  customPersona: string
  replyLength: 'short' | 'medium' | 'detailed'
  emoji: boolean
  extraInstructions: string
  forbidden: string[]
  knowledge: string
  faq: { q: string; a: string }[]
  greeting: string
  quickReplies: string[]
  cannedReplies: string[]
  handoffKeywords: string[]
  handoffAiRules: string
  handoffMessage: string
  handoffOffHoursMessage: string
  handoffOfferButton: boolean
  handoffPauseAi: boolean
  hoursEnabled: boolean
  hoursFrom: string
  hoursTo: string
  hoursDays: number[]
  memoryEnabled: boolean
  memoryWindow: number
  memoryAutoSummarize: boolean
  memoryMaxFacts: number
}

export interface AssistantView extends AssistantConfig {
  presets: { key: string; label: string; text: string }[]
  isDefault: boolean
  defaults: AssistantConfig
}

export interface AdminSettings {
  openrouter: OpenRouterView
  ops: OpsSettings
  legal: { terms: string; privacy: string; custom: { terms: boolean; privacy: boolean } }
  auth: AuthSettings
  sms: SmsView
  assistant: AssistantView
  payment: { key: KeyState; sandbox: boolean; ready: boolean }
  prompt: { template: string; isDefault: boolean; version: string; defaultTemplate: string }
  updatedAt: string
  templateVars: { name: string; description: string; required?: boolean }[]
  products: { id: string; name: string }[]
  fabrics: { id: string; name: string }[]
}

/** `undefined` = unchanged, `null` = remove the override and fall back to the server environment. */
export interface SettingsPatch {
  openrouter?: {
    apiKey?: string | null
    relayUrl?: string | null
    relayKey?: string | null
    imageModel?: string | null
    imageFallbackModel?: string | null
    quality?: Quality | null
    resolution?: Resolution | null
    chatModel?: string | null
    chatFallbackModel?: string | null
    analysisEnabled?: boolean | null
    analysisModel?: string | null
  }
  auth?: Partial<AuthSettings>
  ops?: Partial<OpsSettings>
  /** `null` puts a text back to the built-in draft. */
  legal?: { terms?: string | null; privacy?: string | null }
  /** `null` puts every assistant setting back to the defaults. */
  assistant?: Partial<AssistantConfig> | null
  sms?: { provider?: 'smsir' | 'mock' | null; apiKey?: string | null; lineNumber?: number | null; templateId?: number | null; paramName?: string | null }
  payment?: { merchantId?: string | null; sandbox?: boolean | null }
  promptTemplate?: string | null
}

export interface IAdminSettingsService {
  /** null when the app runs without a server. */
  load(): Promise<AdminSettings | null>
  save(patch: SettingsPatch): Promise<AdminSettings>
  test(target: 'image' | 'chat'): Promise<{ ok: boolean; message: string }>
  connectivity(): Promise<ConnectivityReport>
  /** The curated models with their live capabilities. */
  openrouterModels(): Promise<{ image: ImageModelLive[]; chat: ChatModelOption[] }>
  testSms(target: 'credit' | 'otp', mobile?: string): Promise<{ ok: boolean; message: string }>
  sendSms(input: SmsSendInput): Promise<{ sent: number; invalid: string[]; cost: number; scheduled: boolean }>
  smsLog(): Promise<SmsLogEntry[]>
  /** Tries the assistant with settings that are not saved yet. */
  assistantPreview(messages: { role: 'user' | 'assistant'; content: string }[], assistant?: Partial<AssistantConfig>): Promise<{ text: string; handoff: boolean }>
  assistantPrompt(assistant?: Partial<AssistantConfig>): Promise<{ text: string; characters: number }>
  preview(input: { productId: string; fabricId: string; categoryId?: string | null; template?: string; notes?: string }): Promise<{ text: string; version: string; characters: number }>
}

const offline: IAdminSettingsService = {
  load: async () => null,
  save: async () => { throw new Error('سرور متصل نیست.') },
  test: async () => ({ ok: false, message: 'سرور متصل نیست.' }),
  connectivity: async () => { throw new Error('سرور متصل نیست.') },
  openrouterModels: async () => ({ image: [], chat: [] }),
  testSms: async () => ({ ok: false, message: 'سرور متصل نیست.' }),
  sendSms: async () => { throw new Error('سرور متصل نیست.') },
  smsLog: async () => [],
  assistantPreview: async () => { throw new Error('سرور متصل نیست.') },
  assistantPrompt: async () => { throw new Error('سرور متصل نیست.') },
  preview: async () => { throw new Error('سرور متصل نیست.') },
}

const http: IAdminSettingsService = {
  load: () => apiFetch<AdminSettings>('/api/admin/settings'),
  save: (patch) => apiFetch<AdminSettings>('/api/admin/settings', { method: 'PUT', json: patch }).then((s) => apiFetch<AdminSettings>('/api/admin/settings').then((full) => ({ ...full, ...s, templateVars: full.templateVars, products: full.products, fabrics: full.fabrics }))),
  test: (target) => apiFetch<{ ok: boolean; message: string }>('/api/admin/settings/test', { method: 'POST', json: { target } }),
  connectivity: () => apiFetch<ConnectivityReport>('/api/admin/settings/connectivity', { method: 'POST' }),
  openrouterModels: () => apiFetch('/api/admin/openrouter/models'),
  testSms: (target, mobile) => apiFetch<{ ok: boolean; message: string }>('/api/admin/sms/test', { method: 'POST', json: { target, mobile } }),
  sendSms: (input) => apiFetch('/api/admin/sms/send', { method: 'POST', json: input }),
  smsLog: () => apiFetch<SmsLogEntry[]>('/api/admin/sms/log'),
  assistantPreview: (messages, assistant) => apiFetch('/api/admin/assistant/preview', { method: 'POST', json: { messages, assistant } }),
  assistantPrompt: (assistant) => apiFetch('/api/admin/assistant/prompt', { method: 'POST', json: { assistant } }),
  preview: (input) => apiFetch('/api/admin/prompt/preview', { method: 'POST', json: input }),
}

export const adminSettingsService: IAdminSettingsService = API_ENABLED ? http : offline
