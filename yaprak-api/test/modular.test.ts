import { describe, expect, it } from 'vitest'
import { arrangementBlock, mirrorPieces, planBounds, planPieces, planSvg } from '../src/catalog/modular'
import type { Modular } from '../src/contracts'
import type { ImageProvider, ProviderRequest } from '../src/generation/providers/types'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp, multipart, roomJpeg } from './helpers'

const CLIENT = { 'x-client-id': 'client-modular-1' }

/** Goodman-like: an element with the arm on the left, a central element and a chaise with its arm on the right. */
const modular: Modular = {
  modules: [
    { id: 'arm-sx', code: 'GDM-ARM-214-SX', name: 'دسته‌دار چپ ۲۱۴', role: 'arm', hand: 'left', shape: 'rect', dimensions: { width: 214, depth: 110, height: 86 }, description: '', images: [], commercial: { price: 100_000_000, fabricMeters: 7 } },
    { id: 'central', code: 'GDM-C-134', name: 'وسط ۱۳۴', role: 'central', hand: null, shape: 'rect', dimensions: { width: 134, depth: 110, height: 86 }, description: '', images: [], commercial: { price: 60_000_000 } },
    { id: 'chaise-dx', code: 'GDM-CH-162-DX', name: 'شزلون راست', role: 'chaise', hand: 'right', shape: 'rect', dimensions: { width: 162, depth: 162, height: 86 }, description: '', images: [], commercial: { price: 90_000_000 } },
    { id: 'ottoman', code: 'GDM-O-108', name: 'پاف', role: 'ottoman', hand: null, shape: 'rect', dimensions: { width: 108, depth: 110, height: 40 }, description: '', images: [] },
  ],
  arrangements: [
    { id: 'g05', name: 'گودمن ۰۵', form: 'L', images: [], description: '', items: [
      { moduleId: 'arm-sx', x: 107, y: 55, rotation: 0 },
      { moduleId: 'central', x: 281, y: 55, rotation: 0 },
      { moduleId: 'chaise-dx', x: 429, y: 81, rotation: 0 },
    ] },
    { id: 'g02', name: 'گودمن ۰۲', form: 'L', images: [], description: '', items: [
      { moduleId: 'arm-sx', x: 107, y: 55, rotation: 0 },
      { moduleId: 'chaise-dx', x: 295, y: 81, rotation: 0 },
      { moduleId: 'ottoman', x: 80, y: 210, rotation: 0 },
    ] },
  ],
}

describe('modular plans', () => {
  it('measures an arrangement on the plan, and mirrors it with the arms on the other side', () => {
    const pieces = planPieces(modular, modular.arrangements[0])
    expect(planBounds(pieces)).toMatchObject({ width: 510, depth: 162, height: 86 })

    const turned = planPieces(modular, { ...modular.arrangements[0], items: [{ moduleId: 'central', x: 0, y: 0, rotation: 90 }] })
    expect(planBounds(turned)).toMatchObject({ width: 110, depth: 134 })

    const mirrored = mirrorPieces(pieces)
    expect(planBounds(mirrored)).toMatchObject({ width: 510, depth: 162 })
    expect(mirrored.find((p) => p.role === 'chaise')).toMatchObject({ hand: 'left', x: 81 })
    expect(mirrored.find((p) => p.role === 'arm')).toMatchObject({ hand: 'right', x: 403 })
  })

  it('draws the plan and names the modules left to right, loose ottomans last', () => {
    const pieces = planPieces(modular, modular.arrangements[1])
    expect(planSvg(pieces)).toMatch(/^<svg [^>]*width="768"/)
    const text = arrangementBlock({ id: 'g02', name: 'گودمن ۰۲', form: 'L', pieces }, pieces, 4)
    expect(text).toContain('one L-shaped modular sectional sofa made of 2 modules joined without gaps, about 376 x 162 cm overall (width x depth), 86 cm high, plus a loose ottoman.')
    expect(text).toContain('Image 4 is the floor plan of this arrangement seen from above')
    expect(text).toContain('1) element with one arm, arm on the left, 214 x 110 cm; 2) chaise longue, arm on the right, 162 x 162 cm.')
    expect(text).toContain('Loose in front: ottoman, 108 x 110 cm.')
    expect(arrangementBlock({ id: 'g02', name: 'x', form: 'L', pieces }, pieces, 0)).not.toContain('floor plan')
  })
})

