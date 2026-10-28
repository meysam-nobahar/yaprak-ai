import { describe, expect, it } from 'vitest'
import { allocateStudioReferences, buildStudioPrompt, facing } from '../src/studio/prompt'
import { canAccess } from '../src/routes/permissions'
import { isGlb } from '../src/studio/routes'
import type { StudioJobInfo } from '../src/studio/types'
import { ADMIN_EMAIL, ADMIN_PASSWORD, makeApp, multipart, roomJpeg, signUp } from './helpers'
import type { MockSms } from '../src/sms/mock'

async function admin() {
  const ctx = await makeApp()
  const token = (await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).json().token as string
  const h = { authorization: `Bearer ${token}` }
  const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, headers: h, payload })
  const upload = async (file: Buffer) => {
    const m = multipart(file)
    return (await ctx.app.inject({ method: 'POST', url: '/api/admin/studio/uploads', payload: m.payload, headers: { ...m.headers, ...h } })).json() as { id: string; url: string; width: number; height: number }
  }
  return { ...ctx, h, call, upload }
}

function glb(bytes = 64): Buffer {
  const b = Buffer.alloc(bytes)
  b.writeUInt32LE(0x46546c67, 0)
  b.writeUInt32LE(2, 4)
  b.writeUInt32LE(bytes, 8)
  return b
}

const region = { x0: 0.2, y0: 0.5, x1: 0.6, y1: 0.85 }

