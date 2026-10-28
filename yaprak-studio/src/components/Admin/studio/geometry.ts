import type { Product } from '@/types/models'

export type Part = 'upholstery' | 'wood' | 'body'

/** One block of a stand-in volume, in metres, centred on the piece's footprint; the front faces +z. */
export interface Block {
  size: [number, number, number]
  pos: [number, number, number]
  part: Part
}

/** Typical sizes (cm) for pieces saved without dimensions. */
const TYPICAL: Record<Product['category'], { width: number; depth: number; height: number }> = {
  sofa: { width: 220, depth: 95, height: 80 },
  chair: { width: 80, depth: 82, height: 80 },
  table: { width: 120, depth: 70, height: 45 },
  storage: { width: 160, depth: 45, height: 75 },
}

/** Width, depth, height in metres. */
export function sizeOf(p: Pick<Product, 'category' | 'dimensions'>): { w: number; d: number; h: number; typical: boolean } {
  const d = p.dimensions && p.dimensions.width > 0 ? p.dimensions : undefined
  const t = TYPICAL[p.category]
  return {
    w: (d?.width || t.width) / 100,
    d: (d?.depth || t.depth) / 100,
    h: (d?.height || t.height) / 100,
    typical: !d,
  }
}

/** A seat with a back and two arms, `depth` deep, its back at z = back. */
function seat(w: number, depth: number, h: number, back: number, out: Block[], arms: 'both' | 'left' = 'both') {
  const arm = Math.min(0.18, w * 0.1)
  const bt = Math.min(0.22, depth * 0.25)
  const sh = Math.min(0.45, h * 0.55)
  const armH = Math.min(h, Math.max(sh + 0.15, h * 0.72))
  const seatW = w - (arms === 'both' ? 2 * arm : arm)
  const seatX = arms === 'both' ? 0 : arm / 2
  out.push({ size: [w, h, bt], pos: [0, h / 2, back + bt / 2], part: 'upholstery' })
  out.push({ size: [seatW, sh, depth - bt], pos: [seatX, sh / 2, back + bt + (depth - bt) / 2], part: 'upholstery' })
  out.push({ size: [arm, armH, depth - bt], pos: [-(w / 2 - arm / 2), armH / 2, back + bt + (depth - bt) / 2], part: 'upholstery' })
  if (arms === 'both') out.push({ size: [arm, armH, depth - bt], pos: [w / 2 - arm / 2, armH / 2, back + bt + (depth - bt) / 2], part: 'upholstery' })
  return { arm, sh, armH }
}

/**
 * A simple stand-in built from the product's size: enough for the team to place it and for the guide image to show its
 * footprint, height and which way it faces. A deep sofa (130 cm or more) is drawn as an L with the chaise on the right
 * (the piece can be mirrored).
 */
export function proxyBlocks(p: Pick<Product, 'category' | 'dimensions'>): Block[] {
  const { w, d, h } = sizeOf(p)
  const out: Block[] = []
  if (p.category === 'table') {
    const top = 0.04
    const leg = 0.05
    out.push({ size: [w, top, d], pos: [0, h - top / 2, 0], part: 'wood' })
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push({ size: [leg, h - top, leg], pos: [sx * (w / 2 - 0.06), (h - top) / 2, sz * (d / 2 - 0.06)], part: 'wood' })
    return out
  }
  if (p.category === 'storage') {
    const legH = Math.min(0.12, h * 0.15)
    out.push({ size: [w, h - legH, d], pos: [0, legH + (h - legH) / 2, 0], part: 'body' })
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push({ size: [0.04, legH, 0.04], pos: [sx * (w / 2 - 0.05), legH / 2, sz * (d / 2 - 0.05)], part: 'wood' })
    return out
  }
  if (p.category === 'sofa' && d >= 1.3) {
    // L-shape: the main seat along the back, the chaise coming forward on the right
    const main = Math.min(1.0, d * 0.55)
    const { arm, sh, armH } = seat(w, main, h, -d / 2, out, 'left')
    const chaiseW = Math.min(1.0, w * 0.34)
    out.push({ size: [chaiseW - arm, sh, d - main], pos: [w / 2 - arm - (chaiseW - arm) / 2, sh / 2, -d / 2 + main + (d - main) / 2], part: 'upholstery' })
    out.push({ size: [arm, armH, d - main * 0.25], pos: [w / 2 - arm / 2, armH / 2, -d / 2 + main * 0.25 + (d - main * 0.25) / 2], part: 'upholstery' })
    return out
  }
  seat(w, d, h, -d / 2, out)
  return out
}

/** Floor footprint (metres) used for the selection outline and the turn handle. */
export function footprint(p: Pick<Product, 'category' | 'dimensions'>) {
  const { w, d } = sizeOf(p)
  return { w, d }
}

/** Degrees in -180..180. */
export const wrapDeg = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180

/**
 * Which way a piece's front points as seen from the camera, in degrees: 0 = straight at the camera, positive = towards
 * the picture's left. Depends on where it stands, not only on its own turn.
 */
export function turnToCamera(item: { x: number; z: number; rotation: number }): number {
  const front = (item.rotation * Math.PI) / 180
  const toCam = Math.atan2(-item.x, -item.z)
  return wrapDeg(-((front - toCam) * 180) / Math.PI)
}
