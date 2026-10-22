import type { CSSProperties } from 'react'
import type { Fabric, Product } from '@/types/models'
import { toFa } from '@/utils/format'

/** "220 × 90 × 85" or "220 × 90"; null when the admin did not enter dimensions. */
export function formatSize(p: Pick<Product, 'dimensions'>, parts: 'whd' | 'wd' = 'whd'): string | null {
  const d = p.dimensions
  if (!d || !(d.width > 0)) return null
  const list = parts === 'whd' ? [d.width, d.depth, d.height] : [d.width, d.depth]
  const shown = list.filter((n) => n > 0)
  return shown.length ? shown.map(toFa).join(' × ') : null
}

export const productCover = (p: Pick<Product, 'images'>): string | undefined => p.images?.[0]

export const fabricPrimaryTexture = (f: Pick<Fabric, 'texture' | 'textures'>): string | undefined => f.textures?.[0] ?? f.texture

/**
 * Small picture of a fabric for grids: the 320 px thumb next to the supplier photo (/images/fabrics/<code>/1.jpg), or the
 * texture itself for any fabric the team uploaded.
 */
export function fabricThumb(f: Pick<Fabric, 'texture' | 'textures'>): string | undefined {
  const tex = fabricPrimaryTexture(f)
  return tex ? tex.replace(/^(\/images\/fabrics\/[^/]+)\/1\.jpg$/, '$1/thumb.jpg') : undefined
}

/** Swatch background: the texture photo when there is one, otherwise the flat colour. */
export function fabricSwatchStyle(f: Pick<Fabric, 'hex' | 'texture' | 'textures'>): CSSProperties {
  const tex = fabricThumb(f)
  return tex
    ? { backgroundColor: f.hex, backgroundImage: `url(${tex})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { backgroundColor: f.hex }
}

export const SKU_PREFIX: Record<Product['category'], string> = { sofa: 'SF', chair: 'CH', table: 'TB', storage: 'ST' }

/** Generates a readable SKU (e.g. SF-4821) so admins never have to invent one. */
export function autoSku(category: Product['category'], taken: string[]): string {
  for (let i = 0; i < 50; i++) {
    const sku = `${SKU_PREFIX[category]}-${Math.floor(1000 + Math.random() * 9000)}`
    if (!taken.includes(sku)) return sku
  }
  return `${SKU_PREFIX[category]}-${Date.now().toString().slice(-6)}`
}
