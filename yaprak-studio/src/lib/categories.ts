import type { Product, ShopCategory } from '@/types/models'

/** ids of a category and every category below it */
export function subtreeIds<T extends { id: string; parentId: string | null }>(all: T[], id: string): Set<string> {
  const ids = new Set<string>([id])
  let grew = true
  while (grew) {
    grew = false
    for (const c of all) if (c.parentId && ids.has(c.parentId) && !ids.has(c.id)) { ids.add(c.id); grew = true }
  }
  return ids
}

/**
 * The categories a customer can pick from: those that hold products and have no sub-category that does.
 * (The root "مبلمان" is skipped in favour of its children; with a flat list every category shows.)
 */
export function pickableCategories(all: ShopCategory[]): ShopCategory[] {
  return all.filter((c) => c.productCount > 0 && !all.some((x) => x.parentId === c.id && x.productCount > 0))
}

/** Products of a category and its sub-categories; everything when no category is chosen. */
export function productsInCategory(products: Product[], all: ShopCategory[], categoryId?: string | null): Product[] {
  if (!categoryId || !all.some((c) => c.id === categoryId)) return products
  const ids = subtreeIds(all, categoryId)
  return products.filter((p) => p.categoryId && ids.has(p.categoryId))
}

/** The same first guess as the server's, for the offline demo where products carry no category. */
export function guessCategoryId(p: Pick<Product, 'id' | 'collection' | 'tags' | 'seats'>): string {
  if (p.collection.includes('ال‌شکل') || p.tags.includes('ال‌شکل') || p.tags.includes('ماژولار')) return 'cat-l'
  if (p.id === 'prd-elf' || /(^|[^۰-۹0-9])(۲|2)\s*نفر/.test(p.seats)) return 'cat-two'
  return 'cat-three'
}

/** The built-in tree (names only) for the offline demo. */
export const OFFLINE_CATEGORIES: Omit<ShopCategory, 'productCount' | 'image'>[] = [
  { id: 'cat-furniture', name: 'مبلمان', parentId: null },
  { id: 'cat-set', name: 'ست مبلمان', parentId: 'cat-furniture' },
  { id: 'cat-single', name: 'تک نفره', parentId: 'cat-furniture' },
  { id: 'cat-two', name: 'دو نفره', parentId: 'cat-furniture' },
  { id: 'cat-three', name: 'سه نفره', parentId: 'cat-furniture' },
  { id: 'cat-l', name: 'مبل ال', parentId: 'cat-furniture' },
  { id: 'cat-sleeper', name: 'مبل تختخواب‌شو', parentId: 'cat-furniture' },
  { id: 'cat-kids', name: 'مبلمان کودک', parentId: 'cat-furniture' },
  { id: 'cat-pouf', name: 'پاف', parentId: 'cat-furniture' },
]
