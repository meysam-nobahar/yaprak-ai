import { describe, expect, it } from 'vitest'
import { funnelSummary } from '../src/ops/funnel'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString()
const snapshot = { product: { id: 'p', name: 'مبل' }, fabric: { id: 'f', name: 'پارچه', hex: '#aabbcc' } }
const doneJob = (customerId: string) => ({ id: `j-${customerId}`, clientId: 'x', customerId, status: 'succeeded' as const, createdAt: iso(1), snapshot, roomPhotoUrl: '/files/r.jpg', input: {}, result: { imageUrl: '/files/o.jpg' } }) as never

describe('dashboard range and sales funnel', () => {
  async function setup() {
    const ctx = await makeApp()
    const admin = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
    const get = (url: string) => ctx.app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${admin}` } })
    const mk = (id: string, daysAgo: number, stage: 'new' | 'consultation' = 'new') => ctx.db.customers.upsert({ id, mobile: `0912${id.replace(/\D/g, '').padStart(7, '0')}`, name: id, createdAt: iso(daysAgo), stage })
    return { ...ctx, get, mk }
  }

  it('counts only people who joined in the period, by the furthest step reached, and never grows going down', async () => {
    const { db, get, mk } = await setup()
    mk('c1', 2)
    mk('c2', 3, 'consultation')
    mk('c3', 4)
    mk('c4', 40) // joined long ago: outside a 7-day view
    for (const id of ['c1', 'c2', 'c4']) db.generations.upsert(doneJob(id))
    db.quotes.upsert({ id: 'q1', customerId: 'c2', status: 'accepted', decidedAt: iso(0.5), totals: { total: 100_000_000 }, lines: [], payments: [] } as never)

    const f = funnelSummary(db, 7)
    expect(f.map((s) => s.count)).toEqual([3, 2, 1, 1, 1])
    expect(f[1]).toMatchObject({ id: 'preview', stepRate: 67, overallRate: 67 })

    const dash = (await get('/api/admin/dashboard?days=7')).json()
    expect(dash.funnel.map((s: { count: number }) => s.count)).toEqual([3, 2, 1, 1, 1])
    expect(dash.kpis.find((k: { id: string }) => k.id === 'new')).toMatchObject({ value: 3 })
    expect(dash.kpis.find((k: { id: string }) => k.id === 'sales')).toMatchObject({ value: 10_000_000, unit: 'تومان' })
    expect(dash.weekly).toHaveLength(7)
    // a 90-day view buckets by week
    const wide = (await get('/api/admin/dashboard?days=90')).json()
    expect(wide.weekly).toHaveLength(13)
    expect(wide.funnel[0].count).toBe(4)
  })

  it('counts a shop customer who skipped the previews once they reach a quote', async () => {
    const { db, mk } = await setup()
    mk('c1', 2)
    db.quotes.upsert({ id: 'q1', customerId: 'c1', status: 'sent', totals: { total: 100_000_000 }, lines: [], payments: [] } as never)
    expect(funnelSummary(db, 7).map((s) => s.count)).toEqual([1, 1, 1, 1, 0])
  })

  it('opens a funnel step as the list of those customers', async () => {
    const { db, get, mk } = await setup()
    mk('c1', 2)
    mk('c2', 3)
    db.generations.upsert(doneJob('c1'))
    const list = (await get('/api/admin/crm/customers?funnel=preview&days=7')).json() as { id: string }[]
    expect(list.map((c) => c.id)).toEqual(['c1'])
    expect(((await get('/api/admin/crm/customers?funnel=signup&days=7')).json() as unknown[]).length).toBe(2)
  })
})
