import type { Product } from '../types/models'
import catalog from './catalog.json'

const now = new Date('2026-01-01')

type Row = Omit<Product, 'createdAt' | 'updatedAt' | 'status' | 'compatibleFabrics' | 'dimensions'> & { dimensions: Product['dimensions'] | null }

/** The real Yaprak sofas (printed catalog). Same JSON the API seeds from; keep both copies identical. */
export const mockProducts: Product[] = (catalog as Row[]).map((row) => {
  const { dimensions, ...rest } = row
  return { ...rest, ...(dimensions ? { dimensions } : {}), status: 'active', compatibleFabrics: [], createdAt: now, updatedAt: now }
})
