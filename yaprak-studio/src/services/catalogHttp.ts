import type { Fabric, FabricCollection, Product } from '@/types/models'
import { apiFetch, apiUrl } from '@/lib/api'

/**
 * HTTP side of the catalog: maps between the server's JSON (ISO dates, server-relative image paths)
 * and the app's models (Date objects, absolute image URLs).
 */

const isServerFile = (u: string) => u.startsWith('/files/')

/** Server path -> URL the browser can load (matters when the API lives on another origin). */
export const showUrl = (u: string) => (isServerFile(u) ? apiUrl(u) : u)

/** URL the browser holds -> path the server stores. Blob/data URLs are rejected by the server's validation. */
export const storeUrl = (u: string) => {
  const root = apiUrl('/')
  return u.startsWith(root) && root !== '/' ? '/' + u.slice(root.length) : u
}

interface WireProduct extends Omit<Product, 'createdAt' | 'updatedAt'> { createdAt: string; updatedAt: string }
interface WireFabric extends Omit<Fabric, 'createdAt' | 'updatedAt'> { createdAt: string; updatedAt: string }
interface WireCollection extends Omit<FabricCollection, 'createdAt'> { createdAt: string }

export const readProduct = (p: WireProduct): Product => ({
  ...p,
  images: (p.images ?? []).map(showUrl),
  referenceImages: (p.referenceImages ?? []).map(showUrl),
  createdAt: new Date(p.createdAt),
  updatedAt: new Date(p.updatedAt),
})

export const readFabric = (f: WireFabric): Fabric => ({
  ...f,
  textures: (f.textures ?? []).map(showUrl),
  texture: f.texture ? showUrl(f.texture) : undefined,
  createdAt: new Date(f.createdAt),
  updatedAt: new Date(f.updatedAt),
})

export const readCollection = (c: WireCollection): FabricCollection => ({ ...c, cover: c.cover ? showUrl(c.cover) : undefined, createdAt: new Date(c.createdAt) })

export const writeProduct = (p: Partial<Product>) => {
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = p
  return { ...rest, images: (p.images ?? []).map(storeUrl), referenceImages: (p.referenceImages ?? []).map(storeUrl) }
}

export const writeFabric = (f: Partial<Fabric>) => {
  const { id: _id, createdAt: _c, updatedAt: _u, texture: _t, ...rest } = f
  return { ...rest, textures: (f.textures ?? []).map(storeUrl) }
}

export const writeCollection = (c: Partial<FabricCollection>) => {
  const { id: _id, createdAt: _c, ...rest } = c
  return { ...rest, cover: c.cover ? storeUrl(c.cover) : undefined }
}

export const publicCatalog = {
  products: async () => (await apiFetch<WireProduct[]>('/api/catalog/products')).map(readProduct),
  fabrics: async () => (await apiFetch<WireFabric[]>('/api/catalog/fabrics')).map(readFabric),
}

export const adminApi = {
  products: async () => (await apiFetch<WireProduct[]>('/api/admin/products')).map(readProduct),
  saveProduct: async (id: string | undefined, body: Partial<Product>) =>
    readProduct(await apiFetch<WireProduct>(id ? `/api/admin/products/${id}` : '/api/admin/products', { method: id ? 'PUT' : 'POST', json: writeProduct(body) })),
  fabrics: async () => (await apiFetch<WireFabric[]>('/api/admin/fabrics')).map(readFabric),
  saveFabric: async (id: string | undefined, body: Partial<Fabric>) =>
    readFabric(await apiFetch<WireFabric>(id ? `/api/admin/fabrics/${id}` : '/api/admin/fabrics', { method: id ? 'PUT' : 'POST', json: writeFabric(body) })),
  deleteFabric: (id: string) => apiFetch<void>(`/api/admin/fabrics/${id}`, { method: 'DELETE' }),
  collections: async () => (await apiFetch<WireCollection[]>('/api/admin/collections')).map(readCollection),
  saveCollection: async (id: string | undefined, body: Partial<FabricCollection>) =>
    readCollection(await apiFetch<WireCollection>(id ? `/api/admin/collections/${id}` : '/api/admin/collections', { method: id ? 'PUT' : 'POST', json: writeCollection(body) })),
  deleteCollection: (id: string) => apiFetch<{ movedFabrics: number }>(`/api/admin/collections/${id}`, { method: 'DELETE' }),
}
