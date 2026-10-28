import { CHAT_MODELS } from '../openrouter/catalog'

export interface BotModel {
  id: string
  label: string
  note: string
  /** Reads photos the manager sends (otherwise it only knows a photo arrived). */
  vision: boolean
}

/**
 * Chat models the manager's assistant can use: the site's chat models plus cheap, capable ones that call tools well.
 * All of them support tool calling on OpenRouter (checked against openrouter.ai/api/v1/models, 2026-10-28).
 */
export const BOT_MODELS: readonly BotModel[] = [
  ...CHAT_MODELS.map((m) => ({ id: m.id, label: m.label, note: m.note, vision: true })),
  { id: 'deepseek/deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', note: 'بسیار ارزان و باهوش؛ عکس را هم می‌فهمد', vision: true },
  { id: 'deepseek/deepseek-v4-pro-0813', label: 'DeepSeek V4 Pro', note: 'استدلال قوی‌تر با هزینهٔ کم؛ فقط متن', vision: false },
  { id: 'z-ai/glm-5.3-flash', label: 'GLM 5.3 Flash', note: 'ارزان و سریع؛ عکس را هم می‌فهمد', vision: true },
  { id: 'z-ai/glm-5.3', label: 'GLM 5.3', note: 'نسخهٔ کامل GLM؛ ارزان؛ فقط متن', vision: false },
  { id: 'qwen/qwen3.8-flash', label: 'Qwen 3.8 Flash', note: 'ارزان؛ فارسی خوب؛ عکس را هم می‌فهمد', vision: true },
]

export const botModel = (id: string) => BOT_MODELS.find((m) => m.id === id)
