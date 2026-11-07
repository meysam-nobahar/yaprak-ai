/**
 * The only models the admin can choose from. Picked from OpenRouter's live list (Oct 2026) for this product:
 * editing a real room photo with several reference photos (the sofa, the fabric) and keeping the rest of the picture.
 * Adding a model is a code change on purpose: a model must be tried on real photos before the team can select it.
 */

export type Tier = 'quality' | 'balanced' | 'fast'

export interface ImageModelEntry {
  id: string
  /** Short name shown in the admin panel. */
  label: string
  tier: Tier
  /** One Persian sentence: what it is good at and what it costs us. */
  note: string
  /** Reference photos the model accepts (from OpenRouter's /images/models); used until the live list answers. */
  maxReferences: number
}

export interface ChatModelEntry {
  id: string
  label: string
  tier: Tier
  note: string
}

export const IMAGE_MODELS: readonly ImageModelEntry[] = [
  { id: 'google/gemini-3-pro-image', label: 'Nano Banana Pro', tier: 'quality', note: 'بالاترین کیفیت و وفاداری به عکس‌های مرجع؛ کندتر و گران‌تر', maxReferences: 14 },
  { id: 'google/gemini-nano-banana-2.1', label: 'Nano Banana 2.1', tier: 'balanced', note: 'پیش‌فرض: تازه‌ترین نسل Flash؛ وقتی هر بار یک قطعه می‌گذارد هم‌پای Pro است، با یک‌سوم قیمت و دو تا سه برابر سریع‌تر', maxReferences: 14 },
  { id: 'google/gemini-3.1-flash-image', label: 'Nano Banana 2', tier: 'fast', note: 'سریع و ارزان؛ کیفیت کمی پایین‌تر', maxReferences: 14 },
  { id: 'openai/gpt-image-2.5-sunburst', label: 'GPT Image 2.5 (دقیق)', tier: 'quality', note: 'مدل دقیق OpenAI؛ دستورپذیر ولی ممکن است نور و رنگ عکس را کمی تغییر دهد', maxReferences: 16 },
  { id: 'black-forest-labs/flux-3-image', label: 'FLUX.3', tier: 'balanced', note: 'ویرایش چندمرجعی تا ۱۰ عکس؛ ارزان', maxReferences: 10 },
  { id: 'bytedance-seed/seedream-5-0-pro', label: 'Seedream 5.0 Pro', tier: 'balanced', note: 'ویرایش دقیق تجاری؛ ارزان', maxReferences: 14 },
]

/** Used for the assistant chat and for the room analysis (all of them read photos). */
export const CHAT_MODELS: readonly ChatModelEntry[] = [
  { id: 'google/gemini-3.8-flash', label: 'Gemini 3.8 Flash', tier: 'balanced', note: 'سریع و روان؛ پیشنهاد برای گفتگو و تحلیل عکس' },
  { id: 'openai/gpt-6-luna', label: 'GPT-6 Luna', tier: 'fast', note: 'بسیار ارزان؛ مناسب مدل جایگزین' },
  { id: 'anthropic/claude-haiku-5.5', label: 'Claude Haiku 5.5', tier: 'fast', note: 'ارزان و سریع' },
  { id: 'anthropic/claude-sonnet-5.5', label: 'Claude Sonnet 5.5', tier: 'quality', note: 'پاسخ‌های دقیق‌تر؛ گران‌تر' },
  { id: 'google/gemini-4-argon', label: 'Gemini 4 Argon', tier: 'quality', note: 'نسل جدید گوگل؛ قوی‌تر و گران‌تر از Flash' },
]

/** Measured on the same rooms (2026-11): as faithful as Pro when it does one step at a time, a third of the price, two to three times faster. */
export const DEFAULT_IMAGE_MODEL = 'google/gemini-nano-banana-2.1'
/** Tried when the main model is unavailable or returns no picture. */
export const DEFAULT_IMAGE_FALLBACK = 'google/gemini-3.1-flash-image'
export const DEFAULT_CHAT_MODEL = 'google/gemini-3.8-flash'
export const DEFAULT_CHAT_FALLBACK = 'openai/gpt-6-luna'
export const DEFAULT_ANALYSIS_MODEL = 'google/gemini-3.8-flash'

export const IMAGE_MODEL_IDS = IMAGE_MODELS.map((m) => m.id) as [string, ...string[]]
export const CHAT_MODEL_IDS = CHAT_MODELS.map((m) => m.id) as [string, ...string[]]

export const imageModel = (id: string) => IMAGE_MODELS.find((m) => m.id === id)
export const isImageModel = (id: unknown): id is string => typeof id === 'string' && IMAGE_MODELS.some((m) => m.id === id)
export const isChatModel = (id: unknown): id is string => typeof id === 'string' && CHAT_MODELS.some((m) => m.id === id)

export const QUALITIES = ['auto', 'low', 'medium', 'high'] as const
export const RESOLUTIONS = ['auto', '1K', '2K', '4K'] as const
export type Quality = (typeof QUALITIES)[number]
export type Resolution = (typeof RESOLUTIONS)[number]
