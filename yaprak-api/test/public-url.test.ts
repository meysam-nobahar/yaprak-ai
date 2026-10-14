import { describe, expect, it } from 'vitest'
import { makeApp } from './helpers'

describe('catalog images', () => {
  it('serves catalog images and refuses path tricks', async () => {
    const { app } = await makeApp()
    const ok = await app.inject('/images/catalog/chilan.jpg')
    expect(ok.statusCode).toBe(200)
    expect(ok.headers['content-type']).toBe('image/jpeg')
    expect((await app.inject('/images/..%2f..%2fpackage.json')).statusCode).toBe(404)
    expect((await app.inject('/images/catalog/chilan.txt')).statusCode).toBe(404)
  })
})
