import type { Db } from '../db/store'

export interface HealthIssue {
  id: string
  kind: 'product' | 'fabric'
  name: string
  /** Why it is not ready, in Persian, shortest first. */
  problems: string[]
  /** Without this the AI cannot be faithful (photo of the piece / texture of the fabric). */
  blocking: boolean
  href: string
}

/** A product is "ready" when the AI can reproduce it: at least one photo. Size and a visual description make the result better. */
export function productProblems(p: { images: string[]; referenceImages: string[]; dimensions?: { width: number } | null; aiNotes?: string }): { problems: string[]; blocking: boolean } {
  const problems: string[] = []
  const photos = new Set([...p.images, ...p.referenceImages]).size
  if (photos === 0) problems.push('بدون عکس')
  else if (photos === 1) problems.push('فقط یک عکس (برای وفاداری بهتر ۳ تا ۵ زاویه بگذارید)')
  if (!p.dimensions || !(p.dimensions.width > 0)) problems.push('بدون ابعاد')
  if (!(p.aiNotes ?? '').trim()) problems.push('بدون توضیح ظاهری برای هوش مصنوعی')
  return { problems, blocking: photos === 0 }
}

/** A fabric is "ready" when it has a texture close-up: the model copies the weave from it. */
export function fabricProblems(f: { textures: string[]; texture?: string }): { problems: string[]; blocking: boolean } {
  const has = f.textures.length > 0 || Boolean(f.texture)
  return { problems: has ? [] : ['بدون عکس بافت'], blocking: !has }
}

export const isProductReady = (p: Parameters<typeof productProblems>[0]) => !productProblems(p).blocking
export const isFabricReady = (f: Parameters<typeof fabricProblems>[0]) => !fabricProblems(f).blocking

/** Everything in the catalog that is not complete, and how many things are fine. */
export function catalogHealth(db: Db) {
  const issues: HealthIssue[] = []
  const products = db.products.filter((p) => p.status === 'active')
  const fabrics = db.fabrics.list()
  for (const p of products) {
    const r = productProblems(p)
    if (r.problems.length) issues.push({ id: p.id, kind: 'product', name: p.name, problems: r.problems, blocking: r.blocking, href: `/admin/products?edit=${p.id}` })
  }
  for (const f of fabrics) {
    const r = fabricProblems(f)
    if (r.problems.length) issues.push({ id: f.id, kind: 'fabric', name: f.name, problems: r.problems, blocking: r.blocking, href: `/admin/fabrics?edit=${f.id}` })
  }
  return {
    issues: issues.sort((a, b) => Number(b.blocking) - Number(a.blocking) || a.name.localeCompare(b.name)),
    totals: {
      products: products.length,
      fabrics: fabrics.length,
      blockedProducts: issues.filter((i) => i.kind === 'product' && i.blocking).length,
      blockedFabrics: issues.filter((i) => i.kind === 'fabric' && i.blocking).length,
    },
  }
}

/**
 * What customers may use. With the quality gate on only "ready" items are offered, unless none is ready at all:
 * a catalog that is still being filled in must not turn into an empty shop (the health page keeps nagging instead).
 */
export function offered<T>(all: T[], ready: (x: T) => boolean, gateOn: boolean): T[] {
  if (!gateOn) return all
  const good = all.filter(ready)
  return good.length > 0 ? good : all
}
