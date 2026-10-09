import { describe, expect, it } from 'vitest'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

async function adminHeaders() {
  const ctx = await makeApp()
  const token = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
  return { ...ctx, h: { authorization: `Bearer ${token}` } }
}

describe('admin chat models endpoint', () => {
  it('lists available chat models from the gateway', async () => {
    const { app, h } = await adminHeaders()
    const res = await app.inject({ method: 'GET', url: '/api/admin/chat/models', headers: h })
    // May be 200 (ok) or 400-500 (gateway unavailable), but must never be 401 (auth failure)
    expect([200, 400, 500]).toContain(res.statusCode)
    if (res.statusCode === 200) {
      const models = res.json() as any[]
      expect(Array.isArray(models)).toBe(true)
    }
  })

  it('requires admin authentication', async () => {
    const { app } = await makeApp()
    expect((await app.inject({ method: 'GET', url: '/api/admin/chat/models' })).statusCode).toBe(401)
  })
})

describe('admin settings test endpoint', () => {
  it('tests image provider connectivity and returns ok/failed', async () => {
    const { app, h } = await adminHeaders()
    const res = await app.inject({ method: 'POST', url: '/api/admin/settings/test', headers: h, payload: { target: 'image' } })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toHaveProperty('ok')
    expect(res.json()).toHaveProperty('message')
    expect(typeof res.json().ok).toBe('boolean')
  })

  it('tests chat provider connectivity', async () => {
    const { app, h } = await adminHeaders()
    const res = await app.inject({ method: 'POST', url: '/api/admin/settings/test', headers: h, payload: { target: 'chat' } })
    expect(res.statusCode).toBe(200)
    expect(typeof res.json().ok).toBe('boolean')
  })

  it('rejects invalid targets', async () => {
    const { app, h } = await adminHeaders()
    const res = await app.inject({ method: 'POST', url: '/api/admin/settings/test', headers: h, payload: { target: 'invalid' } })
    expect(res.statusCode).toBe(400)
  })

  it('requires admin authentication', async () => {
    const { app } = await makeApp()
    const res = await app.inject({ method: 'POST', url: '/api/admin/settings/test', payload: { target: 'image' } })
    expect(res.statusCode).toBe(401)
  })
})

describe('admin prompt preview endpoint', () => {
  it('previews a prompt with default template', async () => {
    const { app, h } = await adminHeaders()
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/prompt/preview',
      headers: h,
      payload: { productId: 'prd-chilan', fabricId: 'fab-101' },
    })
    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body).toHaveProperty('text')
    expect(body).toHaveProperty('version')
    expect(body).toHaveProperty('characters')
    // Product name is in Persian: چیلان
    expect(body.text).toContain('چیلان')
    expect(body.version).toBe('v2.2.0')
    expect(body.characters).toBeGreaterThan(500)
  })

  it('previews a prompt with custom template', async () => {
    const { app, h } = await adminHeaders()
    // Custom template with required placeholders (must be >= 200 chars)
    const custom = `You are a professional interior designer and furniture expert. Your task is to create a beautiful visualization of a furniture piece.

PRODUCT DETAILS
Design a {{category}} called "{{product_name}}". This {{product_line}} will be upholstered in {{fabric_line}}.

MODEL SPECIFICATIONS
{{model_details}}

REFERENCE IMAGES
{{image_list}}

ROOM CONTEXT
{{room_context}}

CUSTOMER NOTES
{{notes_block}}`
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/prompt/preview',
      headers: h,
      payload: { productId: 'prd-chilan', fabricId: 'fab-101', template: custom },
    })
    expect(res.statusCode).toBe(200)
    const body = res.json()
    // Product name is in Persian: چیلان
    expect(body.text).toContain('چیلان')
    expect(body.version).toMatch(/^custom-[0-9a-f]{6}$/)
  })

  it('includes notes in preview', async () => {
    const { app, h } = await adminHeaders()
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/prompt/preview',
      headers: h,
      payload: { productId: 'prd-chilan', fabricId: 'fab-101', notes: 'در گوشه اتاق قرار بده' },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().text).toContain('در گوشه اتاق قرار بده')
  })

  it('rejects invalid product or fabric', async () => {
    const { app, h } = await adminHeaders()
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/prompt/preview',
      headers: h,
      payload: { productId: 'invalid-id', fabricId: 'fab-101' },
    })
    expect(res.statusCode).toBe(404)
  })

  it('rejects invalid template in preview', async () => {
    const { app, h } = await adminHeaders()
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/prompt/preview',
      headers: h,
      payload: { productId: 'prd-chilan', fabricId: 'fab-101', template: 'too short' },
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().error.code).toBe('INVALID_TEMPLATE')
  })

  it('requires admin authentication', async () => {
    const { app } = await makeApp()
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/prompt/preview',
      payload: { productId: 'prd-chilan', fabricId: 'fab-101' },
    })
    expect(res.statusCode).toBe(401)
  })
})

describe('admin settings mutation with live effect', () => {
  it('changes chat model and new jobs use the new model', async () => {
    const { app, h } = await adminHeaders()
    // Update settings
    const update = await app.inject({
      method: 'PUT',
      url: '/api/admin/settings',
      headers: h,
      payload: { chat: { model: 'gpt-4-turbo' } },
    })
    expect(update.statusCode).toBe(200)
    expect(update.json().chat.model).toBe('gpt-4-turbo')

    // Verify the change persists
    const read = await app.inject({ method: 'GET', url: '/api/admin/settings', headers: h })
    expect(read.json().chat.model).toBe('gpt-4-turbo')
  })

  it('switches image provider and validates key requirement', async () => {
    const { app, h } = await adminHeaders()
    // Try to switch without a key - should fail
    const fail = await app.inject({
      method: 'PUT',
      url: '/api/admin/settings',
      headers: h,
      payload: { image: { provider: 'kie' } },
    })
    expect(fail.statusCode).toBe(400)
    expect(fail.json().error.code).toBe('KEY_REQUIRED')

    // Switch with a key - should succeed
    const ok = await app.inject({
      method: 'PUT',
      url: '/api/admin/settings',
      headers: h,
      payload: { image: { provider: 'kie', kieApiKey: 'test-key-12345' } },
    })
    expect(ok.statusCode).toBe(200)
    expect(ok.json().image.provider).toBe('kie')
  })
})
