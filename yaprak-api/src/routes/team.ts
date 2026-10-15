import { randomBytes, randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { AdminUser } from '../contracts'
import { hashPassword, verifyPassword } from '../db/seed'
import { badRequest, conflict, notFound, unauthorized } from '../lib/errors'
import { maskMobile, normalizeMobile } from '../sms/mobile'
import type { Ctx } from './context'
import { ROLE_LABEL } from './permissions'

const Role = z.enum(['admin', 'manager', 'support'])
const Name = z.string().trim().min(2, 'نام را کامل بنویسید.').max(60)
const Email = z.string().trim().toLowerCase().email('ایمیل معتبر نیست.').max(120)
const Password = z.string().min(8, 'رمز عبور دست‌کم ۸ نویسه باشد.').max(100)

/** A readable one-time password: shown once to the manager, then only its hash exists. */
const tempPassword = () => randomBytes(9).toString('base64url')

const view = (u: AdminUser) => ({ id: u.id, name: u.name, email: u.email, role: u.role, roleLabel: ROLE_LABEL[u.role], active: u.active !== false, createdAt: u.createdAt ?? null, twoFactor: Boolean(u.twoFactor && u.mobile), mobileHint: u.mobile ? maskMobile(u.mobile) : null })

/** The team: who can sign in and what they may do. Managers of the whole system (role admin) edit it; everyone edits their own profile. */
export function registerTeamAdmin(admin: FastifyInstance, { db, otp, sms, config }: Ctx) {
  const activeAdmins = () => db.users.filter((u) => u.role === 'admin' && u.active !== false)
  const me = (req: { adminUser?: AdminUser }) => req.adminUser!

  admin.get('/api/admin/team', async () => db.users.list().sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '')).map(view))

  admin.post('/api/admin/team', async (req, reply) => {
    const body = z.object({ name: Name, email: Email, role: Role }).parse(req.body)
    if (db.users.find((u) => u.email.toLowerCase() === body.email)) throw conflict('EMAIL_TAKEN', 'این ایمیل قبلاً برای یکی از اعضا ثبت شده است.')
    const password = tempPassword()
    const user = db.users.upsert({ id: `adm-${randomUUID().slice(0, 8)}`, ...body, passwordHash: hashPassword(password), active: true, createdAt: new Date().toISOString() })
    return reply.code(201).send({ member: view(user), tempPassword: password })
  })

  admin.patch<{ Params: { id: string } }>('/api/admin/team/:id', async (req) => {
    const body = z.object({ name: Name.optional(), role: Role.optional(), active: z.boolean().optional() }).parse(req.body)
    const user = db.users.get(req.params.id)
    if (!user) throw notFound('عضو تیم پیدا نشد.')
    const next = { ...user, ...(body.name ? { name: body.name } : {}), ...(body.role ? { role: body.role } : {}), ...(body.active !== undefined ? { active: body.active } : {}) }
    const loses = user.role === 'admin' && user.active !== false && (next.role !== 'admin' || next.active === false)
    if (loses && activeAdmins().length <= 1) throw badRequest('LAST_ADMIN', 'دست‌کم یک مدیر کل فعال باید بماند.')
    if (user.id === me(req).id && next.active === false) throw badRequest('SELF_DEACTIVATE', 'نمی‌توانید خودتان را غیرفعال کنید.')
    return view(db.users.upsert(next))
  })

  admin.post<{ Params: { id: string } }>('/api/admin/team/:id/reset-password', async (req) => {
    const user = db.users.get(req.params.id)
    if (!user) throw notFound('عضو تیم پیدا نشد.')
    const password = tempPassword()
    db.users.upsert({ ...user, passwordHash: hashPassword(password), passwordChangedAt: new Date().toISOString() })
    return { tempPassword: password }
  })

  /* the signed-in person */
  admin.get('/api/admin/me', async (req) => view(me(req)))

  admin.patch('/api/admin/me', async (req) => {
    const body = z.object({ name: Name.optional(), email: Email.optional() }).parse(req.body)
    const user = me(req)
    if (body.email && db.users.find((u) => u.email.toLowerCase() === body.email && u.id !== user.id)) throw conflict('EMAIL_TAKEN', 'این ایمیل قبلاً برای یکی از اعضا ثبت شده است.')
    return view(db.users.upsert({ ...user, ...(body.name ? { name: body.name } : {}), ...(body.email ? { email: body.email } : {}) }))
  })

  admin.post('/api/admin/me/password', { config: { rateLimit: { max: 6, timeWindow: '1 minute' } } }, async (req) => {
    const body = z.object({ current: z.string().min(1, 'رمز فعلی را بنویسید.'), next: Password }).parse(req.body)
    const user = me(req)
    if (!verifyPassword(body.current, user.passwordHash)) throw unauthorized('رمز فعلی درست نیست.')
    db.users.upsert({ ...user, passwordHash: hashPassword(body.next), passwordChangedAt: new Date().toISOString() })
    return { ok: true }
  })

  /* two-step sign-in: a code by SMS after the password */
  const Mobile = z.string().transform((v, ctx) => {
    const m = normalizeMobile(v)
    if (!m) ctx.addIssue({ code: 'custom', message: 'شمارهٔ موبایل را درست وارد کنید (مثل ۰۹۱۲۳۴۵۶۷۸۹).' })
    return m ?? ''
  })
  const showCode = sms.name === 'mock' && config.NODE_ENV !== 'production'

  admin.post('/api/admin/me/two-factor/start', { config: { rateLimit: { max: 6, timeWindow: '1 minute' } } }, async (req) => {
    const { mobile } = z.object({ mobile: Mobile }).parse(req.body)
    const sent = await otp.request(mobile)
    return { ttlSeconds: sent.ttlSeconds, resendSeconds: sent.resendSeconds, length: sent.length, ...(showCode ? { devCode: sent.code } : {}) }
  })

  admin.post('/api/admin/me/two-factor/enable', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const { mobile, code } = z.object({ mobile: Mobile, code: z.string().min(4).max(8) }).parse(req.body)
    otp.verify(mobile, code.replace(/\D/g, ''))
    return view(db.users.upsert({ ...me(req), mobile, twoFactor: true }))
  })

  admin.post('/api/admin/me/two-factor/disable', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const { password } = z.object({ password: z.string().min(1) }).parse(req.body)
    const user = me(req)
    if (!verifyPassword(password, user.passwordHash)) throw unauthorized('رمز عبور درست نیست.')
    return view(db.users.upsert({ ...user, twoFactor: false }))
  })
}
