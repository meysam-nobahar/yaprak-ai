/**
 * The Telegram Bot API, which Bale copies: `<base>/bot<token>/METHOD`, JSON in and out, files by multipart, file
 * downloads at `<base>/file/bot<token>/<path>`. Telegram is reached through a relay outside Iran (the server cannot
 * reach api.telegram.org), Bale directly.
 */

export type BotChannel = 'telegram' | 'bale'

export const DEFAULT_BASE: Record<BotChannel, string> = { telegram: 'https://api.telegram.org', bale: 'https://tapi.bale.ai' }

export class BotApiError extends Error {
  constructor(
    readonly code: 'INVALID_TOKEN' | 'BLOCKED' | 'RATE_LIMITED' | 'BAD_REQUEST' | 'NETWORK' | 'CONFLICT',
    message: string,
    readonly retryAfterSeconds?: number
  ) {
    super(message)
  }
}

export interface Button { text: string; data: string }

export interface BotMessage {
  message_id: number
  chat: { id: number | string; type?: string }
  from?: { id: number | string; username?: string; first_name?: string; last_name?: string }
  text?: string
  caption?: string
  photo?: { file_id: string; width?: number; height?: number; file_size?: number }[]
  document?: { file_id: string; mime_type?: string; file_name?: string; file_size?: number }
  voice?: { file_id: string }
}

export interface BotUpdate {
  update_id: number
  message?: BotMessage
  callback_query?: { id: string; data?: string; from: { id: number | string }; message?: { message_id: number; chat: { id: number | string } } }
}

interface Reply<T> { ok: boolean; result?: T; error_code?: number; description?: string; parameters?: { retry_after?: number } }

const keyboard = (buttons?: Button[][]) => (buttons?.length ? { inline_keyboard: buttons.map((row) => row.map((b) => ({ text: b.text, callback_data: b.data.slice(0, 64) }))) } : undefined)

export interface BotApiOptions {
  token: string
  /** Telegram: the relay's address; Bale: its own API. */
  baseUrl: string
  /** Sent to the relay so nobody else can use it. */
  relayKey?: string
  fetchImpl?: typeof fetch
  /** Test hook: scales the waits between retries. */
  retryScale?: number
}

export class BotApi {
  private readonly base: string
  private readonly doFetch: typeof fetch

  constructor(private readonly opts: BotApiOptions) {
    this.base = opts.baseUrl.replace(/\/+$/, '')
    this.doFetch = opts.fetchImpl ?? fetch
  }

  private headers(json: boolean): Record<string, string> {
    return { ...(json ? { 'content-type': 'application/json' } : {}), ...(this.opts.relayKey ? { 'x-relay-key': this.opts.relayKey } : {}) }
  }

  /**
   * One Bot API call. A dropped connection or a busy server is tried again (twice, briefly), except for long polling,
   * whose loop has its own waits. Only an answer in the Bot API's own JSON is read as "bad token" or "blocked": a web
   * page from a filter, a proxy or a broken relay is a route problem, never a reason to stop the bot.
   */
  async call<T>(method: string, body?: Record<string, unknown> | FormData, timeoutMs = 20_000): Promise<T> {
    const tries = method === 'getUpdates' ? 1 : 3
    for (let i = 1; ; i++) {
      try {
        return await this.once<T>(method, body, timeoutMs)
      } catch (e) {
        if (!(e instanceof BotApiError) || i >= tries || (e.code !== 'NETWORK' && e.code !== 'RATE_LIMITED')) throw e
        const wait = e.retryAfterSeconds ? Math.min(e.retryAfterSeconds, 30) * 1000 : i * 1500
        await new Promise((r) => setTimeout(r, wait * (this.opts.retryScale ?? 1)))
      }
    }
  }

