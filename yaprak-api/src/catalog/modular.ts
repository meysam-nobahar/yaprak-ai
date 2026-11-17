import type { Arrangement, ARRANGEMENT_FORMS, Modular, MODULE_ROLES, Product } from '../contracts'

/**
 * Modular sofas. A product holds modules (each with its own size) and arrangements (modules placed on a plan seen from
 * above). The image model gets one arrangement as ONE sofa: its photos, its true overall size and a drawing of its plan,
 * never module by module (separate steps leave gaps and mixed-up pieces).
 *
 * Plan coordinates are cm: x to the right as seen from the front, y from the back (the wall, top of the plan) to the
 * front. An item's x, y is its centre; rotation is clockwise degrees, 0 = backrest at the top.
 */

export type ModuleRole = (typeof MODULE_ROLES)[number]
export type ArrangementForm = (typeof ARRANGEMENT_FORMS)[number]

/** One module as placed in an arrangement, with everything needed to draw and describe it later. */
export interface PlanPiece {
  name: string
  code: string
  role: ModuleRole
  hand: 'left' | 'right' | null
  shape: 'rect' | 'round'
  width: number
  depth: number
  height: number
  x: number
  y: number
  rotation: number
}

/** What a job keeps of the chosen arrangement: a later catalog edit never changes an old result. */
export interface ArrangementSnapshot {
  id: string
  name: string
  form: ArrangementForm
  pieces: PlanPiece[]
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

const rad = (d: number) => (d * Math.PI) / 180

/** The four corners of a piece's footprint on the plan. */
export function corners(p: Pick<PlanPiece, 'x' | 'y' | 'width' | 'depth' | 'rotation'>): [number, number][] {
  const c = Math.cos(rad(p.rotation))
  const s = Math.sin(rad(p.rotation))
  const hw = p.width / 2
  const hd = p.depth / 2
  return ([[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]] as [number, number][]).map(([dx, dy]) => [p.x + dx * c - dy * s, p.y + dx * s + dy * c])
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
  return { minX, minY, maxX, maxY, width: Math.round(maxX - minX), depth: Math.round(maxY - minY), height: Math.round(Math.max(0, ...pieces.map((p) => p.height))) }
}

/** The sofa itself: its joined modules, without loose ottomans (unless there is nothing else), for its true size. */
export function sofaBounds(pieces: PlanPiece[]): PlanBounds {
  const joined = pieces.filter((p) => p.role !== 'ottoman')
  return planBounds(joined.length ? joined : pieces)
}

/** The arrangement's modules as plan pieces; items whose module is gone are left out. */
export function planPieces(modular: Modular, arrangement: Arrangement): PlanPiece[] {
  return arrangement.items.flatMap((item) => {
    const m = modular.modules.find((x) => x.id === item.moduleId)
    if (!m) return []
    return [{ name: m.name, code: m.code, role: m.role, hand: m.hand ?? null, shape: m.shape, width: m.dimensions.width, depth: m.dimensions.depth, height: m.dimensions.height, x: item.x, y: item.y, rotation: item.rotation }]
  })
}

/** The arrangement seen the other way round (the chaise on the other side): x flips, turns reverse, arms swap. */
export function mirrorPieces(pieces: PlanPiece[]): PlanPiece[] {
  const b = planBounds(pieces)
  return pieces.map((p) => ({ ...p, x: b.minX + b.maxX - p.x, rotation: -p.rotation, hand: p.hand === 'left' ? 'right' : p.hand === 'right' ? 'left' : null }))
}

export function snapshotArrangement(modular: Modular, arrangement: Arrangement): ArrangementSnapshot {
  return { id: arrangement.id, name: arrangement.name, form: arrangement.form, pieces: planPieces(modular, arrangement) }
}

/** The arrangement a job uses: the one asked for, else the first; none for a product that is not modular. */
export function pickArrangement(product: Pick<Product, 'modular'>, arrangementId?: string): Arrangement | undefined {
  const list = product.modular?.arrangements ?? []
  return list.find((a) => a.id === arrangementId) ?? list[0]
}

/** Price of an arrangement from its modules, in rial; undefined when a module has no price. */
export function arrangementPrice(modular: Modular, arrangement: Arrangement): number | undefined {
  let sum = 0
  for (const item of arrangement.items) {
    const price = modular.modules.find((m) => m.id === item.moduleId)?.commercial?.price
    if (price === undefined) return undefined
    sum += price
  }
  return sum
}

/* ---------- the plan drawing ---------- */

/** Backrest and arm bands of a module, in its own frame (centred, backrest at the top). */
function bands(p: PlanPiece): { x: number; y: number; w: number; h: number }[] {
  const t = Math.min(24, p.depth * 0.22, p.width * 0.3)
  const back = { x: -p.width / 2, y: -p.depth / 2, w: p.width, h: t }
  const left = { x: -p.width / 2, y: -p.depth / 2, w: t, h: p.depth }
  const right = { x: p.width / 2 - t, y: -p.depth / 2, w: t, h: p.depth }
  const side = p.hand === 'left' ? [left] : p.hand === 'right' ? [right] : []
  switch (p.role) {
    case 'arm': return [back, ...side]
    case 'central': return [back]
    case 'chaise': return [{ ...back, h: Math.min(t, p.depth * 0.15) }, ...side]
    case 'corner': return [back, ...side]
    case 'sofa': return [back, left, right]
    default: return []
  }
}

const f = (n: number) => Math.round(n * 10) / 10

/**
 * A clean drawing of the arrangement from above: each module's footprint, its backrest and arms as darker bands, and a
 * thin line marking the front. It shows the outline only; the look comes from the photos.
 */
export function planSvg(pieces: PlanPiece[], opts: { px?: number; seat?: string; band?: string; line?: string; background?: string } = {}): string {
  const b = planBounds(pieces)
  const pad = Math.max(20, Math.max(b.width, b.depth) * 0.06)
  const vw = b.width + pad * 2
  const vh = b.depth + pad * 2
  const px = opts.px ?? 768
  const height = Math.round((px * vh) / Math.max(1, vw))
  const seat = opts.seat ?? '#E9E6E1'
  const band = opts.band ?? '#8C877F'
  const line = opts.line ?? '#3A3835'
  const shapes = pieces.map((p) => {
    const body = p.shape === 'round'
      ? `<ellipse cx="0" cy="0" rx="${f(p.width / 2)}" ry="${f(p.depth / 2)}" fill="${seat}" stroke="${line}" stroke-width="2"/>`
      : `<rect x="${f(-p.width / 2)}" y="${f(-p.depth / 2)}" width="${f(p.width)}" height="${f(p.depth)}" rx="6" fill="${seat}" stroke="${line}" stroke-width="2"/>`
    const extra = p.shape === 'round' ? '' : bands(p).map((r) => `<rect x="${f(r.x)}" y="${f(r.y)}" width="${f(r.w)}" height="${f(r.h)}" rx="4" fill="${band}"/>`).join('')
    return `<g transform="translate(${f(p.x - b.minX + pad)} ${f(p.y - b.minY + pad)}) rotate(${f(p.rotation)})">${body}${extra}</g>`
  })
  const bg = opts.background ? `<rect width="100%" height="100%" fill="${opts.background}"/>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${height}" viewBox="0 0 ${f(vw)} ${f(vh)}">${bg}${shapes.join('')}</svg>`
}

/* ---------- words for the prompt ---------- */

const FORM: Record<ArrangementForm, string> = {
  straight: 'straight modular sofa',
  L: 'L-shaped modular sectional sofa',
  U: 'U-shaped modular sectional sofa',
  island: 'modular island sofa',
  other: 'modular sofa',
}

export const formKind = (form: ArrangementForm) => FORM[form]

const ROLE: Record<ModuleRole, string> = {
  arm: 'element with one arm',
  central: 'armless central element',
  chaise: 'chaise longue',
  corner: 'corner element',
  ottoman: 'ottoman',
  sofa: 'sofa with two arms',
  other: 'element',
}

function pieceWords(p: PlanPiece): string {
  const arm = p.hand && (p.role === 'arm' || p.role === 'chaise' || p.role === 'corner') ? `, ${p.role === 'corner' ? 'its second backrest' : 'arm'} on the ${p.hand}` : ''
  const turned = Math.abs(((p.rotation % 360) + 360) % 360) > 5 ? ', turned on the plan' : ''
  return `${ROLE[p.role]}${arm}${turned}, ${Math.round(p.width)} x ${Math.round(p.depth)} cm`
}

/**
 * The prompt block for an arrangement: one sofa of N modules, its true overall size, the plan image and the modules
 * from left to right (loose ottomans last). `planImage` is the number of the attached plan, or 0 when none is attached.
 */
export function arrangementBlock(a: ArrangementSnapshot, pieces: PlanPiece[], planImage: number): string {
  const b = sofaBounds(pieces)
  const joined = pieces.filter((p) => p.role !== 'ottoman').sort((x, y) => x.x - y.x)
  const loose = pieces.filter((p) => p.role === 'ottoman')
  const list = joined.map((p, i) => `${i + 1}) ${pieceWords(p)}`).join('; ')
  const extra = loose.length ? ` Loose in front: ${loose.map(pieceWords).join('; ')}.` : ''
  const plan = planImage > 0
    ? `\nImage ${planImage} is the floor plan of this arrangement seen from above: the backrests and arms are the dark bands, the seats face the bottom of the plan, and the plan's left is the left as seen from the front. Build the sofa with exactly this outline: the same modules in the same order, the chaise, corner or return on the same side, and any loose ottoman where the plan puts it. The plan is a guide only: never draw it or copy its flat colours; the look of every module comes from the reference photos.`
    : ''
  return `MODULAR ARRANGEMENT
The piece is one ${FORM[a.form]} made of ${joined.length || pieces.length} modules joined without gaps, about ${b.width} x ${b.depth} cm overall (width x depth)${b.height ? `, ${b.height} cm high` : ''}${loose.length && joined.length ? `, plus ${loose.length === 1 ? 'a loose ottoman' : `${loose.length} loose ottomans`}` : ''}.${plan}
Modules from left to right, as seen from the front: ${list || 'as in the photos'}.${extra}`
}
