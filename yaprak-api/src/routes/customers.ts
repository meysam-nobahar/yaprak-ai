import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { Customer, SignupProfile } from '../contracts'
import { jalaliMonthLength, jalaliOf } from '../quotes/jalali'
import { AppError, badRequest, conflict, notFound, unauthorized } from '../lib/errors'
import { normalizeMobile, toAsciiDigits } from '../sms/mobile'
import { legalVersion } from '../legal'
import { pickOwner } from '../ops/assignment'
import { deleteCustomerData } from '../ops/retention'
import { pushHistory } from './crm'
import type { Ctx } from './context'

const MobileField = z
  .string()
  .transform((s, ctx) => {
    const m = normalizeMobile(s)
    if (!m) ctx.addIssue({ code: 'custom', message: 'شمارهٔ موبایل را درست وارد کنید (مثل ۰۹۱۲۳۴۵۶۷۸۹).' })
    return m ?? ''
  })

const AgeField = z.preprocess((v) => (typeof v === 'string' ? Number(toAsciiDigits(v)) : v), z.number().int().min(10, 'سن واردشده معتبر نیست.').max(100, 'سن واردشده معتبر نیست.'))

/** A Jalali date as "1375/06/21" (Persian digits allowed), a real day of the calendar, between 1300 and this year. */
const BirthDateField = z
  .string()
  .transform((s) => toAsciiDigits(s).trim().replace(/-/g, '/'))
  .refine((s) => {
    const m = /^(1[34]\d{2})\/(\d{1,2})\/(\d{1,2})$/.exec(s)
    if (!m) return false
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
    return mo >= 1 && mo <= 12 && d >= 1 && d <= jalaliMonthLength(y, mo) && y <= jalaliOf().jy
  }, 'تاریخ تولد معتبر نیست.')
  .transform((s) => s.split('/').map((p, i) => (i === 0 ? p : p.padStart(2, '0'))).join('/'))

/** Full years from a Jalali birth date to today in Tehran. */
export function ageFromBirthDate(birthDate: string, today = jalaliOf()): number {
  const [y, m, d] = birthDate.split('/').map(Number) as [number, number, number]
  return today.jy - y - (today.jm < m || (today.jm === m && today.jd < d) ? 1 : 0)
}

const PlaceField = z.string().trim().min(2, 'نام شهر را کامل بنویسید.').max(40)

export const OtpRequestSchema = z.object({
  intent: z.enum(['signup', 'login']),
  mobile: MobileField,
  name: z.string().trim().min(2, 'نام را کامل بنویسید.').max(60).optional(),
  age: AgeField.optional(),
  province: PlaceField.optional(),
  city: PlaceField.optional(),
  address: z.string().trim().max(300).optional(),
  birthDate: BirthDateField.optional(),
  /** Sign-up only: the customer agreed to the terms and privacy statement. */
  acceptTerms: z.boolean().optional(),
})

export const OtpVerifySchema = z.object({
  mobile: MobileField,
  code: z.string().transform((s) => toAsciiDigits(s).replace(/\s/g, '')).pipe(z.string().regex(/^\d{4,6}$/, 'کد تأیید را درست وارد کنید.')),
})

export interface CustomerClaims {
  sub: string
  role: 'customer'
}

/** Returns the signed-in customer id, or undefined for anonymous visitors. Throws on a bad token. */
export async function customerIdOf(req: FastifyRequest): Promise<string | undefined> {
  if (!req.headers.authorization) return undefined
  try {
    const claims = await req.jwtVerify<{ sub: string; role: string }>()
    return claims.role === 'customer' ? claims.sub : undefined
  } catch {
    throw unauthorized('نشست شما منقضی شده است. دوباره وارد شوید.')
  }
}

/** The place and birth date of a sign-up, only the parts that were filled in. */
const placeOf = (p: SignupProfile) => ({
  ...(p.province ? { province: p.province } : {}),
  ...(p.city ? { city: p.city } : {}),
  ...(p.address ? { address: p.address } : {}),
  ...(p.birthDate ? { birthDate: p.birthDate } : {}),
})

export const customerView = (c: Customer) => ({ id: c.id, mobile: c.mobile, name: c.name, age: c.age ?? null, province: c.province ?? null, city: c.city ?? null, address: c.address ?? null, birthDate: c.birthDate ?? null })

