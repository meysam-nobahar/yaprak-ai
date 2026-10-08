import type { Db } from '../db/store'

/** Compact catalog digest so the assistant only recommends what Yaprak really sells. */
export function catalogDigest(db: Db): string {
  const products = db.products
    .filter((p) => p.status === 'active')
    .map((p) => {
      const d = p.dimensions
      const size = d && d.width > 0 ? `، ${d.width}×${d.depth}×${d.height} سانتی‌متر` : ''
      return `- ${p.name} (${p.collection}${size}${p.seats ? `، ${p.seats}` : ''}؛ ${p.tags.join('، ')})`
    })
  const fabrics = db.fabrics.list().map((f) => {
    const p = f.properties
    const traits = [p.antiStain && 'ضدلک', p.petFriendly && 'مناسب حیوان خانگی', p.waterResistant && 'ضدآب'].filter(Boolean).join('، ')
    return `- ${f.name} (کد ${f.code}${traits ? `؛ ${traits}` : ''})`
  })
  return `مبل‌ها:\n${products.join('\n')}\n\nپارچه‌ها:\n${fabrics.join('\n')}`
}
