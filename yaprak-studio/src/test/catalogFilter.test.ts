import { describe, expect, it } from 'vitest'
import data from '@/data/fabrics.json'
import { fabricThumb } from '@/lib/catalog'
import { colorFamily, COLOR_FAMILIES, EMPTY_FABRIC_FILTER, familyCounts, filterFabrics, groupByCollection, normalizeQuery, similarFabrics } from '@/lib/catalogFilter'
import type { Fabric, FabricCollection } from '@/types/models'

const now = new Date('2026-01-01')
const collections = data.collections.map((c) => ({ ...c, createdAt: now })) as FabricCollection[]
const fabrics = data.fabrics.map((f) => ({ ...f, texture: f.textures[0], createdAt: now, updatedAt: now })) as unknown as Fabric[]

describe('colour families', () => {
  it('sorts plain colours into broad groups', () => {
    expect(colorFamily('#f0ece2')).toBe('light')
    expect(colorFamily('#c8b9a2')).toBe('beige')
    expect(colorFamily('#6b4a33')).toBe('brown')
    expect(colorFamily('#9a9a96')).toBe('gray')
    expect(colorFamily('#2a2b2e')).toBe('dark')
    expect(colorFamily('#556b3f')).toBe('cool')
    expect(colorFamily('#2f4a5a')).toBe('cool')
    expect(colorFamily('#b9533f')).toBe('warm')
  })

  it('leaves no group empty-handed in the real catalog and puts every fabric in exactly one group', () => {
    const counts = familyCounts(fabrics)
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(fabrics.length)
    // the picker only offers groups that hold something
    expect(COLOR_FAMILIES.filter((c) => counts[c.id] > 0).length).toBeGreaterThanOrEqual(5)
  })
})

describe('searching and filtering fabrics', () => {
  it('reads Persian and Arabic letters and digits as the same, and ignores half-spaces', () => {
    expect(normalizeQuery('  مدلين ۸۰۶ ')).toBe('مدلین 806')
    expect(normalizeQuery('كتان‌ساده')).toBe('کتانساده')
  })

  it('finds a fabric by collection name, shade or code, in any digit style', () => {
    const f = (query: string) => filterFabrics(fabrics, collections, { ...EMPTY_FABRIC_FILTER, query })
    expect(f('مدلین').length).toBe(fabrics.filter((x) => x.collectionId === 'col-madeline').length)
    expect(f('۸۰۶').map((x) => x.id)).toContain('fab-8541')
    expect(f('8541').map((x) => x.id)).toEqual(['fab-8541'])
    expect(f('مدلین 806').map((x) => x.id)).toEqual(['fab-8541'])
    expect(f('چیزی که نیست')).toEqual([])
  })

  it('combines collection, colour and search', () => {
    const inMadeline = filterFabrics(fabrics, collections, { ...EMPTY_FABRIC_FILTER, collectionId: 'col-madeline' })
    expect(inMadeline.every((x) => x.collectionId === 'col-madeline')).toBe(true)
    const brownMadeline = filterFabrics(fabrics, collections, { query: '', collectionId: 'col-madeline', family: 'brown' })
    expect(brownMadeline.every((x) => colorFamily(x.hex) === 'brown')).toBe(true)
    expect(brownMadeline.length).toBeLessThanOrEqual(inMadeline.length)
  })

  it('groups by collection, biggest first, and finds look-alikes', () => {
    const groups = groupByCollection(fabrics, collections)
    expect(groups.map((g) => g.fabrics.length)).toEqual([...groups.map((g) => g.fabrics.length)].sort((a, b) => b - a))
    expect(groups.reduce((n, g) => n + g.fabrics.length, 0)).toBe(fabrics.length)
    const base = fabrics.find((x) => x.id === 'fab-8541')!
    const like = similarFabrics(base, fabrics, 4)
    expect(like).toHaveLength(4)
    expect(like.some((x) => x.id === base.id)).toBe(false)
  })
})

describe('fabric thumbnails', () => {
  it('uses the small picture for the supplier photos and the original for anything else', () => {
    expect(fabricThumb({ textures: ['/images/fabrics/8541/1.jpg'] })).toBe('/images/fabrics/8541/thumb.jpg')
    expect(fabricThumb({ textures: ['/files/abc.jpg'] })).toBe('/files/abc.jpg')
    expect(fabricThumb({ textures: [] })).toBeUndefined()
  })
})