export function registerCustomers(app: FastifyInstance, { db, config, settings, sms: smsSender, otp, conversations, storage: ctxStorage }: Ctx) {
  const sign = (id: string) => app.jwt.sign({ sub: id, role: 'customer' } satisfies CustomerClaims, { expiresIn: '30d' })
  /** Registered accounts only; a lead added by the team has no account yet. */
  const byMobile = (m: string) => db.customers.find((c) => c.mobile === m && !c.lead)
  const anyByMobile = (m: string) => db.customers.find((c) => c.mobile === m)

  /** What the sign-up form needs to know; contains nothing secret. */
  app.get('/api/auth/config', async () => {
    const a = settings.effective().auth
    const sms = settings.view().sms
    return {
      freeGenerations: a.freeGenerations,
      askAge: a.askAge,
      ageRequired: a.ageRequired,
      minAge: a.minAge,
      otpLength: a.otpLength,
      resendSeconds: a.resendSeconds,
      signupMessage: a.signupMessage,
      guestRetentionDays: settings.effective().ops.guestRetentionDays,
      // false while verification codes cannot be delivered (no real SMS service in production)
      smsReady: sms.ready || config.NODE_ENV !== 'production',
    }
  })

  /** How many free images this device has used, and who is signed in. */
  app.get('/api/session', async (req) => {
    const id = await customerIdOf(req)
    const customer = id ? db.customers.get(id) : undefined
    const raw = req.headers['x-client-id']
    const clientId = Array.isArray(raw) ? raw[0] : raw
    const limit = settings.effective().auth.freeGenerations
    const used = clientId ? db.generations.filter((j) => j.clientId === clientId && !j.customerId && j.status !== 'failed').length : 0
    return { signedIn: Boolean(customer), customer: customer ? customerView(customer) : null, freeLimit: limit, freeUsed: Math.min(used, limit) }
  })

  app.post('/api/auth/otp/request', { config: { rateLimit: { max: 6, timeWindow: '1 minute' } } }, async (req) => {
    const input = OtpRequestSchema.parse(req.body)
    const a = settings.effective().auth
    const existing = byMobile(input.mobile)

    let profile: SignupProfile | undefined
    if (input.intent === 'signup') {
      if (existing) throw conflict('ALREADY_REGISTERED', 'این شماره قبلاً ثبت‌نام کرده است. وارد شوید.')
      if (!input.name) throw badRequest('NAME_REQUIRED', 'نام را وارد کنید.')
      if (!input.acceptTerms) throw badRequest('TERMS_REQUIRED', 'برای ثبت‌نام باید شرایط استفاده و حریم خصوصی را بپذیرید.')
      if (!input.city) throw badRequest('CITY_REQUIRED', 'شهر خود را انتخاب کنید.')
      // the birth date, when given, is the source of the age
      const age = input.birthDate ? ageFromBirthDate(input.birthDate) : input.age
      if (a.askAge && a.ageRequired && age === undefined) throw badRequest('AGE_REQUIRED', 'تاریخ تولد را وارد کنید.')
      if (a.askAge && age !== undefined && age < a.minAge) throw badRequest('AGE_TOO_LOW', `این سرویس برای افراد ${a.minAge} سال به بالا است.`)
      profile = { name: input.name, age: a.askAge ? age : undefined, province: input.province, city: input.city, address: input.address || undefined, birthDate: input.birthDate, termsAcceptedAt: new Date().toISOString() }
    } else if (!existing) {
      throw notFound('با این شماره ثبت‌نام نکرده‌اید. ابتدا ثبت‌نام کنید.')
    }

    const sent = await otp.request(input.mobile, profile)
    const showCode = smsSender.name === 'mock' && config.NODE_ENV !== 'production'
    return { ttlSeconds: sent.ttlSeconds, resendSeconds: sent.resendSeconds, length: sent.length, ...(showCode ? { devCode: sent.code } : {}) }
  })

  app.post('/api/auth/otp/verify', { config: { rateLimit: { max: 12, timeWindow: '1 minute' } } }, async (req, reply) => {
    const input = OtpVerifySchema.parse(req.body)
    const { profile } = otp.verify(input.mobile, input.code)
    const now = new Date().toISOString()

    let customer = byMobile(input.mobile)
    let isNew = false
    if (!customer) {
      if (!profile) throw new AppError(400, 'OTP_INVALID', 'کد واردشده درست نیست یا منقضی شده است.')
      const lead = anyByMobile(input.mobile)
      // the person was added by the team earlier: keep that record (stage, notes, owner) and make it an account
      customer = lead
        ? { ...lead, lead: false, ...placeOf(profile), name: profile.name, age: profile.age, termsAcceptedAt: profile.termsAcceptedAt ?? now, termsVersion: legalVersion(settings.effective().legal) }
        : { id: `cus-${randomUUID().slice(0, 8)}`, mobile: input.mobile, ...placeOf(profile), name: profile.name, age: profile.age, createdAt: now, termsAcceptedAt: profile.termsAcceptedAt ?? now, termsVersion: legalVersion(settings.effective().legal) }
      isNew = true
    }
    customer = db.customers.upsert({ ...customer, lastLoginAt: now })
    // a new account gets an owner at once (the least-busy team member), so no customer sits in the list unowned
    if (isNew && !customer.ownerId && settings.effective().ops.autoAssignCustomers) {
      const owner = pickOwner(db)
      if (owner) {
        customer = db.customers.upsert({ ...customer, ownerId: owner.id })
        pushHistory(db, customer.id, { kind: 'owner', text: `مسئول پیگیری (خودکار): ${owner.name}`, by: 'سیستم' })
      }
    }
    // a chat started on this browser before signing up now belongs to the account
    const raw = req.headers['x-client-id']
    const clientId = Array.isArray(raw) ? raw[0] : raw
    if (clientId && /^[A-Za-z0-9-]{8,64}$/.test(clientId)) {
      conversations.linkClient(clientId, customer)
      // the previews built on this browser before signing up now belong to the account (running ones are left alone: they are still being written)
      for (const j of db.generations.filter((x) => x.clientId === clientId && !x.customerId && (x.status === 'succeeded' || x.status === 'failed'))) db.generations.upsert({ ...j, customerId: customer.id })
    }
    return reply.code(isNew ? 201 : 200).send({ token: sign(customer.id), customer: customerView(customer), isNew })
  })

  app.get('/api/customers/me', async (req) => {
    const id = await customerIdOf(req)
    const customer = id ? db.customers.get(id) : undefined
    if (!customer) throw unauthorized()
    return { customer: customerView(customer) }
  })

  /** The customer edits their own name and age (the mobile number is the login and cannot change here). */
  /** The customer erases their own account and everything tied to it (photos, previews, chats, bot link). */
  app.delete('/api/customers/me', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req, reply) => {
    const id = await customerIdOf(req)
    if (!id) throw unauthorized()
    await deleteCustomerData(db, ctxStorage, id)
    return reply.code(204).send()
  })

  app.patch('/api/customers/me', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    const id = await customerIdOf(req)
    const customer = id ? db.customers.get(id) : undefined
    if (!customer) throw unauthorized()
    const body = z
      .object({
        name: z.string().trim().min(2, 'نام را کامل بنویسید.').max(60).optional(),
        age: AgeField.nullable().optional(),
        province: PlaceField.nullable().optional(),
        city: PlaceField.optional(),
        address: z.string().trim().max(300).nullable().optional(),
        birthDate: BirthDateField.nullable().optional(),
      })
      .parse(req.body)
    if (body.birthDate) body.age = ageFromBirthDate(body.birthDate)
    const a = settings.effective().auth
    if (body.age !== undefined && body.age !== null && body.age < a.minAge) throw badRequest('AGE_TOO_LOW', `این سرویس برای افراد ${a.minAge} سال به بالا است.`)
    const next = db.customers.upsert({
      ...customer,
      ...(body.name ? { name: body.name } : {}),
      ...(body.age !== undefined ? { age: body.age ?? undefined } : {}),
      ...(body.province !== undefined ? { province: body.province ?? undefined } : {}),
      ...(body.city ? { city: body.city } : {}),
      ...(body.address !== undefined ? { address: body.address || undefined } : {}),
      ...(body.birthDate !== undefined ? { birthDate: body.birthDate ?? undefined } : {}),
    })
    return { customer: customerView(next) }
  })
}
