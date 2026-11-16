import type { Arrangement, ArrangementForm, Modular, ModuleRole, Product, ProductModule } from '@/types/models'

/**
 * Modular sofas on the plan, as the server reads them (yaprak-api/src/catalog/modular.ts): cm, x to the right as seen
 * from the front, y from the wall towards the front, each module placed by its centre and turned clockwise.
 */

export interface PlanPiece {
  key: string
  module: ProductModule
  x: number
  y: number
  rotation: number
}

export interface PlanBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
  width: number
  depth: number
  height: number
}

export const ROLE_LABEL: Record<ModuleRole, string> = {
  arm: 'دسته‌دار',
  central: 'وسط (بی‌دسته)',
  chaise: 'شزلون',
  corner: 'کنج',
  ottoman: 'پاف',
  sofa: 'مبل کامل (دو دسته)',
  other: 'سایر',
}

export const FORM_LABEL: Record<ArrangementForm, string> = {
  straight: 'خطی',
  L: 'ال',
  U: 'یو',
  island: 'جزیره‌ای',
  other: 'آزاد',
}

/** Which roles have an arm side to choose. */
export const HANDED: ModuleRole[] = ['arm', 'chaise', 'corner']

const rad = (d: number) => (d * Math.PI) / 180

export function corners(p: { x: number; y: number; rotation: number; module: Pick<ProductModule, 'dimensions'> }): [number, number][] {
  const c = Math.cos(rad(p.rotation))
  const s = Math.sin(rad(p.rotation))
  const hw = p.module.dimensions.width / 2
  const hd = p.module.dimensions.depth / 2
  return ([[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]] as [number, number][]).map(([dx, dy]) => [p.x + dx * c - dy * s, p.y + dx * s + dy * c])
}

export function planPieces(modular: Modular, arrangement: Pick<Arrangement, 'items'>): PlanPiece[] {
  return arrangement.items.flatMap((item, i) => {
    const module = modular.modules.find((m) => m.id === item.moduleId)
    return module ? [{ key: `${i}-${item.moduleId}`, module, x: item.x, y: item.y, rotation: item.rotation }] : []
  })
}

export function planBounds(pieces: PlanPiece[]): PlanBounds {
  const pts = pieces.flatMap(corners)
  if (!pts.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, depth: 0, height: 0 }
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  return { minX, minY, maxX, maxY, width: Math.round(maxX - minX), depth: Math.round(maxY - minY), height: Math.round(Math.max(0, ...pieces.map((p) => p.module.dimensions.height))) }
}

/** The other way round (the chaise on the other side): x flips, turns reverse, arms swap. */
export function mirrorPieces(pieces: PlanPiece[]): PlanPiece[] {
  const b = planBounds(pieces)
  const swap = (h: ProductModule['hand']) => (h === 'left' ? 'right' : h === 'right' ? 'left' : h)
  return pieces.map((p) => ({ ...p, x: b.minX + b.maxX - p.x, rotation: -p.rotation, module: { ...p.module, hand: swap(p.module.hand) } }))
}

/** Backrest and arm bands of a module in its own frame (centred, backrest at the top). */
export function bands(m: ProductModule): { x: number; y: number; w: number; h: number }[] {
  const { width: w, depth: d } = m.dimensions
  const t = Math.min(24, d * 0.22, w * 0.3)
  const back = { x: -w / 2, y: -d / 2, w, h: t }
  const left = { x: -w / 2, y: -d / 2, w: t, h: d }
  const right = { x: w / 2 - t, y: -d / 2, w: t, h: d }
  const side = m.hand === 'left' ? [left] : m.hand === 'right' ? [right] : []
  switch (m.role) {
    case 'arm': return [back, ...side]
    case 'central': return [back]
    case 'chaise': return [{ ...back, h: Math.min(t, d * 0.15) }, ...side]
    case 'corner': return [back, ...side]
    case 'sofa': return [back, left, right]
    default: return []
  }
}

/** The arrangement the customer has chosen, else the first one; none for a product that is not modular. */
export function pickArrangement(product: Pick<Product, 'modular'> | undefined, id?: string): Arrangement | undefined {
  const list = product?.modular?.arrangements ?? []
  return list.find((a) => a.id === id) ?? list[0]
}

export const isModular = (p: Pick<Product, 'modular'> | undefined): boolean => Boolean(p?.modular?.arrangements.length)

/** Size of the sofa of an arrangement in cm: its joined modules, without loose ottomans (as the server sizes it). */
export function arrangementSize(modular: Modular, arrangement: Pick<Arrangement, 'items'>): PlanBounds {
  const pieces = planPieces(modular, arrangement)
  const joined = pieces.filter((p) => p.module.role !== 'ottoman')
  return planBounds(joined.length ? joined : pieces)
}

/** Price (rial) and fabric (m) of an arrangement from its modules; price is undefined when a module has none. */
export function arrangementTotals(modular: Modular, arrangement: Pick<Arrangement, 'items'>): { price?: number; fabricMeters: number; count: number } {
  let price: number | undefined = 0
  let fabricMeters = 0
  for (const p of planPieces(modular, arrangement)) {
    const c = p.module.commercial
    price = price !== undefined && c?.price !== undefined ? price + c.price : undefined
    fabricMeters += c?.fabricMeters ?? 0
  }
  return { price, fabricMeters, count: arrangement.items.length }
}

/** A short id that is unique in a list. */
export function newId(prefix: string, taken: string[]): string {
  for (;;) {
    const id = `${prefix}-${Math.random().toString(36).slice(2, 8)}`
    if (!taken.includes(id)) return id
  }
}

/** Left-to-right edge of a straight row: the x where a module of `width` sits next to the others, centred. */
export function nextSlot(pieces: PlanPiece[], width: number, depth: number): { x: number; y: number } {
  if (!pieces.length) return { x: width / 2, y: depth / 2 }
  const b = planBounds(pieces)
  return { x: b.maxX + width / 2, y: b.minY + depth / 2 }
}
