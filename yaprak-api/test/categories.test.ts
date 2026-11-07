import { describe, expect, it } from 'vitest'
import { guessCategoryId, resolveGuidance, seedCategories } from '../src/catalog/categories'
import type { Category } from '../src/catalog/categories'
import { buildPrompt, DEFAULT_TEMPLATE } from '../src/generation/prompts'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp, multipart, roomJpeg } from './helpers'

const CLIENT = { 'x-client-id': 'client-aaaaaaaa' }

const fabric = { id: 'f', name: 'Olive', hex: '#6B7A3A', properties: { durability: 3 as const, lightness: 3 as const, warmth: 3 as const }, images: [] }
const product = (over: object = {}) => ({ id: 'p', name: 'Puff', category: 'sofa' as const, seats: '', images: [], ...over })
const base = { productImageCount: 0, fabricImageCount: 0 }

describe('layered category guidance', () => {
  it('adds up the briefs and avoid lists, and takes the rest from the nearest category that sets it', () => {
    const g = resolveGuidance(seedCategories, 'cat-pouf')!
    expect(g.path).toEqual(['مبلمان', 'پاف'])
    expect(g.brief).toContain('Upholstered living-room furniture') // from the parent
    expect(g.brief).toContain('small soft stool') // from the child
    expect(g.kind).toBe('pouf / ottoman')
    expect(g.existing).toBe('none')
    expect(g.typicalSize).toEqual({ width: 55, depth: 55, height: 42 })
    expect(g.avoid).toContain('replacing or removing the existing sofa')
    // a child that says nothing about the policy inherits the parent's
    const inheriting: Category[] = seedCategories.map((c) => (c.id === 'cat-three' ? { ...c, ai: { ...c.ai, existing: 'inherit' as const } } : c))
    expect(resolveGuidance(inheriting, 'cat-three')!.existing).toBe('sofas')
  })

  it('survives loops, missing parents and unknown ids', () => {
    const looped: Category[] = seedCategories.map((c) => (c.id === 'cat-furniture' ? { ...c, parentId: 'cat-pouf' } : c))
    expect(resolveGuidance(looped, 'cat-pouf')!.path.length).toBeLessThanOrEqual(2)
    expect(resolveGuidance(seedCategories, 'nope')).toBeUndefined()
    expect(resolveGuidance(seedCategories, null)).toBeUndefined()
  })

  it('changes the fingerprint when the guidance changes', () => {
    const a = resolveGuidance(seedCategories, 'cat-l')!
    const edited = seedCategories.map((c) => (c.id === 'cat-l' ? { ...c, ai: { ...c.ai, scale: 'Larger.' } } : c))
    expect(resolveGuidance(edited, 'cat-l')!.hash).not.toBe(a.hash)
    expect(resolveGuidance(seedCategories, 'cat-l')!.hash).toBe(a.hash)
  })

  it('guesses a first category for existing products', () => {
    expect(guessCategoryId({ id: 'x', collection: 'مبل ال‌شکل', tags: [], seats: '' })).toBe('cat-l')
    expect(guessCategoryId({ id: 'prd-elf', collection: 'مبل راحتی', tags: [], seats: '۲ نفره' })).toBe('cat-two')
    expect(guessCategoryId({ id: 'y', collection: 'مبل راحتی', tags: ['سه‌نفره'], seats: '۳ نفر' })).toBe('cat-three')
  })
})

const GUIDED = `${DEFAULT_TEMPLATE}\n\n{{category_block}}`

describe('the prompt follows the category', () => {
  it('says what the piece is, keeps other furniture for a pouf, and uses the typical size when the product has none', () => {
    const g = resolveGuidance(seedCategories, 'cat-pouf')!
    const text = buildPrompt({ ...base, product: product(), fabric, guidance: g }).text
    expect(text).toContain('Put the pouf / ottoman "Puff"')
    // the built-in template goes by the photos; the category's texts reach only an edited template that asks for them
    expect(text).not.toContain('CATEGORY GUIDANCE')
    const guided = buildPrompt({ ...base, product: product(), fabric, guidance: g }, GUIDED).text
    expect(guided).toContain('CATEGORY GUIDANCE (مبلمان > پاف)')
    expect(guided).toContain('Placement: In front of the main sofa as a footrest')
    expect(text).toContain('Existing furniture: keep everything that is already in the photo')
    expect(text).not.toContain('remove every sofa')
    expect(text).toContain('about 55 x 55 x 42 cm (typical for this kind)')
  })

  it('removes sofas for a sofa category, and only the same kind for an armchair', () => {
    const l = buildPrompt({ ...base, product: product({ name: 'Toya', dimensions: { width: 336, depth: 167, height: 85 } }), fabric, guidance: resolveGuidance(seedCategories, 'cat-l') }).text
    expect(l).toContain('remove every sofa, couch and loveseat')
    expect(l).toContain('about 336 x 167 x 85 cm')
    expect(l).not.toContain('typical for this kind')
    const single = buildPrompt({ ...base, product: product({ name: 'Chair' }), fabric, guidance: resolveGuidance(seedCategories, 'cat-single') }).text
    expect(single).toContain('remove only pieces of the same kind as the new one (single-seat armchair)')
  })

  it('fills {{width}} and friends inside category texts and drops unknown placeholders', () => {
    const cats: Category[] = seedCategories.map((c) => (c.id === 'cat-pouf' ? { ...c, ai: { ...c.ai, scale: 'About {{width}} cm wide, named {{product_name}} {{secret}}.' } } : c))
    const text = buildPrompt({ ...base, product: product({ name: 'Ball', dimensions: { width: 60, depth: 60, height: 40 } }), fabric, guidance: resolveGuidance(cats, 'cat-pouf') }, GUIDED).text
    expect(text).toContain('Scale: About 60 cm wide, named Ball .')
  })

  it('still works without a category, and adds the category block to a custom template that lacks the placeholder', () => {
    const none = buildPrompt({ ...base, product: product(), fabric }).text
    expect(none).toContain('Put the sofa "Puff"')
    expect(none).not.toContain('CATEGORY GUIDANCE')
    const custom = DEFAULT_TEMPLATE.replace('professional interior designer', 'Yaprak interior designer')
    const text = buildPrompt({ ...base, product: product(), fabric, guidance: resolveGuidance(seedCategories, 'cat-pouf') }, custom).text
    expect(text).toContain('CATEGORY GUIDANCE (مبلمان > پاف)')
  })
})

