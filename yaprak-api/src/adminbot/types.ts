import type { BotChannel } from './botapi'

/** One manager bot per messenger. The token (and the relay key) are stored encrypted and never leave the server. */
export interface AdminBotConfig {
  id: BotChannel
  enabled: boolean
  tokenEnc?: string
  tokenHint?: string
  botUsername?: string
  /** Telegram only: the relay outside Iran that forwards to api.telegram.org. Empty = the messenger's own address. */
  relayUrl?: string
  relayKeyEnc?: string
  /** The chat model; empty = the default for the manager assistant. */
  model?: string
  /** Where long polling stopped (the next update to read). */
  offset: number
  lastError?: string
  lastSeenAt?: string
  updatedAt: string
}

/** A chat that belongs to a team member: only these chats are answered. */
export interface AdminBotLink {
  id: string
  channel: BotChannel
  chatId: string
  adminId: string
  username?: string
  displayName?: string
  linkedAt: string
  lastSeenAt: string
}

/** A one-time code a manager makes in the panel and sends to the bot as "/start CODE". Only its hash is kept. */
export interface AdminBotCode {
  id: string
  adminId: string
  hash: string
  expiresAt: string
  usedAt?: string
}

/** The running conversation of one chat (kept short; older turns fall off). */
export interface AdminBotThread {
  id: string
  turns: { role: 'user' | 'assistant'; text: string; at: string }[]
  /** The last photo the manager sent, ready to be used as a room photo (an upload id). */
  photoId?: string
  updatedAt: string
}

/** A change the assistant proposed, waiting for the manager's "do it" button. */
export interface AdminBotPending {
  id: string
  chatId: string
  channel: BotChannel
  adminId: string
  tool: string
  args: Record<string, unknown>
  summary: string
  createdAt: string
  expiresAt: string
  doneAt?: string
}
