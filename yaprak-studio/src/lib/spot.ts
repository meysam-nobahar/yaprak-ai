export interface Spot { x: number; y: number; turn?: number }

export const wrapDeg = (d: number) => ((d % 360) + 360) % 360

/** Human-readable Persian label for the 8 discrete directions (0 = away from camera, clockwise). */
const TURN_LABELS: Record<string, string> = {
  N: 'پشت به دوربین',
  NE: 'مورب راست-دور',
  E: 'رو به راست',
  SE: 'مورب راست-نزدیک',
  S: 'رو به دوربین',
  SW: 'مورب چپ-نزدیک',
  W: 'رو به چپ',
  NW: 'مورب چپ-دور',
}

function compassKey(deg: number): string {
  const d = wrapDeg(deg)
  if (d >= 337.5 || d < 22.5) return 'N'
  if (d < 67.5) return 'NE'
  if (d < 112.5) return 'E'
  if (d < 157.5) return 'SE'
  if (d < 202.5) return 'S'
  if (d < 247.5) return 'SW'
  if (d < 292.5) return 'W'
  return 'NW'
}

export function turnDirectionLabel(deg: number): string {
  return TURN_LABELS[compassKey(deg)]
}
