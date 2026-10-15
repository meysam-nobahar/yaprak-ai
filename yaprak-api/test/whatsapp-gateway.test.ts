import { describe, expect, it } from 'vitest'
import { DeliverError, Gateway } from '../../yaprak-wa/src/gateway'
import type { GatewayState, Outgoing, WaClient } from '../../yaprak-wa/src/gateway'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

/** The real gateway loop talking to the real API in memory, with a fake WhatsApp. */
async function setup() {
  const ctx = await makeApp()
  const owner = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
  const admin = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) => ctx.app.inject({ method, url, headers: { authorization: `Bearer ${owner}` }, payload })
  const key = (await admin('POST', '/api/admin/whatsapp/key')).json().key as string
  await admin('PUT', '/api/admin/whatsapp/settings', { enabled: true, minGapSeconds: 3, hourlyLimit: 50 })

  const fetchFn = (async (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => {
    const path = url.replace('http://api.test', '')
    const res = await ctx.app.inject({ method: (init?.method ?? 'GET') as 'GET' | 'POST', url: path, headers: init?.headers, payload: init?.body })
    return new Response(res.rawPayload, { status: res.statusCode, headers: res.headers as Record<string, string> })
  }) as unknown as typeof fetch

  const sent: { m: Outgoing; file?: number }[] = []
  const state = { value: 'connected' as GatewayState, fail: null as DeliverError | Error | null }
  const client: WaClient = {
    state: () => state.value,
    phone: () => '989000000000',
    qr: () => 'data:image/png;base64,QR',
    async deliver(m, getFile) {
      if (state.fail) throw state.fail
      sent.push({ m, ...(m.fileUrl ? { file: (await getFile(m.fileUrl)).length } : {}) })
    },
  }
  const gateway = (k = key) => new Gateway({ apiUrl: 'http://api.test', key: k, client, fetchFn, sleep: async () => undefined, random: () => 0, log: () => undefined })
  ctx.db.customers.upsert({ id: 'cus-1', mobile: '09121234567', name: 'سارا', createdAt: new Date().toISOString() })
  return { ...ctx, admin, key, gateway, sent, state }
}

describe('yaprak-wa gateway against the API', () => {
  it('sends a text and a picture with its file, and the panel sees them as sent', async () => {
    const { admin, db, storage, gateway, sent } = await setup()
    await storage.put('results/a.jpg', Buffer.from('JPEGDATA'))
    await admin('POST', '/api/admin/whatsapp/send', { customerId: 'cus-1', text: 'سلام سارا' })
    db.generations.upsert({ id: 'j1', clientId: 'x', customerId: 'cus-1', status: 'succeeded', createdAt: new Date().toISOString(), snapshot: { product: { id: 'p', name: 'میلان' }, fabric: { id: 'f', name: 'کتان', hex: '#aaaaaa' } }, roomPhotoUrl: '/files/r.jpg', input: {}, result: { imageUrl: '/files/results/a.jpg' } } as never)
    await admin('POST', '/api/admin/whatsapp/send-preview', { jobId: 'j1' })

    const g = gateway()
    expect(await g.tick()).toBeGreaterThanOrEqual(3)
    // the server holds the second message back for the gap, whatever the gateway wants
    expect(sent).toHaveLength(1)
    await new Promise((r) => setTimeout(r, 3100))
    await g.tick()
    expect(sent.map((s) => s.m.kind)).toEqual(['text', 'image'])
    expect(sent[0]!.m.to).toBe('989121234567')
    expect(sent[1]!.file).toBe(8)
    const list = (await admin('GET', '/api/admin/whatsapp/outbox')).json() as { status: string }[]
    expect(list.every((m) => m.status === 'sent')).toBe(true)
  }, 15_000)

  it('reports a number that is not on WhatsApp as a permanent failure and a flaky send as retryable', async () => {
    const { admin, gateway, state } = await setup()
    await admin('POST', '/api/admin/whatsapp/send', { customerId: 'cus-1', text: 'سلام' })
    state.fail = new DeliverError('این شماره در واتس‌اپ نیست.', true)
    await gateway().tick()
    let row = ((await admin('GET', '/api/admin/whatsapp/outbox')).json() as { status: string; error: string }[])[0]!
    expect(row).toMatchObject({ status: 'failed', error: 'این شماره در واتس‌اپ نیست.' })

    const retried = await admin('POST', `/api/admin/whatsapp/${((await admin('GET', '/api/admin/whatsapp/outbox')).json() as { id: string }[])[0]!.id}/retry`)
    expect(retried.json().status).toBe('queued')
    state.fail = new Error('timeout')
    await new Promise((r) => setTimeout(r, 3100))
    await gateway().tick()
    row = ((await admin('GET', '/api/admin/whatsapp/outbox')).json() as { status: string; error: string }[])[0]!
    expect(row.status).toBe('queued')
  }, 15_000)

  it('shows the QR and the connection in the panel, sends nothing while disconnected, and rejects a wrong key', async () => {
    const { admin, gateway, state, sent } = await setup()
    await admin('POST', '/api/admin/whatsapp/send', { customerId: 'cus-1', text: 'سلام' })
    state.value = 'qr'
    expect(await gateway().tick()).toBe(5)
    const st = (await admin('GET', '/api/admin/whatsapp/status')).json()
    expect(st.gateway.state).toBe('qr')
    expect(st.qr).toBe('data:image/png;base64,QR')
    expect(sent).toHaveLength(0)

    state.value = 'connected'
    await gateway().tick()
    expect((await admin('GET', '/api/admin/whatsapp/status')).json()).toMatchObject({ gateway: { state: 'connected', phone: '989000000000' }, qr: null })
    await expect(gateway('wa_wrong').tick()).rejects.toThrow('401')
  }, 15_000)
})
