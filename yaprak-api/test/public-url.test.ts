import { describe, expect, it } from 'vitest'
import { MockProvider } from '../src/generation/providers/mock'
import type { ImageProvider, ProviderRequest } from '../src/generation/providers/types'
import { makeApp, multipart, roomJpeg } from './helpers'

const CLIENT = { 'x-client-id': 'client-aaaaaaaa' }

describe('public image URLs', () => {
  it('hands the provider public URLs for the room and reference photos when PUBLIC_BASE_URL is set', async () => {
    let seen: ProviderRequest | undefined
    const provider: ImageProvider = { name: 'spy', generate: (req) => { seen = req; return new MockProvider(0).generate(req) } }
    const { app, jobs } = await makeApp({ provider, config: { PUBLIC_BASE_URL: 'https://api.example.test/' } })
    const m = multipart(await roomJpeg())
    const up = (await app.inject({ method: 'POST', url: '/api/uploads', payload: m.payload, headers: { ...m.headers, ...CLIENT } })).json()
    const job = (await app.inject({ method: 'POST', url: '/api/generations', headers: CLIENT, payload: { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-101' } })).json()
    await jobs.idle()
    expect(job.id).toBeTruthy()
    const urls = seen?.images.map((i) => i.url)
    expect(urls?.[0]).toBe(`https://api.example.test${up.url}`)
    expect(urls?.slice(1).every((u) => u?.startsWith('https://api.example.test/images/catalog/'))).toBe(true)
  })

  it('sends no URLs when the server is not public', async () => {
    let seen: ProviderRequest | undefined
    const provider: ImageProvider = { name: 'spy', generate: (req) => { seen = req; return new MockProvider(0).generate(req) } }
    const { app, jobs } = await makeApp({ provider })
    const m = multipart(await roomJpeg())
    const up = (await app.inject({ method: 'POST', url: '/api/uploads', payload: m.payload, headers: { ...m.headers, ...CLIENT } })).json()
    await app.inject({ method: 'POST', url: '/api/generations', headers: CLIENT, payload: { roomPhotoId: up.id, productId: 'prd-chilan', fabricId: 'fab-101' } })
    await jobs.idle()
    expect(seen?.images.every((i) => i.url === undefined)).toBe(true)
  })

  it('serves catalog images and refuses path tricks', async () => {
    const { app } = await makeApp()
    const ok = await app.inject('/images/catalog/chilan.jpg')
    expect(ok.statusCode).toBe(200)
    expect(ok.headers['content-type']).toBe('image/jpeg')
    expect((await app.inject('/images/..%2f..%2fpackage.json')).statusCode).toBe(404)
    expect((await app.inject('/images/catalog/chilan.txt')).statusCode).toBe(404)
  })
})
