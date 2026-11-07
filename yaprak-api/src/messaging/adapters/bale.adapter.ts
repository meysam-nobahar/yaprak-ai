import { ChannelError } from '../types'
import type { BotProfile, ChannelAdapter, FileInput, InlineButton, SendOptions } from '../types'

const BASE = 'https://tapi.bale.ai'

export interface DryRunMessage {
  chatId: string
  kind: 'text' | 'photo' | 'document'
  text?: string
  filename?: string
}

interface Reply<T> {
  ok: boolean
  result?: T
  error_code?: number
  description?: string
  parameters?: { retry_after?: number }
}

const markup = (buttons?: InlineButton[][]) =>
  buttons?.length
    ? {
        inline_keyboard: buttons.map((row) =>
          row.map((b) => (b.url ? { text: b.text, url: b.url } : { text: b.text, callback_data: (b.callbackData ?? b.text).slice(0, 64) }))
        ),
      }
    : undefined

/**
 * Bale's bot API (https://docs.bale.ai): `https://tapi.bale.ai/bot<token>/METHOD`, JSON in and out, files by multipart.
 * With `dryRun` nothing leaves the server: calls are recorded in `outbox` so development never messages real people.
 */
export class BaleAdapter implements ChannelAdapter {
  readonly id = 'bale' as const
  readonly outbox: DryRunMessage[] = []
  private fakeWebhook = ''

  constructor(
    private readonly token: string,
    readonly dryRun: boolean,
    private readonly fetchImpl: typeof fetch = fetch,
    /** Test hook: scales the waits between retries. */
    private readonly retryScale = 1
  ) {}

  /**
   * One call to Bale, tried again briefly (twice) when the connection drops or Bale asks to slow down. Only Bale's own
   * JSON answer can mean "bad token" or "this person blocked the bot"; a web page or an empty answer from somewhere on
   * the route is a network problem, so a customer is never marked as blocked because of a hiccup.
   */
  private async call<T>(method: string, body?: Record<string, unknown> | FormData, timeoutMs = 20_000): Promise<T> {
    for (let i = 1; ; i++) {
      try {
        return await this.once<T>(method, body, timeoutMs)
      } catch (e) {
        if (!(e instanceof ChannelError) || i >= 3 || (e.code !== 'NETWORK' && e.code !== 'RATE_LIMITED')) throw e
        const wait = e.retryAfterSeconds ? Math.min(e.retryAfterSeconds, 30) * 1000 : i * 1500
        await new Promise((r) => setTimeout(r, wait * this.retryScale))
      }
    }
  }

  private async once<T>(method: string, body: Record<string, unknown> | FormData | undefined, timeoutMs: number): Promise<T> {
    const isForm = body instanceof FormData
    let res: Response
    try {
      res = await this.fetchImpl(`${BASE}/bot${this.token}/${method}`, {
        method: 'POST',
        headers: body && !isForm ? { 'content-type': 'application/json' } : undefined,
        body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch {
      throw new ChannelError('NETWORK', 'اتصال به بله برقرار نشد.')
    }
    const raw = await res.text().catch(() => '')
    let json: Reply<T>
    try {
      json = JSON.parse(raw) as Reply<T>
    } catch {
      throw new ChannelError('NETWORK', `بله پاسخ نامعتبر داد (HTTP ${res.status}).`)
    }
    if (json.ok && json.result !== undefined) return json.result
    const code = json.error_code ?? res.status
    const text = json.description ?? 'خطای ناشناخته از بله'
    if (code === 401 || code === 404) throw new ChannelError('INVALID_TOKEN', 'توکن ربات پذیرفته نشد.')
    if (code === 403) throw new ChannelError('BLOCKED', 'کاربر ربات را مسدود کرده یا گفتگو را بسته است.')
    if (code === 429) throw new ChannelError('RATE_LIMITED', 'بله موقتاً ارسال را محدود کرده است.', json.parameters?.retry_after)
    if (code >= 500) throw new ChannelError('NETWORK', 'سرویس بله موقتاً پاسخ نمی‌دهد.')
    throw new ChannelError('BAD_REQUEST', text.slice(0, 200))
  }

  async getMe(): Promise<BotProfile> {
    if (this.dryRun) return { id: 0, username: 'dry_run_bot', name: 'Dry run' }
    const me = await this.call<{ id: number; username?: string; first_name?: string }>('getMe')
    return { id: me.id, username: me.username ?? '', name: me.first_name ?? '' }
  }

  async setWebhook(url: string): Promise<void> {
    if (this.dryRun) {
      this.fakeWebhook = url
      return
    }
    await this.call<boolean>('setWebhook', { url })
  }

  async deleteWebhook(): Promise<void> {
    if (this.dryRun) {
      this.fakeWebhook = ''
      return
    }
    await this.call<boolean>('deleteWebhook')
  }

  async getWebhookUrl(): Promise<string> {
    if (this.dryRun) return this.fakeWebhook
    return (await this.call<{ url?: string }>('getWebhookInfo')).url ?? ''
  }

  async sendText(chatId: string, text: string, options?: SendOptions): Promise<{ messageId: string }> {
    if (this.dryRun) {
      this.outbox.push({ chatId, kind: 'text', text })
      return { messageId: `dry-${this.outbox.length}` }
    }
    const sent = await this.call<{ message_id: number }>('sendMessage', { chat_id: chatId, text: text.slice(0, 4096), reply_markup: markup(options?.buttons) })
    return { messageId: String(sent.message_id) }
  }

  private async sendFile(method: 'sendPhoto' | 'sendDocument', field: 'photo' | 'document', chatId: string, file: FileInput, caption?: string, options?: SendOptions) {
    if (this.dryRun) {
      this.outbox.push({ chatId, kind: field === 'photo' ? 'photo' : 'document', text: caption, filename: file.filename })
      return { messageId: `dry-${this.outbox.length}` }
    }
    const form = new FormData()
    form.append('chat_id', chatId)
    form.append(field, new Blob([new Uint8Array(file.data)], { type: file.mime }), file.filename)
    if (caption) form.append('caption', caption.slice(0, 1024))
    const rm = markup(options?.buttons)
    if (rm) form.append('reply_markup', JSON.stringify(rm))
    // a picture is a few megabytes: it gets a minute, not the 20 seconds of a text message
    const sent = await this.call<{ message_id: number }>(method, form, 60_000)
    return { messageId: String(sent.message_id) }
  }

  sendPhoto(chatId: string, file: FileInput, caption?: string, options?: SendOptions) {
    return this.sendFile('sendPhoto', 'photo', chatId, file, caption, options)
  }

  sendDocument(chatId: string, file: FileInput, caption?: string, options?: SendOptions) {
    return this.sendFile('sendDocument', 'document', chatId, file, caption, options)
  }

  async answerCallback(callbackId: string, text?: string): Promise<void> {
    if (this.dryRun) return
    await this.call<boolean>('answerCallbackQuery', { callback_query_id: callbackId, text: text?.slice(0, 200) })
  }
}
