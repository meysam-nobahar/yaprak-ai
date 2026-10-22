import type { Fabric, Product } from '@/types/models'
import { mockCollections, mockFabrics } from './fabrics'
import { mockProducts } from './products'

/**
 * Single in-memory catalog shared by the customer app and the admin panel,
 * so an admin edit is visible to customers within the session.
 * Replaced by the real API in phase 2.
 */
export const catalogDb = {
  products: mockProducts.map((p): Product => ({ ...p, tags: [...p.tags], compatibleFabrics: [...p.compatibleFabrics], images: [...(p.images ?? [])], referenceImages: [...(p.referenceImages ?? [])] })),
  fabrics: mockFabrics.map((f): Fabric => ({ ...f, textures: [...(f.textures ?? [])], properties: { ...f.properties } })),
  collections: mockCollections.map((c) => ({ ...c })),
}
