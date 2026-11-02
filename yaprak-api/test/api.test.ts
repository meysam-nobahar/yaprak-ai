import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { ProviderError } from '../src/generation/providers/types'
import type { ImageProvider, ProviderRequest } from '../src/generation/providers/types'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp, multipart, roomJpeg } from './helpers'

const CLIENT = { 'x-client-id': 'client-aaaaaaaa' }

async function upload(app: Awaited<ReturnType<typeof makeApp>>['app'], client = CLIENT, file?: Buffer, name = 'room.jpg', mime = 'image/jpeg') {
  const m = multipart(file ?? (await roomJpeg()), name, mime)
  return app.inject({ method: 'POST', url: '/api/uploads', payload: m.payload, headers: { ...m.headers, ...client } })
}

const gen = (app: Awaited<ReturnType<typeof makeApp>>['app'], body: object, headers: Record<string, string> = CLIENT) =>
  app.inject({ method: 'POST', url: '/api/generations', payload: body, headers })

describe('health + catalog', () => {
  it('reports the provider and serves only active products', async () => {
    const { app, db } = await makeApp()
    expect((await app.inject('/api/health')).json()).toMatchObject({ ok: true, ai: 'offline' })
    const p = db.products.get('prd-elf')!
    db.products.upsert({ ...p, status: 'draft' })
    const list = (await app.inject('/api/catalog/products')).json() as { id: string }[]
    expect(list.map((x) => x.id)).not.toContain('prd-elf')
    expect(list.length).toBe(15)
  })
})

describe('uploads', () => {
  it('stores a normalised JPEG and hides the client id', async () => {
    const { app } = await makeApp()
    const res = await upload(app, CLIENT, await roomJpeg(3000, 2000))
    expect(res.statusCode).toBe(201)
    const body = res.json()
    expect(body.mime).toBe('image/jpeg')
    expect(Math.max(body.width, body.height)).toBeLessThanOrEqual(2048)
    expect(body.clientId).toBeUndefined()
    const file = await app.inject(body.url)
    expect(file.statusCode).toBe(200)
    expect(file.headers['content-type']).toBe('image/jpeg')
  })

  it('rejects non-images even with an image content-type', async () => {
    const { app } = await makeApp()
    const res = await upload(app, CLIENT, Buffer.from('not an image at all'), 'x.jpg', 'image/jpeg')
    expect(res.statusCode).toBe(400)
    expect(res.json().error.code).toBe('INVALID_IMAGE')
  })

  it('rejects unsupported formats and tiny images', async () => {
    const { app } = await makeApp()
    const gif = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#fff' } }).gif().toBuffer()
    expect((await upload(app, CLIENT, gif, 'a.gif', 'image/gif')).json().error.code).toBe('UNSUPPORTED_TYPE')
    expect((await upload(app, CLIENT, await roomJpeg(60, 60))).json().error.code).toBe('IMAGE_TOO_SMALL')
  })

  it('requires a client id', async () => {
    const { app } = await makeApp()
    const res = await upload(app, {} as typeof CLIENT)
    expect(res.statusCode).toBe(400)
    expect(res.json().error.code).toBe('CLIENT_ID_REQUIRED')
  })

  it('strips EXIF metadata', async () => {
    const { app } = await makeApp()
    const withExif = await sharp(await roomJpeg()).withMetadata({ exif: { IFD0: { Copyright: 'secret-owner' } } }).jpeg().toBuffer()
    const body = (await upload(app, CLIENT, withExif)).json()
    const stored = Buffer.from((await app.inject(body.url)).rawPayload)
    expect((await sharp(stored).metadata()).exif).toBeUndefined()
  })
})

