import type { Fabric, Product } from '@/types/models'
import type { StyleKey } from '@/types/journey'
import { catalogDb } from '@/data/catalogDb'
import { API_ENABLED } from '@/lib/api'
import { publicCatalog } from './catalogHttp'
import { delay } from './delay'

export interface ICatalogService {
  getProducts(): Promise<Product[]>
  getRecommendedProducts(style: StyleKey | 'all'): Promise<Product[]>
  getFabrics(): Promise<Fabric[]>
  getRecommendedFabrics(): Promise<Fabric[]>
}

const STYLE_FA: Record<string, string> = { minimal: 'مینیمال', modern: 'مدرن', classic: 'کلاسیک', scandinavian: 'اسکاندیناوی', japandi: 'ژاپندی', rustic: 'روستیک' }
const matchesStyle = (p: Product, style: string) => p.tags.includes(style) || p.tags.includes(STYLE_FA[style] ?? '')

const RECOMMENDED_FABRIC_IDS = ['fab-306', 'fab-410', 'fab-407']

const activeProducts = () => catalogDb.products.filter((p) => p.status === 'active')

const mockCatalogService: ICatalogService = {
  getProducts: () => delay(structuredClone(activeProducts())),
  getRecommendedProducts: (style) => {
    const list = activeProducts().filter((p) => style === 'all' || matchesStyle(p, style))
    return delay(structuredClone(list.slice(0, 3)))
  },
  getFabrics: () => delay(structuredClone(catalogDb.fabrics)),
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
  getRecommendedProducts: async (style) => (await publicCatalog.products()).filter((p) => style === 'all' || matchesStyle(p, style)).slice(0, 3),
  getFabrics: () => publicCatalog.fabrics(),
  getRecommendedFabrics: async () => pick(await publicCatalog.fabrics()),
}

export const catalogService: ICatalogService = API_ENABLED ? httpCatalogService : mockCatalogService
