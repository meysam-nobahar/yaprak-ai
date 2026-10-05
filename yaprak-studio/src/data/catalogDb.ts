import type { Fabric, FabricCollection, Product } from '@/types/models'
import { mockFabrics } from './fabrics'
import { mockProducts } from './products'

const now = new Date('2026-01-01')

export const mockCollections: FabricCollection[] = [
  { id: 'col-linen', name: 'کتان ساحلی', description: 'کتان‌های سبک و روشن با بافت طبیعی، مناسب نور زیاد.', createdAt: now },
  { id: 'col-velvet', name: 'مخمل شب', description: 'مخمل‌های پرکشش و عمیق برای فضاهای گرم و شبانه.', createdAt: now },
  { id: 'col-wool', name: 'بافت پشمی', description: 'بافت‌های نرم و پشمی با ظاهر دست‌باف.', createdAt: now },
]

const COLLECTION_OF: Record<string, string> = {
  'fab-101': 'col-linen', 'fab-203': 'col-linen', 'fab-120': 'col-linen',
  'fab-306': 'col-velvet', 'fab-410': 'col-velvet', 'fab-407': 'col-velvet', 'fab-215': 'col-velvet', 'fab-310': 'col-velvet',
  'fab-112': 'col-wool', 'fab-330': 'col-wool',
}

/**
 * Single in-memory catalog shared by the customer app and the admin panel,
 * so an admin edit is visible to customers within the session.
 * Replaced by the real API in phase 2.
 */
export const catalogDb = {
  products: mockProducts.map((p): Product => ({ ...p, tags: [...p.tags], compatibleFabrics: [...p.compatibleFabrics], images: [...(p.images ?? [])], referenceImages: [...(p.referenceImages ?? [])] })),
  fabrics: mockFabrics.map((f): Fabric => ({ ...f, collectionId: COLLECTION_OF[f.id] ?? 'col-linen', textures: f.texture ? [f.texture] : [], properties: { ...f.properties } })),
  collections: mockCollections.map((c) => ({ ...c })),
}
