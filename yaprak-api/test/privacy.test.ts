import { describe, expect, it } from 'vitest'
import { deleteCustomerData, purgeGuestData } from '../src/ops/retention'
import type { MockSms } from '../src/sms/mock'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp, multipart, roomJpeg, signUp } from './helpers'

const GUEST = { 'x-client-id': 'client-aaaaaaaa' }
const DAY = 86_400_000

describe('terms and privacy at sign-up', () => {
  it('serves both texts with a version and the retention period filled in', async () => {
    const { app } = await makeApp()
    const res = (await app.inject('/api/legal')).json()
    expect(res.terms).toContain('## ۱.')
    expect(res.privacy).toContain('30 روز')
    expect(res.privacy).not.toContain('{{days}}')
    expect(res.version).toMatch(/^[0-9a-f]{8}$/)
  })

  it('will not sign anyone up who has not accepted, and records what a customer accepted', async () => {
    const { app, db, sms } = await makeApp()
    const refuse = await app.inject({ method: 'POST', url: '/api/auth/otp/request', payload: { intent: 'signup', mobile: '09123456789', name: 'سارا', age: 24 } })
    expect(refuse.statusCode).toBe(400)
    expect(refuse.json().error.code).toBe('TERMS_REQUIRED')
    await signUp(app, sms as MockSms, '09123456789', 'سارا', 24)
    const c = db.customers.find((x) => x.mobile === '09123456789')!
    expect(c.termsAcceptedAt).toBeTruthy()
    expect(c.termsVersion).toBe((await app.inject('/api/legal')).json().version)
  })

  it('lets the shop edit the texts, which changes the recorded version', async () => {
    const { app } = await makeApp()
    const token = (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
    const before = (await app.inject('/api/legal')).json().version
    const text = '## قوانین ما\n\nاین متن تازهٔ فروشگاه است و از متن پیش‌فرض بلندتر است تا حداقل طول لازم را داشته باشد.'
    const saved = await app.inject({ method: 'PUT', url: '/api/admin/settings', headers: { authorization: `Bearer ${token}` }, payload: { legal: { terms: text } } })
    expect(saved.json().legal.custom).toEqual({ terms: true, privacy: false })
    const after = (await app.inject('/api/legal')).json()
    expect(after.terms).toBe(text)
    expect(after.version).not.toBe(before)
  })
})

async function guestJob(ctx: Awaited<ReturnType<typeof makeApp>>, ageDays: number) {
  const m = multipart(await roomJpeg())
  const up = (await ctx.app.inject({ method: 'POST', url: '/api/uploads', payload: m.payload, headers: { ...m.headers, ...GUEST } })).json()
  const product = ctx.db.products.filter((p) => p.status === 'active')[0]!
  const fabric = ctx.db.fabrics.list()[0]!
  const job = (await ctx.app.inject({ method: 'POST', url: '/api/generations', headers: GUEST, payload: { roomPhotoId: up.id, productId: product.id, fabricId: fabric.id } })).json()
  await ctx.jobs.idle()
  const old = new Date(Date.now() - ageDays * DAY).toISOString()
  ctx.db.generations.upsert({ ...ctx.db.generations.get(job.id)!, createdAt: old })
  ctx.db.uploads.upsert({ ...ctx.db.uploads.get(up.id)!, createdAt: old })
  return { upId: up.id as string, jobId: job.id as string }
}

describe('guest data retention', () => {
  it('erases old guest photos and previews, keeps recent ones, and does nothing when switched off', async () => {
    const ctx = await makeApp()
    const old = await guestJob(ctx, 40)
    const fresh = await guestJob(ctx, 2)
    const imageUrl = ctx.db.generations.get(old.jobId)!.result!.imageUrl
    expect(await ctx.storage.exists(imageUrl.slice('/files/'.length))).toBe(true)

    expect(await purgeGuestData(ctx.db, ctx.storage, 0)).toEqual({ jobs: 0, uploads: 0, conversations: 0 })
    const r = await purgeGuestData(ctx.db, ctx.storage, 30)
    expect(r.jobs).toBe(1)
    expect(r.uploads).toBe(1)
    expect(ctx.db.generations.get(old.jobId)).toBeUndefined()
    expect(ctx.db.uploads.get(old.upId)).toBeUndefined()
    expect(await ctx.storage.exists(imageUrl.slice('/files/'.length))).toBe(false)
    expect(ctx.db.generations.get(fresh.jobId)).toBeDefined()
  })

  it('never touches the previews of an account or what staff built for a customer', async () => {
    const ctx = await makeApp()
    const old = await guestJob(ctx, 90)
    const job = ctx.db.generations.get(old.jobId)!
    ctx.db.generations.upsert({ ...job, customerId: 'cus-someone' })
    ctx.db.generations.upsert({ ...job, id: 'gen_staff', clientId: 'staff-cus-x', customerId: undefined })
    await purgeGuestData(ctx.db, ctx.storage, 30)
    expect(ctx.db.generations.get(old.jobId)).toBeDefined()
    expect(ctx.db.generations.get('gen_staff')).toBeDefined()
  })

  it('removes a stale guest chat but not one a person is handling', async () => {
    const ctx = await makeApp()
    await ctx.app.inject({ method: 'POST', url: '/api/chat/send', headers: GUEST, payload: { text: 'سلام' } })
    const conv = ctx.db.conversations.list()[0]!
    ctx.db.conversations.upsert({ ...conv, lastMessageAt: new Date(Date.now() - 60 * DAY).toISOString(), status: 'human' })
    expect((await purgeGuestData(ctx.db, ctx.storage, 30)).conversations).toBe(0)
    ctx.db.conversations.upsert({ ...ctx.db.conversations.get(conv.id)!, status: 'ai' })
    expect((await purgeGuestData(ctx.db, ctx.storage, 30)).conversations).toBe(1)
    expect(ctx.db.messages.filter((m) => m.conversationId === conv.id)).toHaveLength(0)
  })
})

describe('deleting an account', () => {
  it('erases the customer and everything of theirs, keeps quotes but anonymises them', async () => {
    const ctx = await makeApp()
    const { token } = await signUp(ctx.app, ctx.sms as MockSms, '09123456789', 'سارا', 24, GUEST)
    const auth = { ...GUEST, authorization: `Bearer ${token}` }
    const customer = ctx.db.customers.find((c) => c.mobile === '09123456789')!
    const m = multipart(await roomJpeg())
    const up = (await ctx.app.inject({ method: 'POST', url: '/api/uploads', payload: m.payload, headers: { ...m.headers, ...auth } })).json()
    const product = ctx.db.products.filter((p) => p.status === 'active')[0]!
    const job = (await ctx.app.inject({ method: 'POST', url: '/api/generations', headers: auth, payload: { roomPhotoId: up.id, productId: product.id, fabricId: ctx.db.fabrics.list()[0]!.id } })).json()
    await ctx.jobs.idle()
    await ctx.app.inject({ method: 'POST', url: '/api/chat/send', headers: auth, payload: { text: 'سلام' } })
    const url = ctx.db.generations.get(job.id)!.result!.imageUrl
    ctx.db.quotes.upsert({ id: 'qt-1', number: 'PF-1405-0001', customerId: customer.id, customer: { name: 'سارا', phone: '09123456789' } } as never)

    expect((await ctx.app.inject({ method: 'DELETE', url: '/api/customers/me' })).statusCode).toBe(401)
    const res = await ctx.app.inject({ method: 'DELETE', url: '/api/customers/me', headers: auth })
    expect(res.statusCode).toBe(204)
    expect(ctx.db.customers.get(customer.id)).toBeUndefined()
    expect(ctx.db.generations.filter((j) => j.customerId === customer.id)).toHaveLength(0)
    expect(ctx.db.uploads.get(up.id)).toBeUndefined()
    expect(await ctx.storage.exists(url.slice('/files/'.length))).toBe(false)
    expect(ctx.db.conversations.filter((c) => c.customerId === customer.id)).toHaveLength(0)
    expect(ctx.db.quotes.get('qt-1')!.customer).toEqual({ name: 'مشتری حذف‌شده', phone: '' })
    expect(await deleteCustomerData(ctx.db, ctx.storage, customer.id)).toBe(false)
  })
})

describe('guest projects join the account at sign-up', () => {
  it('moves the previews built on this browser to the new customer', async () => {
    const ctx = await makeApp()
    const before = await guestJob(ctx, 0)
    expect(ctx.db.generations.get(before.jobId)!.customerId).toBeUndefined()
    await signUp(ctx.app, ctx.sms as MockSms, '09123450000', 'سارا', 24, GUEST)
    const customer = ctx.db.customers.find((c) => c.mobile === '09123450000')!
    expect(ctx.db.generations.get(before.jobId)!.customerId).toBe(customer.id)
    // a preview built later without signing in stays a guest's
    const later = await guestJob(ctx, 0)
    expect(ctx.db.generations.get(later.jobId)!.customerId).toBeUndefined()
  })
})
