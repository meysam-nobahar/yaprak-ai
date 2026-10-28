import { API_ENABLED, apiFetch } from '@/lib/api'

export type BotChannel = 'telegram' | 'bale'

export interface AssistantBotView {
  id: BotChannel
  enabled: boolean
  hasToken: boolean
  tokenHint: string | null
  botUsername: string | null
  relayUrl: string
  hasRelayKey: boolean
  model: string
  running: boolean
  lastError: string | null
  lastSeenAt: string | null
  links: { id: string; adminName: string; username: string | null; displayName: string | null; linkedAt: string; lastSeenAt: string }[]
}

export interface AssistantNotebook {
  memories: { id: string; text: string; createdAt: string }[]
  reminders: { id: string; text: string; dueAt: string; repeat: 'none' | 'daily' | 'weekly' | 'monthly' }[]
  links: { id: string; channel: BotChannel; briefTime: string | null; alerts: boolean }[]
}

export interface AssistantBotState {
  notebook: AssistantNotebook
  bots: AssistantBotView[]
  models: { id: string; label: string; note: string }[]
  defaultModel: string
  relayScript: string
}

export interface AssistantBotPatch {
  enabled?: boolean
  token?: string
  relayUrl?: string
  relayKey?: string
  model?: string
}

/** Settings of the manager's private assistant on Telegram and Bale (owner only). */
export const assistantBotService = {
  load: () => (API_ENABLED ? apiFetch<AssistantBotState>('/api/admin/assistant-bot') : Promise.resolve(null)),
  save: (id: BotChannel, patch: AssistantBotPatch) => apiFetch<AssistantBotView>(`/api/admin/assistant-bot/${id}`, { method: 'PUT', json: patch }),
  code: () => apiFetch<{ code: string; expiresAt: string; telegram: string | null; bale: string | null }>('/api/admin/assistant-bot/code', { method: 'POST' }),
  unlink: (linkId: string) => apiFetch(`/api/admin/assistant-bot/links/${linkId}`, { method: 'DELETE' }),
  forget: (id: string) => apiFetch(`/api/admin/assistant-bot/memories/${id}`, { method: 'DELETE' }),
  cancelReminder: (id: string) => apiFetch(`/api/admin/assistant-bot/reminders/${id}`, { method: 'DELETE' }),
  schedule: (patch: { briefTime?: string | null; alerts?: boolean }) => apiFetch<AssistantNotebook>('/api/admin/assistant-bot/schedule', { method: 'PUT', json: patch }),
}
