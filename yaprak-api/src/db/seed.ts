import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import type { Collection, Fabric, Product } from '../contracts'
import { guessCategoryId, seedCategories } from '../catalog/categories'
import type { Db } from './store'
import catalog from './catalog.json'

const NOW = '2026-01-01T00:00:00.000Z'

const base = { createdAt: NOW, updatedAt: NOW }

export const seedCollections: Collection[] = [
  { id: 'col-linen', name: 'کتان ساحلی', description: 'کتان‌های سبک و روشن با بافت طبیعی، مناسب نور زیاد.', createdAt: NOW },
  { id: 'col-velvet', name: 'مخمل شب', description: 'مخمل‌های پرکشش و عمیق برای فضاهای گرم و شبانه.', createdAt: NOW },
  { id: 'col-wool', name: 'بافت پشمی', description: 'بافت‌های نرم و پشمی با ظاهر دست‌باف.', createdAt: NOW },
]

type F = Pick<Fabric, 'id' | 'name' | 'code' | 'hex' | 'collectionId' | 'properties'> & Partial<Fabric>
const fabric = (f: F): Fabric => ({ textures: f.texture ? [f.texture] : [], ...base, ...f })

export const seedFabrics: Fabric[] = [
  fabric({ id: 'fab-101', name: 'کتان بستانی', code: 'YF-101', hex: '#B9B58B', collectionId: 'col-linen', properties: { durability: 3, lightness: 4, warmth: 3 } }),
  fabric({ id: 'fab-203', name: 'کتان ضدلک شیری', code: 'YF-203', hex: '#D9D3C4', collectionId: 'col-linen', properties: { durability: 4, lightness: 5, warmth: 4, antiStain: true, petFriendly: true } }),
  fabric({ id: 'fab-306', name: 'سبز زیتونی', code: 'YF-306', hex: '#556B3F', collectionId: 'col-velvet', texture: '/images/fabric-olive.jpg', tagline: 'هماهنگ با نور طبیعی اتاق', properties: { durability: 4, lightness: 2, warmth: 3, petFriendly: true } }),
  fabric({ id: 'fab-410', name: 'شکلاتی', code: 'YF-410', hex: '#5A3A28', collectionId: 'col-velvet', texture: '/images/fabric-brown.jpg', tagline: 'گرم و کلاسیک', properties: { durability: 4, lightness: 1, warmth: 5 } }),
  fabric({ id: 'fab-407', name: 'آبی نفتی', code: 'YF-407', hex: '#2F4A5A', collectionId: 'col-velvet', texture: '/images/fabric-navy.jpg', tagline: 'مدرن و خاص', properties: { durability: 4, lightness: 2, warmth: 1, waterResistant: true } }),
  fabric({ id: 'fab-112', name: 'طوسی روشن', code: 'YF-112', hex: '#B8B8B2', collectionId: 'col-wool', properties: { durability: 4, lightness: 4, warmth: 2, antiStain: true } }),
  fabric({ id: 'fab-215', name: 'زغالی', code: 'YF-215', hex: '#34363A', collectionId: 'col-velvet', properties: { durability: 5, lightness: 1, warmth: 2, antiStain: true, petFriendly: true } }),
  fabric({ id: 'fab-120', name: 'کرم شنی', code: 'YF-120', hex: '#E4D9BE', collectionId: 'col-linen', properties: { durability: 3, lightness: 5, warmth: 4 } }),
  fabric({ id: 'fab-330', name: 'سفالی', code: 'YF-330', hex: '#C77A5C', collectionId: 'col-wool', properties: { durability: 3, lightness: 3, warmth: 5 } }),
  fabric({ id: 'fab-310', name: 'زیتونی تیره', code: 'YF-310', hex: '#6B7A3A', collectionId: 'col-velvet', properties: { durability: 4, lightness: 2, warmth: 3, petFriendly: true } }),
]

type CatalogRow = Omit<Product, 'createdAt' | 'updatedAt' | 'status' | 'compatibleFabrics' | 'dimensions'> & { dimensions: Product['dimensions'] | null }

/** The real Yaprak sofas (from the printed catalog). One JSON file is the single source of truth. */
export const seedProducts: Product[] = (catalog as CatalogRow[]).map((row) => {
  const { dimensions, ...rest } = row
  return { ...rest, ...(dimensions ? { dimensions } : {}), status: 'active', compatibleFabrics: [], ...base }
})

/** Early prototypes; removed from existing databases on boot so only real products remain. */
const DEMO_PRODUCT_IDS = ['prd-milano', 'prd-loma', 'prd-arco', 'prd-nova']

export function seedCatalogIfEmpty(db: Db): void {
  DEMO_PRODUCT_IDS.forEach((id) => db.products.remove(id))
  if (db.collections.size === 0) seedCollections.forEach((c) => db.collections.upsert(c))
  if (db.fabrics.size === 0) seedFabrics.forEach((f) => db.fabrics.upsert(f))
  if (db.products.size === 0) seedProducts.forEach((p) => db.products.upsert(p))
  seedCategoriesIfEmpty(db)
}

/**
 * First boot with categories: create the built-in tree and give every product without a category a first guess.
 * It runs once (when there are no categories); after that the team owns the tree.
 */
export function seedCategoriesIfEmpty(db: Db): void {
  if (db.categories.size > 0) return
  seedCategories.forEach((c) => db.categories.upsert(c))
  for (const p of db.products.list()) if (!p.categoryId) db.products.upsert({ ...p, categoryId: guessCategoryId(p) })
}

/* ---------- passwords (scrypt) ---------- */

export function hashPassword(password: string): string {
  const salt = randomBytes(16)
  const hash = scryptSync(password, salt, 64)
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split('$')
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false
  const expected = Buffer.from(hashHex, 'hex')
  const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length)
  return timingSafeEqual(actual, expected)
}
