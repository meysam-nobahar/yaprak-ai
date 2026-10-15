/**
 * Zarinpal payment gateway (API v4). Amounts are in rial. Only the three calls we need: ask for a payment,
 * send the customer to the bank page, then verify the payment when they come back.
 * NOTE: written from Zarinpal's published documentation and tested against a fake server only; the first
 * real payment in sandbox mode is the live check.
 */

export class PayError extends Error {
  constructor(
    message: string,
    public readonly code?: number
  ) {
    super(message)
  }
}

type Fetch = typeof fetch

export interface PaymentRequest {
  amount: number
  description: string
  callbackUrl: string
  mobile?: string
}

export interface PaymentVerified {
  refId: string
  cardPan?: string
  /** Zarinpal answers 101 when this payment was already verified before. */
  already: boolean
}

const MESSAGES: Record<number, string> = {
  [-9]: 'اطلاعات پرداخت معتبر نیست (مبلغ یا آدرس بازگشت).',
  [-10]: 'آدرس سرور در درگاه مجاز نشده است.',
  [-11]: 'کد پذیرنده (مرچنت) درست نیست یا درگاه فعال نیست.',
  [-12]: 'درخواست‌ها زیاد است؛ کمی بعد دوباره امتحان کنید.',
  [-15]: 'درگاه تعلیق شده است.',
  [-50]: 'مبلغ پرداخت‌شده با مبلغ درخواستی یکی نیست.',
  [-51]: 'پرداخت ناموفق بود.',
  [-53]: 'این پرداخت مربوط به این پذیرنده نیست.',
  [-54]: 'درخواست پرداخت منقضی شده است.',
}

export class ZarinpalGateway {
  private readonly base: string
  private readonly pay: string

  constructor(
    private readonly merchantId: string,
    sandbox: boolean,
    private readonly doFetch: Fetch = fetch
  ) {
    const host = sandbox ? 'sandbox.zarinpal.com' : 'payment.zarinpal.com'
    this.base = `https://${host}/pg/v4/payment`
    this.pay = `https://${host}/pg/StartPay`
  }

  private async call(path: string, body: object): Promise<{ data?: Record<string, unknown>; errors?: { code?: number; message?: string } | unknown[] }> {
    let res: Response
    try {
      res = await this.doFetch(`${this.base}/${path}.json`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ merchant_id: this.merchantId, ...body }), signal: AbortSignal.timeout(15_000) })
    } catch {
      throw new PayError('اتصال به درگاه پرداخت برقرار نشد. کمی بعد دوباره امتحان کنید.')
    }
    try {
      return (await res.json()) as { data?: Record<string, unknown>; errors?: { code?: number; message?: string } | unknown[] }
    } catch {
      throw new PayError('پاسخ درگاه پرداخت قابل خواندن نبود.')
    }
  }

  private fail(errors: unknown): never {
    const code = errors && !Array.isArray(errors) ? (errors as { code?: number }).code : undefined
    throw new PayError(code !== undefined ? (MESSAGES[code] ?? `درگاه پرداخت خطا داد (کد ${code}).`) : 'درگاه پرداخت درخواست را نپذیرفت.', code)
  }

  /** Returns the id of the payment and the bank page address to send the customer to. */
  async request(r: PaymentRequest): Promise<{ authority: string; url: string }> {
    const out = await this.call('request', { amount: r.amount, currency: 'IRR', description: r.description, callback_url: r.callbackUrl, ...(r.mobile ? { metadata: { mobile: r.mobile } } : {}) })
    const authority = out.data?.authority
    if (out.data?.code !== 100 || typeof authority !== 'string') this.fail(out.errors)
    return { authority: authority as string, url: `${this.pay}/${authority as string}` }
  }

  /** Confirms with the bank that the money really moved. Must run before the order is treated as paid. */
  async verify(amount: number, authority: string): Promise<PaymentVerified> {
    const out = await this.call('verify', { amount, authority })
    const code = out.data?.code
    if (code !== 100 && code !== 101) this.fail(out.errors)
    return { refId: String(out.data?.ref_id ?? ''), cardPan: typeof out.data?.card_pan === 'string' ? out.data.card_pan : undefined, already: code === 101 }
  }
}
