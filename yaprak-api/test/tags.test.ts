import { describe, expect, it } from 'vitest'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

async function setup() {
  const ctx = await makeApp()
  const token = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
  const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload })
  return { ...ctx, call }
}

describe('tags', () => {
  it('counts tags in use, adds new ones, renames and merges everywhere, and deletes', async () => {
    const { call, db } = await setup()
    const p = db.products.list()[0]!
    db.products.upsert({ ...p, tags: ['الف‌تست', 'پ‌تست'] })
    const c = (await call('POST', '/api/admin/crm/customers', { name: 'مشتری', phone: '09121112233' })).json()
    db.customers.upsert({ ...db.customers.get(c.id)!, tags: ['الف‌تست', 'vip'] })

    const list = (await call('GET', '/api/admin/tags')).json() as { name: string; products: number; customers: number; registered: boolean }[]
    expect(list.find((t) => t.name === 'الف‌تست')).toMatchObject({ products: 1, customers: 1 })

    const add = await call('POST', '/api/admin/tags', { name: 'ویژه' })
    expect(add.statusCode).toBe(201)
    expect(add.json().find((t: { name: string }) => t.name === 'ویژه')).toMatchObject({ registered: true, products: 0 })
    expect((await call('POST', '/api/admin/tags', { name: 'ویژه' })).statusCode).toBe(409)
    expect((await call('POST', '/api/admin/tags', { name: '  ' })).statusCode).toBe(400)

    // rename changes products and customers; naming it after an existing tag merges the two
    await call('PUT', '/api/admin/tags', { from: 'الف‌تست', to: 'ب‌تست' })
    expect(db.products.get(p.id)!.tags).toEqual(['ب‌تست', 'پ‌تست'])
    expect(db.customers.get(c.id)!.tags).toEqual(['ب‌تست', 'vip'])
    await call('PUT', '/api/admin/tags', { from: 'پ‌تست', to: 'ب‌تست' })
    expect(db.products.get(p.id)!.tags).toEqual(['ب‌تست'])
    expect((await call('PUT', '/api/admin/tags', { from: 'ناموجود', to: 'x' })).statusCode).toBe(404)

    const after = (await call('DELETE', `/api/admin/tags?name=${encodeURIComponent('ب‌تست')}`)).json() as { name: string }[]
    expect(after.some((t) => t.name === 'ب‌تست')).toBe(false)
    expect(db.products.get(p.id)!.tags).toEqual([])
    expect(db.customers.get(c.id)!.tags).toEqual(['vip'])
  })

  it('keeps tag changes from support members', async () => {
    const { call, app } = await setup()
    const made = (await call('POST', '/api/admin/team', { name: 'کارمند', email: 'sup@test.ir', role: 'support' })).json()
    const t = (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'sup@test.ir', password: made.tempPassword } })).json().token as string
    const as = (method: 'GET' | 'POST', url: string, payload?: object) => app.inject({ method, url, headers: { authorization: `Bearer ${t}` }, payload })
    expect((await as('GET', '/api/admin/tags')).statusCode).toBe(200)
    expect((await as('POST', '/api/admin/tags', { name: 'x' })).statusCode).toBe(403)
  })
})