describe('generation flow', () => {
  it('uploads, generates and returns a result image', async () => {
    const { app, jobs } = await makeApp()
    const up = (await upload(app)).json()
    const res = await gen(app, { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8543', notes: 'مبل زیر پنجره', profile: { type: 'living-room' } })
    expect(res.statusCode).toBe(202)
    const job = res.json()
    expect(job.status).toBe('queued')
    expect(job.clientId).toBeUndefined()

    await jobs.idle()
    const done = (await app.inject({ method: 'GET', url: `/api/generations/${job.id}`, headers: CLIENT })).json()
    expect(done.status).toBe('succeeded')
    expect(done.progress).toBe(100)
    expect(done.result.promptVersion).toBe('v2.2.0')
    expect(done.result.model).toBe('mock-compositor')
    const img = await app.inject(done.result.imageUrl)
    expect(img.statusCode).toBe(200)
    const meta = await sharp(Buffer.from(img.rawPayload)).metadata()
    expect(meta.width).toBe(up.width)
    expect(meta.height).toBe(up.height)
  })

  it('works for a product without dimensions or reference photos', async () => {
    const { app, jobs, db } = await makeApp()
    const now = new Date().toISOString()
    db.products.upsert({ id: 'prd-bare', name: 'مبل ساده', sku: 'SF-1111', category: 'sofa', collection: 'x', description: '', seats: '', aiNotes: '', compatibleFabrics: [], tags: [], status: 'active', images: [], referenceImages: [], createdAt: now, updatedAt: now })
    const up = (await upload(app)).json()
    const job = (await gen(app, { roomPhotoId: up.id, productId: 'prd-bare', fabricId: 'fab-8541' })).json()
    await jobs.idle()
    expect((await app.inject({ method: 'GET', url: `/api/generations/${job.id}`, headers: CLIENT })).json().status).toBe('succeeded')
  })

  it('is idempotent per Idempotency-Key', async () => {
    const { app, jobs } = await makeApp()
    const up = (await upload(app)).json()
    const body = { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8541' }
    const a = (await gen(app, body, { ...CLIENT, 'idempotency-key': 'k1' })).json()
    const b = (await gen(app, body, { ...CLIENT, 'idempotency-key': 'k1' })).json()
    await jobs.idle()
    expect(b.id).toBe(a.id)
  })

  it('validates references and ownership', async () => {
    const { app } = await makeApp()
    const up = (await upload(app)).json()
    expect((await gen(app, { roomPhotoId: 'nope', productId: 'prd-chilan', fabricId: 'fab-8541' })).json().error.code).toBe('ROOM_PHOTO_NOT_FOUND')
    expect((await gen(app, { roomPhotoId: up.id, productId: 'nope', fabricId: 'fab-8541' })).json().error.code).toBe('PRODUCT_NOT_FOUND')
    expect((await gen(app, { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'nope' })).json().error.code).toBe('FABRIC_NOT_FOUND')
    expect((await gen(app, { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8541' }, { 'x-client-id': 'client-bbbbbbbb' })).json().error.code).toBe('ROOM_PHOTO_NOT_FOUND')
    expect((await gen(app, { productId: 'prd-chilan' })).statusCode).toBe(400)
  })

  it('refuses a fabric that is not compatible with the product', async () => {
    const { app, db } = await makeApp()
    db.products.upsert({ ...db.products.get('prd-chilan')!, compatibleFabrics: ['fab-8541'] })
    const up = (await upload(app)).json()
    expect((await gen(app, { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8543' })).json().error.code).toBe('FABRIC_NOT_COMPATIBLE')
  })

  it('hides another client\'s job', async () => {
    const { app, jobs } = await makeApp()
    const up = (await upload(app)).json()
    const job = (await gen(app, { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8541' })).json()
    await jobs.idle()
    const other = await app.inject({ method: 'GET', url: `/api/generations/${job.id}`, headers: { 'x-client-id': 'client-bbbbbbbb' } })
    expect(other.statusCode).toBe(404)
  })

  it('enforces the daily cap per client', async () => {
    const { app, jobs } = await makeApp({ config: { DAILY_GENERATIONS_PER_CLIENT: '2' } })
    const up = (await upload(app)).json()
    const body = { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8541' }
    expect((await gen(app, body)).statusCode).toBe(202)
    expect((await gen(app, body)).statusCode).toBe(202)
    const third = await gen(app, body)
    expect(third.statusCode).toBe(429)
    expect(third.json().error.code).toBe('RATE_LIMITED')
    await jobs.idle()
  })
})

class FlakyProvider implements ImageProvider {
  readonly name = 'flaky'
  calls = 0
  constructor(private readonly fail: ProviderError[], private readonly image: Buffer) {}
  async generate(_req: ProviderRequest) {
    this.calls++
    const err = this.fail.shift()
    if (err) throw err
    return { image: this.image, mime: 'image/jpeg', model: 'flaky-1' }
  }
}

describe('provider failures', () => {
  it('retries a retryable error and then succeeds', async () => {
    const provider = new FlakyProvider([new ProviderError('RATE_LIMIT', '429')], await roomJpeg(1024, 683))
    const { app, jobs } = await makeApp({ provider })
    const up = (await upload(app)).json()
    const job = (await gen(app, { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8541' })).json()
    await jobs.idle()
    const done = (await app.inject({ method: 'GET', url: `/api/generations/${job.id}`, headers: CLIENT })).json()
    expect(done.status).toBe('succeeded')
    expect(done.attempts).toBe(2)
    expect(provider.calls).toBe(2)
  })

  it('fails with a customer-safe message after the attempts run out', async () => {
    const provider = new FlakyProvider([new ProviderError('UNAVAILABLE', 'a'), new ProviderError('UNAVAILABLE', 'b')], await roomJpeg())
    const { app, jobs } = await makeApp({ provider })
    const up = (await upload(app)).json()
    const job = (await gen(app, { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8541' })).json()
    await jobs.idle()
    const done = (await app.inject({ method: 'GET', url: `/api/generations/${job.id}`, headers: CLIENT })).json()
    expect(done.status).toBe('failed')
    expect(done.error.code).toBe('UNAVAILABLE')
    expect(done.error.message).toContain('دوباره')
    expect(done.error.message).not.toContain('b')
  })

  it('logs each failed attempt for the team, keeps it from the customer, and tries the fallback model on the retry', async () => {
    const seen: (boolean | undefined)[] = []
    const fail = [new ProviderError('ROUTE', 'fetch failed: ECONNRESET'), new ProviderError('TIMEOUT', 'request timed out')]
    const provider: ImageProvider = { name: 'log', async generate(req) { seen.push(req.preferFallback); throw fail.shift()! } }
    const { app, jobs, db } = await makeApp({ provider })
    const up = (await upload(app)).json()
    const job = (await gen(app, { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8541' })).json()
    await jobs.idle()
    expect(seen).toEqual([false, true])
    const stored = db.generations.get(job.id)!
    expect(stored.attemptErrors?.map((e) => e.code)).toEqual(['ROUTE', 'TIMEOUT'])
    expect(stored.error?.detail).toContain('1: ROUTE (fetch failed: ECONNRESET)')
    const pub = (await app.inject({ method: 'GET', url: `/api/generations/${job.id}`, headers: CLIENT })).json()
    expect(pub.attemptErrors).toBeUndefined()
    expect(pub.error).toEqual({ code: 'TIMEOUT', message: expect.any(String) })
  })

  it('stops retrying when the time budget would run out, so the customer hears the end before their page gives up', async () => {
    const provider = new FlakyProvider([new ProviderError('UNAVAILABLE', 'a'), new ProviderError('UNAVAILABLE', 'b')], await roomJpeg())
    // a budget below one attempt's minimum: no second attempt
    const { app, jobs } = await makeApp({ provider, config: { GENERATION_BUDGET_MS: '20000' } })
    const up = (await upload(app)).json()
    const job = (await gen(app, { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8541' })).json()
    await jobs.idle()
    const done = (await app.inject({ method: 'GET', url: `/api/generations/${job.id}`, headers: CLIENT })).json()
    expect(done.status).toBe('failed')
    expect(provider.calls).toBe(1)
  })

  it('does not retry a safety block', async () => {
    const provider = new FlakyProvider([new ProviderError('SAFETY_BLOCKED', 'blocked')], await roomJpeg())
    const { app, jobs } = await makeApp({ provider })
    const up = (await upload(app)).json()
    const job = (await gen(app, { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8541' })).json()
    await jobs.idle()
    const done = (await app.inject({ method: 'GET', url: `/api/generations/${job.id}`, headers: CLIENT })).json()
    expect(done.status).toBe('failed')
    expect(done.error.code).toBe('SAFETY_BLOCKED')
    expect(provider.calls).toBe(1)
  })

  it('fails when the model returns garbage instead of an image', async () => {
    const provider = new FlakyProvider([], Buffer.from('definitely not an image'))
    const { app, jobs } = await makeApp({ provider })
    const up = (await upload(app)).json()
    const job = (await gen(app, { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8541' })).json()
    await jobs.idle()
    expect((await app.inject({ method: 'GET', url: `/api/generations/${job.id}`, headers: CLIENT })).json().error.code).toBe('NO_IMAGE')
  })

  it('sends the room first, then product, then fabric images to the provider', async () => {
    let seen: ProviderRequest | undefined
    const provider: ImageProvider = { name: 'spy', async generate(req) { seen = req; return { image: await roomJpeg(1024, 683), mime: 'image/jpeg', model: 'spy' } } }
    const { app, jobs } = await makeApp({ provider })
    const up = (await upload(app)).json()
    await gen(app, { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-8543' })
    await jobs.idle()
    expect(seen?.images[0].role).toBe('room')
    const roles = seen?.images.map((i) => i.role) ?? []
    expect(roles[0]).toBe('room')
    expect(roles.at(-1)).toBe('fabric')
    expect(roles.slice(1, -1).every((r) => r === 'product')).toBe(true)
    expect(seen?.prompt).toContain('Image 1')
  })
})

describe('admin', () => {
  const login = async (app: Awaited<ReturnType<typeof makeApp>>['app']) =>
    (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string

  it('rejects wrong credentials and anonymous access', async () => {
    const { app } = await makeApp()
    const bad = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: 'wrong-wrong' } })
    expect(bad.statusCode).toBe(401)
    expect((await app.inject('/api/admin/products')).statusCode).toBe(401)
    expect((await app.inject({ method: 'GET', url: '/api/admin/products', headers: { authorization: 'Bearer nope' } })).statusCode).toBe(401)
  })

  it('creates a product with only a name: auto SKU, no dimensions', async () => {
    const { app } = await makeApp()
    const token = await login(app)
    const res = await app.inject({ method: 'POST', url: '/api/admin/products', headers: { authorization: `Bearer ${token}` }, payload: { name: 'مبل بدون ابعاد', category: 'sofa', collection: 'x', status: 'draft' } })
    expect(res.statusCode).toBe(201)
    const p = res.json()
    expect(p.sku).toMatch(/^SF-\d{4}$/)
    expect(p.dimensions).toBeUndefined()
    expect(p.tags).toEqual([])
  })

  it('rejects a duplicate SKU with 409 and supports free-form tags', async () => {
    const { app } = await makeApp()
    const token = await login(app)
    const headers = { authorization: `Bearer ${token}` }
    const body = { name: 'مبل جدید', category: 'sofa', collection: 'x', status: 'draft', sku: 'YP-CHILAN' }
    expect((await app.inject({ method: 'POST', url: '/api/admin/products', headers, payload: body })).statusCode).toBe(409)
    const ok = await app.inject({ method: 'POST', url: '/api/admin/products', headers, payload: { ...body, sku: 'new-1', tags: ['قابل‌حمل در آسانسور', 'دونفره'] } })
    expect(ok.json().tags).toEqual(['قابل‌حمل در آسانسور', 'دونفره'])
  })

  it('manages fabrics and collections and keeps references consistent', async () => {
    const { app, db } = await makeApp()
    const token = await login(app)
    const headers = { authorization: `Bearer ${token}` }
    const col = (await app.inject({ method: 'POST', url: '/api/admin/collections', headers, payload: { name: 'کلکسیون جدید' } })).json()
    const fab = (await app.inject({ method: 'POST', url: '/api/admin/fabrics', headers, payload: { name: 'پارچه تست', hex: '#aabbcc', collectionId: col.id, textures: ['/images/fabrics/8541/1.jpg'], properties: { durability: 3, lightness: 3, warmth: 3 } } })).json()
    expect(fab.code).toMatch(/^YF-\d{3}$/)
    expect(fab.texture).toBe('/images/fabrics/8541/1.jpg')
    expect((await app.inject({ method: 'POST', url: '/api/admin/fabrics', headers, payload: { name: 'بد', hex: 'red', properties: { durability: 3, lightness: 3, warmth: 3 } } })).statusCode).toBe(400)

    const del = (await app.inject({ method: 'DELETE', url: `/api/admin/collections/${col.id}`, headers })).json()
    expect(del.movedFabrics).toBe(1)
    expect(db.fabrics.get(fab.id)?.collectionId).toBe('')

    db.products.upsert({ ...db.products.get('prd-chilan')!, compatibleFabrics: [fab.id, 'fab-8541'] })
    expect((await app.inject({ method: 'DELETE', url: `/api/admin/fabrics/${fab.id}`, headers })).statusCode).toBe(204)
    expect(db.products.get('prd-chilan')?.compatibleFabrics).toEqual(['fab-8541'])
  })

  it('accepts catalog uploads for admins only', async () => {
    const { app } = await makeApp()
    const m = multipart(await roomJpeg())
    expect((await app.inject({ method: 'POST', url: '/api/admin/uploads', payload: m.payload, headers: m.headers })).statusCode).toBe(401)
    const token = await login(app)
    const res = await app.inject({ method: 'POST', url: '/api/admin/uploads', payload: m.payload, headers: { ...m.headers, authorization: `Bearer ${token}` } })
    expect(res.statusCode).toBe(201)
    expect(res.json().url).toMatch(/^\/files\/catalog\//)
  })
})

describe('serving the website from the API (single-container deploy)', () => {
  it('serves files, falls back to index.html for app routes and keeps API 404s as JSON', async () => {
    const { mkdtempSync, writeFileSync, mkdirSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const dir = mkdtempSync(join(tmpdir(), 'web-'))
    writeFileSync(join(dir, 'index.html'), '<html>app</html>')
    mkdirSync(join(dir, 'assets'))
    writeFileSync(join(dir, 'assets', 'a.js'), 'x=1')
    const { app } = await makeApp({ config: { WEB_DIR: dir } })
    const home = await app.inject('/')
    expect(home.body).toContain('app')
    // a new release must reach phones at once: the page is revalidated, hashed build files are kept for a year
    expect(home.headers['cache-control']).toBe('no-cache')
    const asset = await app.inject('/assets/a.js')
    expect(asset.body).toBe('x=1')
    expect(asset.headers['cache-control']).toContain('immutable')
    expect((await app.inject('/admin/settings')).body).toContain('app')
    const missingApi = await app.inject('/api/nope')
    expect(missingApi.statusCode).toBe(404)
    expect(missingApi.json().error.code).toBe('NOT_FOUND')
    expect((await app.inject('/images/does-not-exist.jpg')).statusCode).toBe(404)
  })
})

describe('rate limiting', () => {
  it('answers 429 with a clear message, not a server error', async () => {
    const { app } = await makeApp()
    const attempt = () => app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'nobody@x.ir', password: 'wrong-password' } })
    for (let i = 0; i < 8; i++) expect((await attempt()).statusCode).toBe(401)
    const blocked = await attempt()
    expect(blocked.statusCode).toBe(429)
    expect(blocked.json().error).toMatchObject({ code: 'RATE_LIMITED', message: expect.stringContaining('زیاد') })
  })
})
