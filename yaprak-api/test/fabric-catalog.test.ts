import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { createDb } from '../src/db/store'
import { FABRIC_CATALOG_VERSION, seedCatalogIfEmpty, seedCollections, seedFabrics } from '../src/db/seed'

const stamp = new Date().toISOString()
const old = { name: 'پارچهٔ قدیمی', hex: '#112233', textures: [] as string[], properties: { durability: 3, lightness: 3, warmth: 3 }, createdAt: stamp, updatedAt: stamp }

describe('fabric catalog', () => {
  it('comes from the supplier folders: code, name and shade, one flat photo that exists on disk', () => {
    expect(seedFabrics).toHaveLength(67)
    const madeline = seedFabrics.find((f) => f.code === '8541')!
    expect(madeline).toMatchObject({ id: 'fab-8541', name: 'مدلین ۸۰۶', textures: ['/images/fabrics/8541/1.jpg'], texture: '/images/fabrics/8541/1.jpg' })
    expect(seedFabrics.find((f) => f.code === '8780')!.name).toBe('کالیته ساده آبشاری ونکوور')
    expect(new Set(seedFabrics.map((f) => f.id)).size).toBe(67)
    const ids = new Set(seedCollections.map((c) => c.id))
    for (const f of seedFabrics) {
      expect(ids.has(f.collectionId)).toBe(true)
      expect(f.hex).toMatch(/^#[0-9a-f]{6}$/)
      expect(f.textures).toHaveLength(1)
      expect(existsSync(path.resolve(__dirname, '../../yaprak-studio/public', f.textures[0]!.slice(1)))).toBe(true)
    }
  })

  it('replaces every old fabric and collection exactly once, then leaves the team\'s changes alone', async () => {
    const db = await createDb()
    db.collections.upsert({ id: 'col-old', name: 'قدیمی', createdAt: stamp })
    db.fabrics.upsert({ id: 'fab-101', code: 'YF-101', collectionId: 'col-old', ...old })
    db.settings.upsert({ id: 'main', updatedAt: stamp, auth: { freeGenerations: 5 } })
    seedCatalogIfEmpty(db)

    expect(db.fabrics.get('fab-101')).toBeUndefined()
    expect(db.collections.get('col-old')).toBeUndefined()
    expect(db.fabrics.size).toBe(67)
    expect(db.collections.size).toBe(seedCollections.length)
    // other settings survive and the version is remembered
    expect(db.settings.get('main')).toMatchObject({ fabricCatalog: FABRIC_CATALOG_VERSION, auth: { freeGenerations: 5 } })

    // the team deletes one and adds one; a restart changes nothing
    db.fabrics.remove('fab-8541')
    db.fabrics.upsert({ id: 'fab-mine', code: 'MINE-1', collectionId: seedCollections[0]!.id, ...old })
    seedCatalogIfEmpty(db)
    expect(db.fabrics.get('fab-8541')).toBeUndefined()
    expect(db.fabrics.get('fab-mine')).toBeDefined()
    expect(db.fabrics.size).toBe(67)
  })

  it('drops removed fabrics from the products that listed them', async () => {
    const db = await createDb()
    seedCatalogIfEmpty(db)
    const p = db.products.list()[0]!
    db.products.upsert({ ...p, compatibleFabrics: ['fab-8541', 'fab-gone'] })
    db.settings.upsert({ ...db.settings.get('main')!, fabricCatalog: 'older' })
    seedCatalogIfEmpty(db)
    expect(db.products.get(p.id)!.compatibleFabrics).toEqual(['fab-8541'])
  })
})
