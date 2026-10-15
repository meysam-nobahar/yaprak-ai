import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import type { OtpRecord } from '../contracts'
import type { Db } from '../db/store'
import { AppError, tooMany } from '../lib/errors'
import { maskMobile } from './mobile'
import { SmsError } from './types'
import type { SmsProvider } from './types'

export interface OtpPolicy {
  otpLength: number
  otpTtlSeconds: number
  resendSeconds: number
  maxAttempts: number
  maxSendsPerDay: number
}

export interface OtpDeps {
  db: Db
  sms: SmsProvider
  policy: () => OtpPolicy
  secret: string
  now?: () => number
}

const today = (ms: number) => new Date(ms).toISOString().slice(0, 10)

const invalid = () => new AppError(400, 'OTP_INVALID', 'کد واردشده درست نیست یا منقضی شده است.')

/** Issues and checks SMS verification codes. Only a keyed hash of each code is stored. */
export class OtpService {
  private readonly now: () => number

  constructor(private readonly deps: OtpDeps) {
    this.now = deps.now ?? Date.now
  }

  private hash(mobile: string, code: string): string {
    return createHmac('sha256', this.deps.secret).update(`${mobile}:${code}`).digest('hex')
  }

  private log(ok: boolean, mobile: string, error?: string) {
    const at = new Date(this.now()).toISOString()
    this.deps.db.smsLog.upsert({ id: `sms_${this.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, at, kind: 'otp', to: [maskMobile(mobile)], text: 'کد تأیید', ok, error, provider: this.deps.sms.name })
    // keep the log bounded
    const all = this.deps.db.smsLog.list()
    if (all.length > 1000) for (const e of all.sort((a, b) => a.at.localeCompare(b.at)).slice(0, all.length - 1000)) this.deps.db.smsLog.remove(e.id)
  }

  /** Sends a new code. Returns what the app needs to show the next step. */
  async request(mobile: string, profile?: OtpRecord['profile']): Promise<{ ttlSeconds: number; resendSeconds: number; length: number; code: string }> {
    const policy = this.deps.policy()
    const now = this.now()
    const rec = this.deps.db.otps.get(mobile)

    if (rec && now - rec.sentAt < policy.resendSeconds * 1000) {
      const wait = Math.ceil((policy.resendSeconds * 1000 - (now - rec.sentAt)) / 1000)
      throw new AppError(429, 'OTP_COOLDOWN', `کد قبلی ارسال شده است. ${wait} ثانیهٔ دیگر می‌توانید دوباره درخواست دهید.`)
    }
    const sendsToday = rec && rec.day === today(now) ? rec.sendsToday : 0
    if (sendsToday >= policy.maxSendsPerDay) throw tooMany('تعداد درخواست کد برای این شماره امروز به سقف رسیده است. فردا دوباره امتحان کنید.')

    const code = String(randomInt(10 ** (policy.otpLength - 1), 10 ** policy.otpLength))
    try {
      await this.deps.sms.sendOtp(mobile, code)
    } catch (e) {
      const err = e instanceof SmsError ? e : new SmsError('UNKNOWN', e instanceof Error ? e.message : 'send failed')
      this.log(false, mobile, `${err.code}: ${err.message}`)
      if (err.code === 'NOT_CONFIGURED') throw new AppError(503, 'SMS_NOT_CONFIGURED', 'سرویس پیامک هنوز راه‌اندازی نشده است. با پشتیبانی تماس بگیرید.')
      throw new AppError(502, 'SMS_FAILED', 'ارسال پیامک انجام نشد. کمی بعد دوباره امتحان کنید.')
    }
    this.log(true, mobile)

    this.deps.db.otps.upsert({
      id: mobile, codeHash: this.hash(mobile, code), expiresAt: now + policy.otpTtlSeconds * 1000, attempts: 0, sentAt: now,
      used: false, day: today(now), sendsToday: sendsToday + 1, profile,
    })
    // drop records from earlier days so the table stays small
    for (const o of this.deps.db.otps.filter((x) => x.day < today(now) && x.id !== mobile)) this.deps.db.otps.remove(o.id)
    return { ttlSeconds: policy.otpTtlSeconds, resendSeconds: policy.resendSeconds, length: policy.otpLength, code }
  }

  /** True while a code that was sent is still unused and not expired (it can still be typed in). */
  hasLiveCode(mobile: string): boolean {
    const rec = this.deps.db.otps.get(mobile)
    return Boolean(rec && !rec.used && rec.expiresAt >= this.now() && rec.attempts < this.deps.policy().maxAttempts)
  }

  /** Checks a code. Returns the sign-up details that were held for it (if any). */
  verify(mobile: string, code: string): { profile?: OtpRecord['profile'] } {
    const policy = this.deps.policy()
    const rec = this.deps.db.otps.get(mobile)
    if (!rec || rec.used || rec.expiresAt < this.now()) throw invalid()
    if (rec.attempts >= policy.maxAttempts) throw invalid()

    const a = Buffer.from(this.hash(mobile, code))
    const b = Buffer.from(rec.codeHash)
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      this.deps.db.otps.upsert({ ...rec, attempts: rec.attempts + 1 })
      throw invalid()
    }
    this.deps.db.otps.upsert({ ...rec, used: true })
    return { profile: rec.profile }
  }
}