  private async once<T>(method: string, body: Record<string, unknown> | FormData | undefined, timeoutMs: number): Promise<T> {
    const form = body instanceof FormData
    let res: Response
    try {
      res = await this.doFetch(`${this.base}/bot${this.opts.token}/${method}`, {
        method: 'POST',
        headers: this.headers(Boolean(body) && !form),
        body: body ? (form ? body : JSON.stringify(body)) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch {
      throw new BotApiError('NETWORK', 'اتصال به سرور پیام‌رسان برقرار نشد.')
    }
    const raw = await res.text().catch(() => '')
    let json: Reply<T>
    try {
      json = JSON.parse(raw) as Reply<T>
    } catch {
      // not the Bot API talking (a filter's page, a proxy error, a relay that is not deployed)
      throw new BotApiError('NETWORK', `مسیر به سرور پیام‌رسان پاسخ نامعتبر داد (HTTP ${res.status}).`)
    }
    if (json.ok && json.result !== undefined) return json.result
    // the relay refuses a wrong key in its own JSON; that is a setting to fix, not a bad bot token
    if (res.status === 403 && /relay key/i.test(JSON.stringify(json))) throw new BotApiError('BAD_REQUEST', 'رله کلید را نپذیرفت؛ کلید رله در پنل با RELAY_KEY در کلادفلر یکی نیست.')
    const code = json.error_code ?? res.status
    if (code === 401 || code === 404) throw new BotApiError('INVALID_TOKEN', 'توکن ربات پذیرفته نشد.')
    if (code === 403) throw new BotApiError('BLOCKED', 'گفتگو با ربات بسته شده است.')
    if (code === 409) throw new BotApiError('CONFLICT', 'این ربات وب‌هوک یا برنامهٔ دیگری دارد که پیام‌هایش را می‌گیرد.')
    if (code === 429) throw new BotApiError('RATE_LIMITED', 'پیام‌رسان موقتاً ارسال را محدود کرده است.', json.parameters?.retry_after)
    if (code >= 500 || code === 0) throw new BotApiError('NETWORK', 'سرور پیام‌رسان موقتاً پاسخ نمی‌دهد.')
    throw new BotApiError('BAD_REQUEST', (json.description ?? 'درخواست نامعتبر').slice(0, 200))
  }

  getMe() {
    return this.call<{ id: number; username?: string; first_name?: string }>('getMe')
  }

  deleteWebhook() {
    return this.call<boolean>('deleteWebhook', { drop_pending_updates: false })
  }

  /** Long polling: waits up to `timeout` seconds for something new. */
  getUpdates(offset: number, timeout = 25) {
    return this.call<BotUpdate[]>('getUpdates', { offset, timeout, allowed_updates: ['message', 'callback_query'] }, (timeout + 10) * 1000)
  }

  sendMessage(chatId: string, text: string, buttons?: Button[][]) {
    return this.call<{ message_id: number }>('sendMessage', { chat_id: chatId, text: text.slice(0, 4000), reply_markup: keyboard(buttons), disable_web_page_preview: true })
  }

  /** A message with the big menu that stays under the chat box. Its buttons send their label as plain text. */
  sendMenu(chatId: string, text: string, rows: string[][]) {
    return this.call<{ message_id: number }>('sendMessage', { chat_id: chatId, text: text.slice(0, 4000), reply_markup: { keyboard: rows.map((row) => row.map((label) => ({ text: label }))), resize_keyboard: true, is_persistent: true }, disable_web_page_preview: true })
  }

  /** The list behind the "/" button of the chat. */
  setCommands(commands: { command: string; description: string }[]) {
    return this.call<boolean>('setMyCommands', { commands })
  }

  editMessageText(chatId: string, messageId: number, text: string, buttons?: Button[][]) {
    return this.call<unknown>('editMessageText', { chat_id: chatId, message_id: messageId, text: text.slice(0, 4000), reply_markup: keyboard(buttons) })
  }

  sendChatAction(chatId: string, action: 'typing' | 'upload_photo') {
    return this.call<boolean>('sendChatAction', { chat_id: chatId, action }, 8000).catch(() => false)
  }

  sendPhoto(chatId: string, data: Buffer, caption?: string, buttons?: Button[][]) {
    const form = new FormData()
    form.append('chat_id', chatId)
    form.append('photo', new Blob([new Uint8Array(data)], { type: 'image/jpeg' }), 'image.jpg')
    if (caption) form.append('caption', caption.slice(0, 1000))
    const kb = keyboard(buttons)
    if (kb) form.append('reply_markup', JSON.stringify(kb))
    return this.call<{ message_id: number }>('sendPhoto', form, 60_000)
  }

  answerCallback(id: string, text?: string) {
    return this.call<boolean>('answerCallbackQuery', { callback_query_id: id, text: text?.slice(0, 180) }).catch(() => false)
  }

  /** Downloads a file the user sent (a photo), at most `maxBytes`. */
  async download(fileId: string, maxBytes = 10 * 1024 * 1024): Promise<Buffer> {
    const file = await this.call<{ file_path?: string; file_size?: number }>('getFile', { file_id: fileId })
    if (!file.file_path) throw new BotApiError('BAD_REQUEST', 'فایل در دسترس نیست.')
    if (file.file_size && file.file_size > maxBytes) throw new BotApiError('BAD_REQUEST', 'فایل بزرگ‌تر از ۱۰ مگابایت است.')
    let res: Response
    try {
      res = await this.doFetch(`${this.base}/file/bot${this.opts.token}/${file.file_path}`, { headers: this.headers(false), signal: AbortSignal.timeout(60_000) })
    } catch {
      throw new BotApiError('NETWORK', 'دریافت فایل ناموفق بود.')
    }
    if (!res.ok) throw new BotApiError('NETWORK', 'دریافت فایل ناموفق بود.')
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > maxBytes) throw new BotApiError('BAD_REQUEST', 'فایل بزرگ‌تر از ۱۰ مگابایت است.')
    return buf
  }
}
