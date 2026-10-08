import { SmsError } from './types'
import type { BulkResult, SmsProvider } from './types'

interface ApiBody<T> {
  status?: number
  message?: string
  data?: T
}

export interface SmsIrOptions {
  apiKey: string
  templateId?: number
  /** Name of the code placeholder inside the template created in the sms.ir panel. */
  paramName?: string
  lineNumber?: number
  baseUrl?: string
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

/** Client for the sms.ir REST API (https://api.sms.ir, header X-API-KEY). */
export class SmsIrProvider implements SmsProvider {
  readonly name = 'smsir' as const
  private readonly base: string
  private readonly doFetch: typeof fetch

  constructor(private readonly opts: SmsIrOptions) {
    this.base = (opts.baseUrl ?? 'https://api.sms.ir').replace(/\/+$/, '')
    this.doFetch = opts.fetchImpl ?? fetch
  }

  private async call<T>(path: string, init: { method: 'GET' | 'POST'; body?: unknown }): Promise<T> {
    let res: Response
    try {
      res = await this.doFetch(`${this.base}${path}`, {
        method: init.method,
        headers: { 'x-api-key': this.opts.apiKey, accept: 'application/json', 'content-type': 'application/json' },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(this.opts.timeoutMs ?? 10_000),
      })
    } catch (e) {
      if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) throw new SmsError('TIMEOUT', 'sms.ir did not answer in time')
      throw new SmsError('UNAVAILABLE', e instanceof Error ? e.message : 'network error')
    }
    const body = (await res.json().catch(() => ({}))) as ApiBody<T>
    const message = body.message ?? `HTTP ${res.status}`
    if (!res.ok) throw this.fail(res.status, message)
    // 200 with a non-success status inside the body is still a failure
    if (typeof body.status === 'number' && body.status !== 1) throw this.fail(res.status, message)
    return body.data as T
  }

  private fail(status: number, message: string): SmsError {
    if (status === 401 || status === 403) return new SmsError('AUTH', message)
    if (status === 429) return new SmsError('RATE_LIMIT', message)
    if (status >= 500) return new SmsError('UNAVAILABLE', message)
    if (/اعتبار|credit/i.test(message)) return new SmsError('CREDIT', message)
    if (/شماره|mobile|number/i.test(message)) return new SmsError('INVALID_NUMBER', message)
    return new SmsError('UNKNOWN', message)
  }

  async sendOtp(mobile: string, code: string): Promise<{ messageId?: number }> {
    if (!this.opts.templateId) throw new SmsError('NOT_CONFIGURED', 'verification template id is not set')
    const data = await this.call<{ messageId?: number }>('/v1/send/verify', {
      method: 'POST',
      body: { mobile, templateId: this.opts.templateId, parameters: [{ name: this.opts.paramName ?? 'Code', value: code }] },
    })
    return { messageId: data?.messageId }
  }

  async sendBulk(mobiles: string[], text: string, sendAt?: number): Promise<BulkResult> {
    if (!this.opts.lineNumber) throw new SmsError('NOT_CONFIGURED', 'sender line number is not set')
    const data = await this.call<{ messageIds?: number[]; packId?: number | string; cost?: number }>('/v1/send/bulk', {
      method: 'POST',
      body: { lineNumber: this.opts.lineNumber, messageText: text, mobiles, ...(sendAt ? { sendDateTime: sendAt } : {}) },
    })
    return { messageIds: data?.messageIds ?? [], packId: data?.packId, cost: data?.cost ?? 0 }
  }

  async credit(): Promise<number> {
    const data = await this.call<number>('/v1/credit', { method: 'GET' })
    return Number(data) || 0
  }
}
