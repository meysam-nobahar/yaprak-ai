import type { Product } from '@/types/models'

export interface RoomSize {
  length: number
  width: number
}

const round = (n: number) => Math.round(n * 10) / 10

/** The longest sofa (metres) that sits comfortably along the long wall: about 60% of it, between 1.6 and 3.6 m. */
export function comfortableSofa(room: RoomSize): number {
  const long = Math.max(room.length, room.width)
  return long > 0 ? Math.max(1.6, Math.min(3.6, round(long * 0.6))) : 0
}

export type Fit = 'good' | 'snug' | 'large'

/** How a sofa suits the room: comfortable, a snug fit, or too large. Unknown when either size is missing. */
export function sofaFit(p: Pick<Product, 'dimensions'>, room: RoomSize): Fit | null {
  const w = p.dimensions?.width
  const long = Math.max(room.length, room.width)
  if (!w || !(long > 0) || !(room.length > 0 && room.width > 0)) return null
  const metres = w / 100
  if (metres <= comfortableSofa(room)) return 'good'
  if (metres <= long * 0.8) return 'snug'
  return 'large'
}

export const FIT_LABEL: Record<Fit, string> = {
  good: 'اندازه‌اش برای اتاق شما مناسب است',
  snug: 'جا می‌شود، ولی فضا را پر می‌کند',
  large: 'برای این اتاق بزرگ است',
}
