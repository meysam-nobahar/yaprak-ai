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
  /** "08:30" Tehran time: a short morning report is sent every day at this time. Absent = off. */
  briefTime?: string
  /** The Tehran day the last report went out ("2026-10-28"), so it is sent once a day. */
  lastBriefDay?: string
  /** Push notices about new bookings, sign-ups, accepted quotes and customers waiting for a person. */
  alerts?: boolean
  /** Everything up to this moment has been checked for notices. */
  alertCursor?: string
  /** Inbox items already announced (customers waiting for a person), so each is sent once. */
  alertSeen?: string[]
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
  /** The menu asked for a customer's name; the next message is searched without calling the AI. */
  awaiting?: 'customer'
  updatedAt: string
}

/** What the assistant's AI answers cost on one Tehran day (the id is the day, "2026-11-06"). */
export interface AdminBotUsage {
  id: string
  costUsd: number
  /** Answers made that day; `unpriced` of them came back without a cost, so the total is a lower bound. */
  turns: number
  unpriced: number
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
  /** The room photo when this was proposed, so a later photo cannot change what was confirmed. */
  photoId?: string
  createdAt: string
  expiresAt: string
  doneAt?: string
}

/** Something the manager asked the assistant to keep in mind for good (preferences, suppliers, policies). */
export interface AdminBotMemory {
  id: string
  adminId: string
  text: string
  createdAt: string
}

/** A reminder the assistant sends to the chat at the given time; repeating ones move forward after each send. */
export interface AdminBotReminder {
  id: string
  adminId: string
  channel: BotChannel
  chatId: string
  text: string
  dueAt: string
  repeat: 'none' | 'daily' | 'weekly' | 'monthly'
  customerId?: string
  createdAt: string
  /** Last time it was sent. */
  sentAt?: string
  /** A one-off reminder that went out (or was ticked off); kept a while for the list. */
  done?: boolean
}
