/** Messenger channels the bot can live on. Only Bale is built; the others join through the same adapter interface. */
export type ChannelId = 'bale'

export type ChannelErrorCode = 'INVALID_TOKEN' | 'BLOCKED' | 'RATE_LIMITED' | 'BAD_REQUEST' | 'NETWORK' | 'NOT_CONFIGURED'

/** What every adapter throws: a stable code, whether retrying can help, and the provider's wait time if it gave one. */
export class ChannelError extends Error {
  constructor(
    readonly code: ChannelErrorCode,
    message: string,
    readonly retryAfterSeconds?: number
  ) {
    super(message)
  }
  /** A permanent error never gets better by waiting (bad token, user blocked the bot, malformed request). */
  get permanent(): boolean {
    return this.code === 'INVALID_TOKEN' || this.code === 'BLOCKED' || this.code === 'BAD_REQUEST' || this.code === 'NOT_CONFIGURED'
  }
}

export interface InlineButton {
  text: string
  callbackData?: string
  url?: string
}

export interface SendOptions {
  /** Rows of inline buttons under the message. */
  buttons?: InlineButton[][]
}

export interface FileInput {
  data: Buffer
  filename: string
  mime: string
}

export interface BotProfile {
  id: number
  username: string
  name: string
}

/** The small surface the bot core needs from a messenger. */
export interface ChannelAdapter {
  readonly id: ChannelId
  /** True when nothing is really sent (development); the outbox shows what would have been. */
  readonly dryRun: boolean
  getMe(): Promise<BotProfile>
  setWebhook(url: string): Promise<void>
  deleteWebhook(): Promise<void>
  getWebhookUrl(): Promise<string>
  sendText(chatId: string, text: string, options?: SendOptions): Promise<{ messageId: string }>
  sendPhoto(chatId: string, file: FileInput, caption?: string, options?: SendOptions): Promise<{ messageId: string }>
  sendDocument(chatId: string, file: FileInput, caption?: string, options?: SendOptions): Promise<{ messageId: string }>
  answerCallback(callbackId: string, text?: string): Promise<void>
}

/** What the admin sets up for a channel. The token is stored encrypted and never leaves the server. */
export interface ChannelConfig {
  id: ChannelId
  enabled: boolean
  tokenEnc?: string
  /** Last four characters of the token, so the admin can recognise which one is saved. */
  tokenHint?: string
  botUsername?: string
  /** Part of the webhook address: the only proof a request comes from the messenger (Bale sends no secret header). */
  webhookSecret: string
  webhookUrl?: string
  welcomeText: string
  consentText: string
  /** Whether the newsletter switch is on when someone links the bot. Their wording and time are stored either way. */
  newsletterDefault: boolean
  /** Send each finished preview to linked customers automatically. */
  autoSendResults: boolean
  modules: { results: boolean; newsletter: boolean }
  lastError?: string
  updatedAt: string
}

export interface ChannelIdentity {
  id: string
  channel: ChannelId
  chatId: string
  username?: string
  displayName?: string
  customerId?: string
  clientId?: string
  /** active: can be messaged. stopped: asked to stop marketing. blocked: the messenger refuses messages to them. */
  status: 'active' | 'stopped' | 'blocked'
  newsletter: boolean
  consentAt?: string
  consentWording?: string
  /** Where the customer said yes: the website's switch or the bot's menu. */
  consentSource?: 'site' | 'bot'
  consentRevokedAt?: string
  linkedAt: string
  lastSeenAt: string
  lastSentAt?: string
}

/** A one-time link between a browser (or signed-in customer) and a messenger chat. Only a hash of the token is stored. */
export interface LinkToken {
  id: string
  channel: ChannelId
  clientId: string
  customerId?: string
  createdAt: string
  expiresAt: string
  usedAt?: string
  identityId?: string
}

/** The bits of a Bale update we read. Everything else is ignored. */
export interface BotUpdate {
  update_id?: number
  message?: { message_id?: number; text?: string; chat?: { id?: number | string; type?: string }; from?: { id?: number | string; username?: string; first_name?: string; last_name?: string } }
  callback_query?: { id?: string; data?: string; from?: { id?: number | string; username?: string; first_name?: string }; message?: { chat?: { id?: number | string } } }
}
