import type { AdminCategory, CategoryInput, Fabric, FabricCollection, Product } from '@/types/models'
import { catalogDb } from '@/data/catalogDb'
import { autoSku } from '@/lib/catalog'
import { API_ENABLED, ApiError } from '@/lib/api'
import { adminApi } from './catalogHttp'
import { delay } from './delay'

export class DuplicateSkuError extends Error {}

export type ProductInput = Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'sku'> & { id?: string; sku?: string }
export type FabricInput = Omit<Fabric, 'id' | 'createdAt' | 'updatedAt' | 'code'> & { id?: string; code?: string }
export type CollectionInput = Omit<FabricCollection, 'id' | 'createdAt'> & { id?: string }

export interface BulkResult {
  created: Product[]
  skipped: { row: number; reason: string }[]
}

export interface IAdminCatalogService {
  listProducts(): Promise<Product[]>
  saveProduct(input: ProductInput): Promise<Product>
  bulkSaveProducts(inputs: ProductInput[]): Promise<BulkResult>
  setProductStatus(id: string, status: Product['status']): Promise<Product>
  listFabrics(): Promise<Fabric[]>
  saveFabric(input: FabricInput): Promise<Fabric>
  deleteFabric(id: string): Promise<void>
  listCollections(): Promise<FabricCollection[]>
  saveCollection(input: CollectionInput): Promise<FabricCollection>
  deleteCollection(id: string): Promise<{ movedFabrics: number }>
  listCategories(): Promise<AdminCategory[]>
  saveCategory(input: CategoryInput): Promise<AdminCategory>
  deleteCategory(id: string): Promise<void>
  /** Sets the order of a group of sibling categories (ids in the new order). */
  reorderCategories(ids: string[]): Promise<AdminCategory[]>
}

const clone = <T,>(v: T): T => structuredClone(v)
const { products, fabrics, collections } = catalogDb

function skuTaken(sku: string, exceptId?: string) {
  return products.some((p) => p.sku.toLowerCase() === sku.toLowerCase() && p.id !== exceptId)
}

function upsertProduct(input: ProductInput): Product {
  const now = new Date()
  const existing = input.id ? products.find((p) => p.id === input.id) : undefined
  const sku = (input.sku?.trim() || existing?.sku || autoSku(input.category, products.map((p) => p.sku))).toUpperCase()
  if (skuTaken(sku, existing?.id)) throw new DuplicateSkuError(`کد کالای «${sku}» قبلاً استفاده شده است.`)
  if (existing) {
    Object.assign(existing, input, { sku, updatedAt: now })
    return existing
  }
  const created: Product = { ...input, sku, id: `prd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, createdAt: now, updatedAt: now }
  products.unshift(created)
  return created
}

const mockAdminCatalogService: IAdminCatalogService = {
  listProducts: () => delay(clone(products), 200),

  saveProduct: (input) => delay(clone(upsertProduct(input)), 350),

  async bulkSaveProducts(inputs) {
    const result: BulkResult = { created: [], skipped: [] }
    inputs.forEach((input, i) => {
      try {
        result.created.push(upsertProduct(input))
      } catch (e) {
        result.skipped.push({ row: i + 1, reason: e instanceof Error ? e.message : 'ثبت نشد.' })
      }
    })
    return delay(clone(result), 500)
  },

  setProductStatus: (id, status) => {
    const p = products.find((x) => x.id === id)
    if (!p) throw new Error('محصول پیدا نشد.')
    p.status = status
    p.updatedAt = new Date()
    return delay(clone(p), 200)
  },

  listFabrics: () => delay(clone(fabrics), 200),

  saveFabric: (input) => {
    const now = new Date()
    const existing = input.id ? fabrics.find((f) => f.id === input.id) : undefined
    const textures = input.textures ?? []
    const code = (input.code?.trim() || existing?.code || `YF-${Math.floor(100 + Math.random() * 900)}`).toUpperCase()
    const patch = { ...input, code, textures, texture: textures[0] }
    if (existing) {
      Object.assign(existing, patch, { updatedAt: now })
      return delay(clone(existing), 300)
    }
    const created: Fabric = { ...patch, id: `fab-${Date.now()}`, createdAt: now, updatedAt: now }
    fabrics.push(created)
    return delay(clone(created), 300)
  },

  deleteFabric: (id) => {
    const i = fabrics.findIndex((f) => f.id === id)
    if (i >= 0) fabrics.splice(i, 1)
    products.forEach((p) => { p.compatibleFabrics = p.compatibleFabrics.filter((f) => f !== id) })
    return delay(undefined, 200)
  },

  listCollections: () => delay(clone(collections), 150),

  saveCollection: (input) => {
    const existing = input.id ? collections.find((c) => c.id === input.id) : undefined
    if (existing) {
      Object.assign(existing, input)
      return delay(clone(existing), 250)
    }
    const created: FabricCollection = { ...input, id: `col-${Date.now()}`, createdAt: new Date() }
    collections.push(created)
    return delay(clone(created), 250)
  },

  deleteCollection: (id) => {
    const i = collections.findIndex((c) => c.id === id)
    if (i >= 0) collections.splice(i, 1)
    const moved = fabrics.filter((f) => f.collectionId === id)
    moved.forEach((f) => { f.collectionId = '' })
    return delay({ movedFabrics: moved.length }, 250)
  },

  /* categories need the server (they hold the AI texts the server builds prompts from) */
  listCategories: () => Promise.resolve([]),
  saveCategory: () => Promise.reject(new Error('برای مدیریت دسته‌بندی‌ها، برنامه باید به سرور وصل باشد.')),
  deleteCategory: () => Promise.reject(new Error('سرور متصل نیست.')),
  reorderCategories: () => Promise.resolve([]),
}

/* ---------- real API ---------- */

const mapError = (e: unknown): never => {
  if (e instanceof ApiError && e.code === 'DUPLICATE_SKU') throw new DuplicateSkuError(e.message)
  throw e
}

const httpAdminCatalogService: IAdminCatalogService = {
  listProducts: () => adminApi.products(),
  saveProduct: (input) => adminApi.saveProduct(input.id, input).catch(mapError),

  async bulkSaveProducts(inputs) {
    const result: BulkResult = { created: [], skipped: [] }
    for (const [i, input] of inputs.entries()) {
      try {
        result.created.push(await adminApi.saveProduct(undefined, input))
      } catch (e) {
        result.skipped.push({ row: i + 1, reason: e instanceof Error ? e.message : 'ثبت نشد.' })
      }
    }
    return result
  },

  async setProductStatus(id, status) {
    const current = (await adminApi.products()).find((p) => p.id === id)
    if (!current) throw new Error('محصول پیدا نشد.')
    return adminApi.saveProduct(id, { ...current, status })
  },

  listFabrics: () => adminApi.fabrics(),
  saveFabric: (input) => adminApi.saveFabric(input.id, input),
  deleteFabric: (id) => adminApi.deleteFabric(id),
  listCollections: () => adminApi.collections(),
  saveCollection: (input) => adminApi.saveCollection(input.id, input),
  deleteCollection: (id) => adminApi.deleteCollection(id),
  listCategories: () => adminApi.categories(),
  saveCategory: (input) => adminApi.saveCategory(input).catch((e: unknown) => { throw e }),
  deleteCategory: (id) => adminApi.deleteCategory(id),
  reorderCategories: (ids) => adminApi.reorderCategories(ids),
}

export const adminCatalogService: IAdminCatalogService = API_ENABLED ? httpAdminCatalogService : mockAdminCatalogService
