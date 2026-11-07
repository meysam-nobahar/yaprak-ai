import { describe, expect, it } from 'vitest'
import { buildPrompt, DEFAULT_TEMPLATE, promptVersionFor, validateTemplate, PROMPT_VERSION } from '../src/generation/prompts'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp } from './helpers'

const product = { id: 'p1', name: 'میلانو', category: 'sofa' as const, seats: '', aiNotes: 'Chaise on the right.', images: [] }
const fabric = { id: 'f1', name: 'سبز', hex: '#556b3f', images: [], properties: { durability: 3, lightness: 2, warmth: 3 } }

async function admin() {
  const ctx = await makeApp()
  const token = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
  const h = { authorization: `Bearer ${token}` }
  return { ...ctx, h }
}

describe('prompt template', () => {
  it('default template fills every placeholder and keeps the built-in version', () => {
    const p = buildPrompt({ product, fabric, productImageCount: 1, fabricImageCount: 1, roomAnalysis: 'A bright room.' })
    expect(p.text).not.toMatch(/\{\{/)
    // photo-first: a written description that may disagree with the photo (the chaise side) is left out
    expect(p.text).not.toContain('Chaise on the right.')
    // the room's measurement is part of the built-in prompt: its scale plan keeps the size true
    expect(p.text).toContain('ROOM ANALYSIS')
    expect(p.version).toBe(PROMPT_VERSION)
    const edited = buildPrompt({ product, fabric, productImageCount: 1, fabricImageCount: 1, roomAnalysis: 'A bright room.' }, `${DEFAULT_TEMPLATE}\n\n{{model_details}}{{room_analysis}}`)
    expect(edited.text).toContain('Chaise on the right.')
    expect(edited.text).toContain('A bright room.')
  })

  it('validates required and unknown placeholders', () => {
    expect(validateTemplate(DEFAULT_TEMPLATE)).toBeNull()
    expect(validateTemplate('x'.repeat(300))).toContain('{{product_name}}')
    expect(validateTemplate(DEFAULT_TEMPLATE + ' {{nope}}')).toContain('ناشناخته')
  })

  it('uses a custom template and labels it with a short hash', () => {
    const custom = DEFAULT_TEMPLATE.replace('professional interior designer', 'senior Yaprak studio designer')
    const p = buildPrompt({ product, fabric, productImageCount: 0, fabricImageCount: 0 }, custom)
    expect(p.text).toContain('senior Yaprak studio')
    expect(p.version).toBe(promptVersionFor(custom))
    expect(p.version).toMatch(/^custom-[0-9a-f]{6}$/)
  })

  it('falls back to the default when a stored template is invalid', () => {
    const p = buildPrompt({ product, fabric, productImageCount: 0, fabricImageCount: 0 }, 'broken')
    expect(p.version).toBe(PROMPT_VERSION)
  })
})

describe('admin settings api', () => {
  it('requires an admin token and never returns secrets', async () => {
    const { app, h } = await admin()
    expect((await app.inject('/api/admin/settings')).statusCode).toBe(401)
    const res = await app.inject({ method: 'PUT', url: '/api/admin/settings', headers: h, payload: { openrouter: { apiKey: 'sk-or-secret_key_123456789' } } })
    expect(res.statusCode).toBe(200)
    expect(JSON.stringify(res.json())).not.toContain('sk-or-secret')
    expect(res.json().openrouter.key).toEqual({ configured: true, hint: '••••6789', source: 'admin' })
    const again = await app.inject({ method: 'GET', url: '/api/admin/settings', headers: h })
    expect(JSON.stringify(again.json())).not.toContain('sk-or-secret')
  })

  it('changes models and clears an override with null', async () => {
    const { app, h } = await admin()
    const put = (payload: object) => app.inject({ method: 'PUT', url: '/api/admin/settings', headers: h, payload })
    expect((await put({ openrouter: { imageModel: 'google/gemini-nano-banana-2.1' } })).json().openrouter.image.model).toBe('google/gemini-nano-banana-2.1')
    expect((await put({ openrouter: { imageModel: null } })).json().openrouter.image.model).toBe('google/gemini-nano-banana-2.1')
  })

  it('refuses the same model as its own fallback and an invalid prompt template', async () => {
    const { app, h } = await admin()
    const put = (payload: object) => app.inject({ method: 'PUT', url: '/api/admin/settings', headers: h, payload })
    expect((await put({ openrouter: { imageModel: 'google/gemini-nano-banana-2.1', imageFallbackModel: 'google/gemini-nano-banana-2.1' } })).json().error.code).toBe('SAME_MODEL')
    expect((await put({ promptTemplate: 'too short' })).json().error.code).toBe('INVALID_TEMPLATE')
  })

  it('saves a custom prompt, previews it, uses it for a job and can reset', async () => {
    const { app, h, db } = await admin()
    const custom = `${DEFAULT_TEMPLATE.replace('professional interior designer', 'designer at the Yaprak studio')}\n\n{{model_details}}`
    const save = await app.inject({ method: 'PUT', url: '/api/admin/settings', headers: h, payload: { promptTemplate: custom } })
    expect(save.json().prompt.isDefault).toBe(false)
    const prev = await app.inject({ method: 'POST', url: '/api/admin/prompt/preview', headers: h, payload: { productId: 'prd-chilan', fabricId: 'fab-8541' } })
    expect(prev.json().text).toContain('designer at the Yaprak studio')
    expect(prev.json().text).toContain('Straight three-seater')
    const unsaved = await app.inject({ method: 'POST', url: '/api/admin/prompt/preview', headers: h, payload: { productId: 'prd-chilan', fabricId: 'fab-8541', template: 'bad' } })
    expect(unsaved.statusCode).toBe(400)
    const reset = await app.inject({ method: 'PUT', url: '/api/admin/settings', headers: h, payload: { promptTemplate: null } })
    expect(reset.json().prompt.isDefault).toBe(true)
    expect(db.settings.get('main')?.promptTemplate).toBeUndefined()
  })
})