async function setup(provider: ImageProvider) {
  const ctx = await makeApp({ provider })
  const token = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
  const auth = { authorization: `Bearer ${token}` }
  const sofa = ctx.db.products.get('prd-chilan')!
  const { id: _i, sku: _s, createdAt: _c, updatedAt: _u, ...rest } = sofa
  const saved = await ctx.app.inject({ method: 'PUT', url: `/api/admin/products/${sofa.id}`, headers: auth, payload: { ...rest, modular } })
  expect(saved.statusCode).toBe(200)
  const m = multipart(await roomJpeg())
  const room = (await ctx.app.inject({ method: 'POST', url: '/api/uploads', payload: m.payload, headers: { ...m.headers, ...CLIENT } })).json() as { id: string }
  const step = async (body: object) => {
    const res = await ctx.app.inject({ method: 'POST', url: '/api/generations', headers: CLIENT, payload: { roomPhotoId: room.id, productId: 'prd-chilan', fabricId: 'fab-8543', ...body } })
    if (res.statusCode !== 202) return { status: res.statusCode, error: res.json().error?.code as string }
    await ctx.jobs.idle()
    return { status: 202, job: (await ctx.app.inject({ method: 'GET', url: `/api/generations/${res.json().id}`, headers: CLIENT })).json() }
  }
  return { ...ctx, auth, step }
}

describe('a modular sofa in the customer app', () => {
  it('keeps module prices inside the panel and refuses an arrangement with a missing module', async () => {
    const seen: ProviderRequest[] = []
    const provider: ImageProvider = { name: 'spy', async generate(req) { seen.push(req); return { image: req.images[0].data, mime: 'image/jpeg', model: 'spy' } } }
    const { app, auth, db } = await setup(provider)
    const listed = (await app.inject({ method: 'GET', url: '/api/catalog/products' })).json() as { id: string; modular?: Modular }[]
    const sofa = listed.find((p) => p.id === 'prd-chilan')!
    expect(sofa.modular?.arrangements).toHaveLength(2)
    expect(sofa.modular?.modules[0]).not.toHaveProperty('commercial')
    expect(JSON.stringify(listed)).not.toContain('100000000')

    const { id: _i, sku: _s, createdAt: _c, updatedAt: _u, ...rest } = db.products.get('prd-chilan')!
    const broken = { ...modular, arrangements: [{ ...modular.arrangements[0], items: [{ moduleId: 'gone', x: 0, y: 0, rotation: 0 }] }] }
    const res = await app.inject({ method: 'PUT', url: '/api/admin/products/prd-chilan', headers: auth, payload: { ...rest, modular: broken } })
    expect(res.statusCode).toBe(400)
  })

  it('builds the chosen arrangement as one sofa: its true size, its plan as an image, mirrored on request, and keeps it for a new fabric', async () => {
    const seen: ProviderRequest[] = []
    const provider: ImageProvider = { name: 'spy', async generate(req) { seen.push(req); return { image: req.images[0].data, mime: 'image/jpeg', model: 'spy' } } }
    const { step, db } = await setup(provider)

    const placed = (await step({ arrangementId: 'g05', keepExisting: true, mirror: true })).job
    expect(placed.status).toBe('succeeded')
    expect(placed.product.name).toBe('چیلان · گودمن ۰۵')
    const req = seen[0]
    const plan = req.images.findIndex((i) => i.role === 'guide') + 1
    expect(plan).toBeGreaterThan(1)
    expect(req.prompt).toContain('L-shaped modular sectional sofa')
    expect(req.prompt).toContain('about 510 x 162 x 86 cm')
    expect(req.prompt).toContain(`Image ${plan} is the floor plan`)
    // mirrored: the chaise is now on the left, so it is named first
    expect(req.prompt).toContain('1) chaise longue, arm on the left, 162 x 162 cm')
    const job = db.generations.get(placed.id)!
    expect(job.snapshot.product.arrangement?.id).toBe('g05')
    expect(job.scene?.target?.mirror).toBe(true)

    // the default is the first arrangement; an unknown one is refused
    expect((await step({ keepExisting: true })).job.product.name).toBe('چیلان · گودمن ۰۵')
    expect((await step({ arrangementId: 'nope' })).error).toBe('ARRANGEMENT_NOT_FOUND')

    // a new fabric keeps the arrangement in the picture and needs no plan
    const before = seen.length
    const recovered = (await step({ action: 'fabric', parentJobId: placed.id, piece: 0, fabricId: 'fab-8541' })).job
    expect(recovered.status).toBe('succeeded')
    expect(recovered.scene.pieces[0].product.name).toBe('چیلان · گودمن ۰۵')
    expect(seen[before].images.some((i) => i.role === 'guide')).toBe(false)
  })
})