describe('layout studio', () => {
  it('saves a scene on a room photo, renders it and files the result with the customer', async () => {
    const { app, sms, call, upload, jobs, db } = await admin()
    await signUp(app, sms as MockSms, '09123456789', 'سارا', 26)
    const customer = db.customers.list()[0]!
    const room = await upload(await roomJpeg(1200, 800))

    const created = await call('POST', '/api/admin/studio/scenes', {
      title: 'نشیمن سارا', customerId: customer.id, background: { kind: 'room', uploadId: room.id, url: 'ignored', width: 1, height: 1 },
      items: [
        { id: 'a', productId: 'prd-chilan', fabricId: 'fab-8543', x: -0.6, z: -3.2, rotation: 0 },
        { id: 'b', productId: 'prd-elf', fabricId: 'fab-8541', x: 1.4, z: -2.6, rotation: 40, mirror: true },
      ],
    })
    expect(created.statusCode).toBe(201)
    const scene = created.json()
    // the photo's real size comes from the server, not from the request
    expect(scene.background).toMatchObject({ kind: 'room', uploadId: room.id, url: room.url, width: 1200, height: 800 })
    expect(scene.customerName).toBe('سارا')

    const guide = await upload(await roomJpeg(1200, 800))
    const res = await call('POST', `/api/admin/studio/scenes/${scene.id}/renders`, {
      baseUploadId: room.id, guideUploadId: guide.id, saveToCustomer: true,
      items: [{ itemId: 'a', region, turn: 0, distance: 3.2 }, { itemId: 'b', region: { x0: 0.65, y0: 0.55, x1: 0.85, y1: 0.8 }, turn: -40, distance: 3 }],
    })
    expect(res.statusCode).toBe(202)
    await jobs.idle()

    const done = (await call('GET', `/api/admin/studio/renders/${res.json().id}`)).json()
    expect(done).toMatchObject({ status: 'succeeded', method: 'proxy', savedToCustomer: true })
    expect(done.imageUrl).toMatch(/^\/files\/generated\//)

    const job = db.generations.get(done.id)!
    expect(job.clientId).toBe(`staff-${customer.id}`)
    expect(job.studio?.pieces.map((p) => p.product.id)).toEqual(['prd-chilan', 'prd-elf'])
    // the customer's file in the CRM shows the render
    const file = (await call('GET', `/api/admin/crm/customers/${customer.id}`)).json()
    expect(file.previewList.some((p: { id: string }) => p.id === done.id)).toBe(true)

    const list = (await call('GET', '/api/admin/studio/scenes')).json()
    expect(list[0]).toMatchObject({ id: scene.id, items: 2, coverUrl: done.imageUrl })
  }, 30_000)

  it('renders on the empty stage, and a finished render can join a product gallery', async () => {
    const { call, upload, jobs, db } = await admin()
    const scene = (await call('POST', '/api/admin/studio/scenes', { title: 'استودیو', background: { kind: 'stage', tone: 'warm' }, method: 'mask', items: [{ id: 'a', productId: 'prd-lana', fabricId: 'fab-8543', x: 0, z: -3, rotation: 0 }] })).json()
    const base = await upload(await roomJpeg(1600, 1000))
    const guide = await upload(await roomJpeg(1600, 1000))
    const res = await call('POST', `/api/admin/studio/scenes/${scene.id}/renders`, { baseUploadId: base.id, guideUploadId: guide.id, items: [{ itemId: 'a', region, turn: 0, distance: 3 }] })
    expect(res.statusCode).toBe(202)
    await jobs.idle()
    const job = db.generations.get(res.json().id)!
    expect(job.status).toBe('succeeded')
    expect(job.studio).toMatchObject({ stage: 'warm', method: 'mask' })
    expect(job.studio?.pieces[0]?.color?.name).toBe('green')
    expect(job.clientId).toBe('staff-studio')

    const added = await call('POST', `/api/admin/studio/renders/${job.id}/to-product`, { productId: 'prd-lana' })
    expect(added.statusCode).toBe(200)
    expect(added.json().images).toContain(job.result!.imageUrl)
    // a second press does not add it twice
    const again = (await call('POST', `/api/admin/studio/renders/${job.id}/to-product`, { productId: 'prd-lana' })).json()
    expect(again.images.filter((u: string) => u === job.result!.imageUrl)).toHaveLength(1)
  }, 30_000)

  it('refuses a render whose base is not the scene photo, a scene with an unknown product, and filing without a customer', async () => {
    const { call, upload } = await admin()
    const room = await upload(await roomJpeg())
    const other = await upload(await roomJpeg())
    const bad = await call('POST', '/api/admin/studio/scenes', { title: 'x', background: { kind: 'room', uploadId: room.id, url: '', width: 1, height: 1 }, items: [{ id: 'a', productId: 'nope', x: 0, z: -3, rotation: 0 }] })
    expect(bad.statusCode).toBe(400)

    const scene = (await call('POST', '/api/admin/studio/scenes', { title: 'x', background: { kind: 'room', uploadId: room.id, url: '', width: 1, height: 1 }, items: [{ id: 'a', productId: 'prd-chilan', x: 0, z: -3, rotation: 0 }] })).json()
    const items = [{ itemId: 'a', region, turn: 0, distance: 3 }]
    expect((await call('POST', `/api/admin/studio/scenes/${scene.id}/renders`, { baseUploadId: other.id, guideUploadId: other.id, items })).statusCode).toBe(400)
    expect((await call('POST', `/api/admin/studio/scenes/${scene.id}/renders`, { baseUploadId: room.id, guideUploadId: other.id, items, saveToCustomer: true })).json().error.code).toBe('NO_CUSTOMER')
    expect((await call('POST', `/api/admin/studio/scenes/${scene.id}/renders`, { baseUploadId: room.id, guideUploadId: other.id, items: [{ ...items[0], itemId: 'zzz' }] })).json().error.code).toBe('ITEM_NOT_FOUND')
  })

  it('takes GLB models only, and a product keeps the model link', async () => {
    const { app, h, call } = await admin()
    expect(isGlb(glb())).toBe(true)
    expect(isGlb(Buffer.from('not a model at all'))).toBe(false)

    const m = multipart(glb(128), 'sofa.glb', 'model/gltf-binary')
    const up = await app.inject({ method: 'POST', url: '/api/admin/uploads/model', payload: m.payload, headers: { ...m.headers, ...h } })
    expect(up.statusCode).toBe(201)
    const url = up.json().url as string
    expect(url).toMatch(/^\/files\/models\/\w+\.glb$/)
    const file = await app.inject({ method: 'GET', url })
    expect(file.headers['content-type']).toBe('model/gltf-binary')

    const fake = multipart(await roomJpeg(), 'fake.glb', 'model/gltf-binary')
    expect((await app.inject({ method: 'POST', url: '/api/admin/uploads/model', payload: fake.payload, headers: { ...fake.headers, ...h } })).statusCode).toBe(400)

    const p = (await call('GET', '/api/admin/products')).json().find((x: { id: string }) => x.id === 'prd-chilan')
    const saved = await call('PUT', '/api/admin/products/prd-chilan', { ...p, model3d: { url } })
    expect(saved.statusCode).toBe(200)
    expect(saved.json().model3d).toEqual({ url })
    expect((await call('PUT', '/api/admin/products/prd-chilan', { ...p, model3d: { url: 'https://evil.example/x.glb' } })).statusCode).toBe(400)
  })

  it('lets a sales employee render, but only a manager put a render into the catalog or upload a model', () => {
    expect(canAccess('support', 'POST', '/api/admin/studio/scenes')).toBe(true)
    expect(canAccess('support', 'POST', '/api/admin/studio/scenes/s1/renders')).toBe(true)
    expect(canAccess('support', 'POST', '/api/admin/studio/renders/j1/to-product')).toBe(false)
    expect(canAccess('manager', 'POST', '/api/admin/studio/renders/j1/to-product')).toBe(true)
    expect(canAccess('support', 'POST', '/api/admin/uploads/model')).toBe(false)
  })
})

describe('studio prompt', () => {
  const piece = (over: Partial<StudioJobInfo['pieces'][number]> = {}): StudioJobInfo['pieces'][number] => ({
    product: { id: 'p', name: 'Chilan', category: 'sofa', seats: '3', images: ['/a.jpg', '/b.jpg', '/c.jpg', '/d.jpg'], dimensions: { width: 210, depth: 90, height: 75 } },
    fabric: { id: 'f', name: 'Linen', hex: '#a1b2c3', properties: { durability: 4, lightness: 4, warmth: 4 }, images: ['/f.jpg'] },
    region, turn: 0, distance: 3, mirror: false, ...over,
  })

  it('never asks for more photos than the model takes, and gives every piece one first', () => {
    const six = Array.from({ length: 6 }, () => piece())
    const share = allocateStudioReferences(six, 14)
    expect(share.reduce((a, s) => a + s.product + s.fabric, 0)).toBeLessThanOrEqual(12)
    expect(share.every((s) => s.product >= 1 && s.fabric === 1)).toBe(true)
    const one = allocateStudioReferences([piece()], 14)
    expect(one[0]).toEqual({ product: 3, fabric: 1 })
  })

  it('numbers the attached photos, names the colour of each silhouette and orders pieces front to back', () => {
    const info: StudioJobInfo = {
      sceneId: 's', method: 'mask', removeExisting: true, guideUrl: '/g.jpg',
      pieces: [piece({ color: { name: 'green', hex: '#00C853' }, distance: 4 }), piece({ color: { name: 'blue', hex: '#2962FF' }, fabric: undefined, distance: 2, turn: 90, mirror: true })],
    }
    const out = buildStudioPrompt({ info, counts: [{ product: 2, fabric: 1 }, { product: 1, fabric: 0 }] })
    expect(out.imageRoles).toEqual(['room', 'guide', 'product', 'product', 'fabric', 'product'])
    expect(out.text).toContain('Images 3-4: reference photos of piece 1')
    expect(out.text).toContain('Image 5: close-up of the fabric for piece 1')
    expect(out.text).toContain('Image 6: reference photos of piece 2')
    expect(out.text).toContain('the green silhouette spanning 20-60% from the left edge')
    expect(out.text).toContain('Front to back: piece 2, then piece 1')
    expect(out.text).toContain('mirror image of the reference')
    expect(out.text).toContain("its front pointing to the picture's left")
  })

  it('describes the stage instead of a room', () => {
    const out = buildStudioPrompt({ info: { sceneId: 's', method: 'proxy', stage: 'stone', removeExisting: false, guideUrl: '/g', pieces: [piece()] }, counts: [{ product: 1, fabric: 1 }] })
    expect(out.text).toContain('empty photo studio')
    expect(out.text).toContain('pale stone grey')
    expect(out.text).toContain('grey placeholder volumes')
  })

  it('words the turn of a piece', () => {
    expect(facing(0)).toBe('its front faces the camera')
    expect(facing(-45)).toContain("picture's right")
    expect(facing(180)).toContain('from behind')
  })
})
