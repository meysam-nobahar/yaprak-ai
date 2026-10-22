import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import type { Collection, Fabric, Product } from '../contracts'
import { guessCategoryId, seedCategories } from '../catalog/categories'
import type { Db } from './store'
import catalog from './catalog.json'
import fabricsJson from './fabrics.json'

const NOW = '2026-01-01T00:00:00.000Z'

const base = { createdAt: NOW, updatedAt: NOW }

/**
 * The fabric catalog: 67 fabrics in 10 collections, built from the supplier photos by scripts/import-fabrics.mjs
 * (one flat photo of each cloth in yaprak-studio/public/images/fabrics/<code>/1.jpg).
 */
type FabricRow = Pick<Fabric, 'id' | 'name' | 'code' | 'hex' | 'collectionId' | 'textures' | 'gallery' | 'properties'>
const fabricData = fabricsJson as { collections: (Omit<Collection, 'createdAt'> & { cover?: string })[]; fabrics: FabricRow[] }

export const seedCollections: Collection[] = fabricData.collections.map((c) => ({ ...c, createdAt: NOW }))
export const seedFabrics: Fabric[] = fabricData.fabrics.map((f) => ({ ...f, texture: f.textures[0], ...base }))

/** Bump this when the fabric catalog is replaced: every database gets the new one exactly once. */
export const FABRIC_CATALOG_VERSION = 'laramob-1'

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
  seedFabricCatalogOnce(db)
  if (db.products.size === 0) seedProducts.forEach((p) => db.products.upsert(p))
  seedCategoriesIfEmpty(db)
}

/**
 * Replaces the fabric catalog with the current one, once per version: every old fabric and collection is removed
 * (products keep only fabric ids that still exist), the new ones are added and the version is remembered, so fabrics
 * the team adds or deletes afterwards are never touched by a restart.
 */
export function seedFabricCatalogOnce(db: Db): void {
  const settings = db.settings.get('main')
  if (settings?.fabricCatalog === FABRIC_CATALOG_VERSION) return
  for (const f of db.fabrics.list()) db.fabrics.remove(f.id)
  for (const c of db.collections.list()) db.collections.remove(c.id)
  seedCollections.forEach((c) => db.collections.upsert(c))
  seedFabrics.forEach((f) => db.fabrics.upsert(f))
  const ids = new Set(seedFabrics.map((f) => f.id))
  for (const p of db.products.list()) if (p.compatibleFabrics.some((id) => !ids.has(id))) db.products.upsert({ ...p, compatibleFabrics: p.compatibleFabrics.filter((id) => ids.has(id)) })
  db.settings.upsert({ ...(settings ?? { id: 'main' as const, updatedAt: new Date().toISOString() }), fabricCatalog: FABRIC_CATALOG_VERSION })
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
