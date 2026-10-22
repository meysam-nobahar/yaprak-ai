import type { Fabric, FabricCollection, Product, ShopCategory } from '@/types/models'
import { guessCategoryId, OFFLINE_CATEGORIES } from '@/lib/categories'
import { productCover } from '@/lib/catalog'
import type { StyleKey } from '@/types/journey'
import { catalogDb } from '@/data/catalogDb'
import { API_ENABLED } from '@/lib/api'
import { publicCatalog } from './catalogHttp'
import { delay } from './delay'

export interface ICatalogService {
  getProducts(): Promise<Product[]>
  /** The shop categories customers can choose from (with how many products each holds). */
  getCategories(): Promise<ShopCategory[]>
  getRecommendedProducts(style: StyleKey | 'all'): Promise<Product[]>
  getFabrics(): Promise<Fabric[]>
  /** Fabric collections (the groups customers browse by). */
  getCollections(): Promise<FabricCollection[]>
  getRecommendedFabrics(): Promise<Fabric[]>
}

const STYLE_FA: Record<string, string> = { minimal: 'مینیمال', modern: 'مدرن', classic: 'کلاسیک', scandinavian: 'اسکاندیناوی', japandi: 'ژاپندی', rustic: 'روستیک' }
const matchesStyle = (p: Product, style: string) => p.tags.includes(style) || p.tags.includes(STYLE_FA[style] ?? '')

const RECOMMENDED_FABRIC_IDS = ['fab-8543', 'fab-8544', 'fab-8545']

const activeProducts = () => catalogDb.products.filter((p) => p.status === 'active').map((p) => ({ ...p, categoryId: p.categoryId ?? guessCategoryId(p) }))

/** Offline demo: the built-in tree, counted from the demo products. */
function offlineCategories(): ShopCategory[] {
  const products = activeProducts()
  return OFFLINE_CATEGORIES.map((c) => {
    const inside = products.filter((p) => p.categoryId === c.id || (c.id === 'cat-furniture' && Boolean(p.categoryId)))
    return { ...c, image: inside.map(productCover).find(Boolean) ?? null, productCount: inside.length }
  })
}

const mockCatalogService: ICatalogService = {
  getProducts: () => delay(structuredClone(activeProducts())),
  getCategories: () => delay(offlineCategories()),
  getRecommendedProducts: (style) => {
    const list = activeProducts().filter((p) => style === 'all' || matchesStyle(p, style))
    return delay(structuredClone(list.slice(0, 3)))
  },
  getFabrics: () => delay(structuredClone(catalogDb.fabrics)),
  getCollections: () => delay(structuredClone(catalogDb.collections)),
  getRecommendedFabrics: () => {
    const picked = catalogDb.fabrics.filter((f) => RECOMMENDED_FABRIC_IDS.includes(f.id))
    return delay(structuredClone(picked.length ? picked : catalogDb.fabrics.slice(0, 3)))
  },
}

const pick = (fabrics: Fabric[]) => {
  const picked = fabrics.filter((f) => RECOMMENDED_FABRIC_IDS.includes(f.id))
  return picked.length ? picked : fabrics.slice(0, 3)
}

const httpCatalogService: ICatalogService = {
  getProducts: () => publicCatalog.products(),
  getCategories: () => publicCatalog.categories(),
  getRecommendedProducts: async (style) => (await publicCatalog.products()).filter((p) => style === 'all' || matchesStyle(p, style)).slice(0, 3),
  getFabrics: () => publicCatalog.fabrics(),
  getCollections: () => publicCatalog.collections(),
  getRecommendedFabrics: async () => pick(await publicCatalog.fabrics()),
}

export const catalogService: ICatalogService = API_ENABLED ? httpCatalogService : mockCatalogService
