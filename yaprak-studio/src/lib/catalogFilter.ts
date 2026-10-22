import type { Fabric, FabricCollection, Product } from '@/types/models'

/** The colour groups a customer can pick from. Few and broad on purpose: most of the cloth is beige or brown. */
export type ColorFamily = 'light' | 'beige' | 'brown' | 'gray' | 'dark' | 'cool' | 'warm'

export const COLOR_FAMILIES: { id: ColorFamily; label: string; swatch: string }[] = [
  { id: 'light', label: 'سفید و کرم', swatch: '#EFEAE0' },
  { id: 'beige', label: 'بژ و شنی', swatch: '#C9B9A0' },
  { id: 'brown', label: 'قهوه‌ای', swatch: '#7A5A3F' },
  { id: 'gray', label: 'خاکستری', swatch: '#9A9A96' },
  { id: 'dark', label: 'زغالی و مشکی', swatch: '#34363A' },
  { id: 'cool', label: 'سبز و آبی', swatch: '#5C7466' },
  { id: 'warm', label: 'قرمز، خردلی و صورتی', swatch: '#B9533F' },
]

/** Which colour group a fabric belongs to, from its average colour. */
export function colorFamily(hex: string): ColorFamily {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0'), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  if (s < 0.1) return l > 0.8 ? 'light' : l < 0.28 ? 'dark' : 'gray'
  if (l > 0.84 && s < 0.6) return 'light'
  let h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h *= 60
  if (l < 0.18) return 'dark'
  if (h >= 15 && h < 50) return l >= 0.55 ? 'beige' : 'brown'
  if (h >= 70 && h < 260) return 'cool'
  return 'warm'
}

/** Lower-case, one kind of Persian letters and digits, no half-spaces: so «كتان», «کتان» and «کتان» all match. */
export function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[۰-۹]/g, (c) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
    .replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    .replace(/[‌‏‎]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const matches = (haystack: string[], query: string) => {
  const q = normalizeQuery(query)
  if (!q) return true
  const text = normalizeQuery(haystack.join(' '))
  return q.split(' ').every((word) => text.includes(word))
}

export interface FabricFilter {
  query: string
  /** '' = every collection. */
  collectionId: string
  /** '' = every colour. */
  family: ColorFamily | ''
}

export const EMPTY_FABRIC_FILTER: FabricFilter = { query: '', collectionId: '', family: '' }
export const isFabricFilterActive = (f: FabricFilter) => Boolean(f.query.trim() || f.collectionId || f.family)

export function filterFabrics(fabrics: Fabric[], collections: FabricCollection[], f: FabricFilter): Fabric[] {
  const nameOf = new Map(collections.map((c) => [c.id, c.name]))
  return fabrics.filter(
    (x) =>
      (!f.collectionId || x.collectionId === f.collectionId) &&
      (!f.family || colorFamily(x.hex) === f.family) &&
      matches([x.name, x.code, nameOf.get(x.collectionId) ?? ''], f.query)
  )
}

/** How many fabrics each colour group holds (groups with none are left out of the picker). */
export function familyCounts(fabrics: Fabric[]): Record<ColorFamily, number> {
  const out = Object.fromEntries(COLOR_FAMILIES.map((c) => [c.id, 0])) as Record<ColorFamily, number>
  for (const f of fabrics) out[colorFamily(f.hex)] += 1
  return out
}

export interface CollectionGroup {
  collection: FabricCollection
  fabrics: Fabric[]
}

/** Fabrics grouped under their collection, the biggest collection first; collections without fabrics are dropped. */
export function groupByCollection(fabrics: Fabric[], collections: FabricCollection[]): CollectionGroup[] {
  return collections
    .map((collection) => ({ collection, fabrics: fabrics.filter((f) => f.collectionId === collection.id) }))
    .filter((g) => g.fabrics.length > 0)
    .sort((a, b) => b.fabrics.length - a.fabrics.length)
}

const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
const colorDistance = (a: string, b: string) => Math.hypot(channel(a, 0) - channel(b, 0), channel(a, 1) - channel(b, 1), channel(a, 2) - channel(b, 2))

/** The fabrics closest in colour to this one (its own collection first), for «پارچه‌های مشابه». */
export function similarFabrics(fabric: Fabric, all: Fabric[], count = 6): Fabric[] {
  return all
    .filter((f) => f.id !== fabric.id)
    .map((f) => ({ f, d: colorDistance(f.hex, fabric.hex) - (f.collectionId === fabric.collectionId ? 25 : 0) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map((x) => x.f)
}

export function filterProducts(products: Product[], query: string, kindProductIds?: Set<string>): Product[] {
  return products.filter((p) => (!kindProductIds || kindProductIds.has(p.id)) && matches([p.name, p.sku, p.collection, p.seats, ...p.tags], query))
}
