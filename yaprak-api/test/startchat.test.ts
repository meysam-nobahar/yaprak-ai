import { describe, expect, it } from 'vitest'
import type { MockSms } from '../src/sms/mock'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp, signUp } from './helpers'

async function admin() {
  const ctx = await makeApp()
  const token = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
  const call = (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) => ctx.app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload })
  return { ...ctx, call }
}

describe('the team starts a conversation', () => {
  it('opens one with a customer who never wrote, sends the first message, and reuses it afterwards', async () => {
    const { call, db } = await admin()
    const lead = (await call('POST', '/api/admin/crm/customers', { name: 'نگار رضایی', phone: '09191112233' })).json()
    expect(db.conversations.list()).toHaveLength(0)

    const first = await call('POST', '/api/admin/conversations', { customerId: lead.id, text: 'سلام نگار جان، پیش‌فاکتورتان آماده است.' })
    expect(first.statusCode).toBe(201)
    const body = first.json()
    expect(body.created).toBe(true)
    expect(body.conversation).toMatchObject({ status: 'human', customer: { id: lead.id, name: 'نگار رضایی' } })
    expect(body.messages.map((m: { sender: string }) => m.sender)).toEqual(['system', 'admin'])
    expect(body.messages[1].text).toContain('پیش‌فاکتور')

    // a second press goes to the same conversation, not a new ticket
    const again = await call('POST', '/api/admin/conversations', { customerId: lead.id, text: 'یادآوری: فردا تماس می‌گیرم.' })
    expect(again.statusCode).toBe(200)
    expect(again.json().created).toBe(false)
    expect(again.json().conversation.id).toBe(body.conversation.id)
    expect(db.conversations.list()).toHaveLength(1)
    expect(again.json().messages).toHaveLength(3)
  })

  it('opens without a first message, reopens a closed conversation, and refuses an unknown customer', async () => {
    const { call, db } = await admin()
    const lead = (await call('POST', '/api/admin/crm/customers', { name: 'سارا احمدی', phone: '09121234567' })).json()
    const r = await call('POST', '/api/admin/conversations', { customerId: lead.id })
    expect(r.json().messages).toHaveLength(1)
    const id = r.json().conversation.id as string
    await call('PATCH', `/api/admin/conversations/${id}`, { status: 'resolved' })
    expect(db.conversations.get(id)!.status).toBe('resolved')
    const reopened = await call('POST', '/api/admin/conversations', { customerId: lead.id, text: 'سلام دوباره' })
    expect(reopened.json().conversation).toMatchObject({ id, status: 'human' })
    expect((await call('POST', '/api/admin/conversations', { customerId: 'nope' })).statusCode).toBe(404)
  })

  it('what the team wrote is in the customer\'s own chat once they sign in', async () => {
    const { app, call, sms, db } = await admin()
    const { token } = await signUp(app, sms as MockSms, '09123456789', 'سارا', 28)
    const customer = db.customers.list()[0]!
    await call('POST', '/api/admin/conversations', { customerId: customer.id, text: 'سلام سارا، از یاپراک' })
    const mine = await app.inject({ method: 'GET', url: '/api/chat/conversation', headers: { authorization: `Bearer ${token}`, 'x-client-id': 'client-bbbbbbbb' } })
    expect(mine.statusCode).toBe(200)
    expect(JSON.stringify(mine.json())).toContain('سلام سارا، از یاپراک')
  })
})