async function setup() {
  const ctx = await makeApp()
  const login = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json()
  const h = { authorization: `Bearer ${login.token}` }
  const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, headers: h, payload })
  return { ...ctx, call }
}

describe('categories api', () => {
  it('seeds the tree and puts every existing product in a category', async () => {
    const { db, call } = await setup()
    expect(db.categories.list().map((c) => c.name)).toEqual(expect.arrayContaining(['مبلمان', 'ست مبلمان', 'تک نفره', 'دو نفره', 'سه نفره', 'مبل ال', 'مبل تختخواب‌شو', 'مبلمان کودک', 'پاف']))
    expect(db.products.list().every((p) => Boolean(p.categoryId))).toBe(true)
    const list = (await call('GET', '/api/admin/categories')).json() as { id: string; productCount: number }[]
    expect(list.find((c) => c.id === 'cat-l')!.productCount).toBeGreaterThan(0)
  })

  it('shows customers only active categories with their product counts, never the AI texts', async () => {
    const { app, call } = await setup()
    await call('PUT', '/api/admin/categories/cat-pouf', { name: 'پاف', parentId: 'cat-furniture', status: 'hidden', ai: { kind: 'pouf' } })
    const pub = (await app.inject('/api/catalog/categories')).json() as { id: string; productCount: number; image: string | null }[]
    expect(pub.some((c) => c.id === 'cat-pouf')).toBe(false)
    expect(pub.find((c) => c.id === 'cat-l')).toMatchObject({ productCount: expect.any(Number) })
    expect(pub.find((c) => c.id === 'cat-l')!.image).toBeTruthy()
    expect(JSON.stringify(pub)).not.toContain('placement')
  })

  it('validates: parents, loops, duplicates, and refuses to delete what is in use', async () => {
    const { call, db } = await setup()
    const created = await call('POST', '/api/admin/categories', { name: 'مبل راحتی', parentId: 'cat-furniture', ai: { kind: 'recliner', existing: 'same-type', placement: 'Near the TV.' } })
    expect(created.statusCode).toBe(201)
    const id = created.json().id as string
    expect((await call('POST', '/api/admin/categories', { name: 'مبل راحتی', parentId: 'cat-furniture' })).statusCode).toBe(409)
    expect((await call('POST', '/api/admin/categories', { name: 'یتیم', parentId: 'cat-missing' })).statusCode).toBe(400)
    expect((await call('PUT', '/api/admin/categories/cat-furniture', { name: 'مبلمان', parentId: id })).statusCode).toBe(400)
    expect((await call('DELETE', '/api/admin/categories/cat-furniture')).statusCode).toBe(409) // has children
    expect((await call('DELETE', '/api/admin/categories/cat-l')).statusCode).toBe(409) // has products
    expect((await call('DELETE', `/api/admin/categories/${id}`)).statusCode).toBe(204)
    expect(db.categories.get(id)).toBeUndefined()
  })

  it('reorders siblings and validates a product category', async () => {
    const { call, db } = await setup()
    const order = ['cat-pouf', 'cat-kids', 'cat-l']
    await call('POST', '/api/admin/categories/reorder', { ids: order })
    expect(order.map((id) => db.categories.get(id)!.order)).toEqual([0, 1, 2])
    const p = db.products.list()[0]
    const bad = await call('PUT', `/api/admin/products/${p.id}`, { ...p, categoryId: 'cat-nope' })
    expect(bad.statusCode).toBe(400)
    const ok = await call('PUT', `/api/admin/products/${p.id}`, { ...p, categoryId: 'cat-pouf' })
    expect(ok.json().categoryId).toBe('cat-pouf')
  })

  it('previews the final prompt for a category and freezes the guidance into the job', async () => {
    const { app, call, db, jobs } = await setup()
    const prod = db.products.list().find((p) => p.id === 'prd-chilan')!
    const preview = (await call('POST', '/api/admin/prompt/preview', { productId: prod.id, fabricId: 'fab-8543', categoryId: 'cat-pouf' })).json()
    expect(preview.text).toContain('Put the pouf / ottoman')
    expect(preview.text).toContain('keep everything that is already in the photo')

    await call('PUT', '/api/admin/categories/cat-three', { name: 'سه نفره', parentId: 'cat-furniture', ai: { kind: 'three-seat sofa', existing: 'sofas', scale: 'Edited scale text.' } })
    const up = multipart(await roomJpeg())
    const room = (await app.inject({ method: 'POST', url: '/api/uploads', headers: { ...CLIENT, ...up.headers }, payload: up.payload })).json()
    const gen = (await app.inject({ method: 'POST', url: '/api/generations', headers: CLIENT, payload: { roomPhotoId: room.id, productId: 'prd-chilan', fabricId: 'fab-8543' } })).json()
    await jobs.idle()
    const job = db.generations.get(gen.id)!
    expect(job.snapshot.guidance).toMatchObject({ categoryId: 'cat-three', scale: 'Edited scale text.' })
    expect(job.result?.guidanceHash).toBe(job.snapshot.guidance?.hash)
  })
})
