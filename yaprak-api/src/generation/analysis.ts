import type { ResolvedPolicy } from '../catalog/categories'
import type { GenerationSnapshot } from '../contracts'
import type { OpenRouterClient } from '../openrouter/client'
import { perspectiveSummary } from './perspective'
import type { RoomPerspective, WallObservation } from './perspective'

const SYSTEM = `You examine a customer's interior photograph for a furniture-visualisation tool and measure what you can.
Reply with ONE JSON object and nothing else, in exactly this shape:
{"room":"short phrase: room type, wall and floor materials","light":"short phrase: direction and softness of the light","existingSeating":[{"kind":"sofa|loveseat|armchair|bench","position":"left|center|right|foreground","widthPctOfImage":0}],"bestSpot":{"position":"left|center|right|back","wallWidthCm":0,"basis":"what you measured against, e.g. door 90x205 cm, ceiling 260 cm, window"},"camera":"short phrase: camera height and angle","perspective":{"horizonPct":42,"cameraHeightCm":135,"fovDeg":48,"mainWallAngleDeg":0,"floorTopPct":48,"walls":[{"side":"back|left|right","description":"wall angle and baseboard path"}]}}
Rules: estimate real-world centimetres from known objects (interior door about 90 x 205 cm, ceiling about 260 cm, standard coffee table about 45 cm high, sockets about 30 cm above the floor). wallWidthCm is the clear width of the best wall or spot where a sofa would stand (the wall behind a removed sofa counts as free). List every sofa, loveseat and armchair you can see. Use an empty list when there is none.
For perspective: horizonPct (10-80) is the vertical % from top where eye-level / parallel architectural lines converge (look at table tops and sofa backs: if little top surface is visible, cameraHeightCm is low, ~75-110 cm); cameraHeightCm (60-250) is lens height from floor; fovDeg (25-80) is vertical field of view (~45-55 for standard phone); mainWallAngleDeg (-45 to 45) is top-down yaw of the main rear wall (0 = straight-on, positive = closer on right and deeper on left, negative = closer on left and deeper on right); floorTopPct (15-85) is where the rear baseboard meets the floor; walls lists 1-3 visible walls and how their baseboards recede. Only describe what is visible; guess numbers sensibly, never leave them out.`

type SofaSize = Pick<GenerationSnapshot['product'], 'name' | 'dimensions'>

export interface RoomScene {
  room: string
  light: string
  existingSeating: { kind: string; position: string; widthPctOfImage: number }[]
  bestSpot: { position: string; wallWidthCm: number; basis: string }
  camera: string
  perspective?: RoomPerspective
}

const clean = (s: unknown, max = 120) => (typeof s === 'string' ? s.replace(/["`\n\r]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')
const num = (n: unknown, lo: number, hi: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : 0)
const optNum = (n: unknown, lo: number, hi: number, fallback: number) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback

const WALL_SIDES = new Set<WallObservation['side']>(['back', 'left', 'right'])

function parsePerspective(raw: unknown): RoomPerspective | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const p = raw as Record<string, unknown>
  const hasAny = ['horizonPct', 'cameraHeightCm', 'fovDeg', 'mainWallAngleDeg', 'floorTopPct', 'walls'].some((k) => p[k] !== undefined)
  if (!hasAny) return undefined
  const wallsRaw = Array.isArray(p.walls) ? p.walls : []
  const walls: WallObservation[] = []
  for (const item of wallsRaw.slice(0, 3)) {
    if (!item || typeof item !== 'object') continue
    const o = item as Record<string, unknown>
    const side = typeof o.side === 'string' && WALL_SIDES.has(o.side as WallObservation['side']) ? (o.side as WallObservation['side']) : null
    const description = clean(o.description, 100)
    if (side && description) walls.push({ side, description })
  }
  const floorTopPct = typeof p.floorTopPct === 'number' && Number.isFinite(p.floorTopPct) ? Math.min(85, Math.max(15, Math.round(p.floorTopPct))) : undefined
  return {
    horizonPct: optNum(p.horizonPct, 10, 80, 42),
    cameraHeightCm: optNum(p.cameraHeightCm, 60, 250, 135),
    fovDeg: optNum(p.fovDeg, 25, 80, 48),
    mainWallAngleDeg: optNum(p.mainWallAngleDeg, -45, 45, 0),
    ...(floorTopPct !== undefined ? { floorTopPct } : {}),
    ...(walls.length ? { walls } : {}),
  }
}

/** Reads the model's JSON defensively (code fences, extra words, wrong types) into a scene, or null. */
export function parseScene(raw: string): RoomScene | null {
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  let j: Record<string, unknown>
  try {
    j = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>
  } catch {
    return null
  }
  const seating = Array.isArray(j.existingSeating) ? j.existingSeating : []
  const spot = (j.bestSpot ?? {}) as Record<string, unknown>
  const perspective = parsePerspective(j.perspective)
  return {
    room: clean(j.room),
    light: clean(j.light),
    existingSeating: seating.slice(0, 6).map((s) => {
      const o = (s ?? {}) as Record<string, unknown>
      return { kind: clean(o.kind, 20) || 'sofa', position: clean(o.position, 20), widthPctOfImage: num(o.widthPctOfImage, 0, 100) }
    }),
    bestSpot: { position: clean(spot.position, 20), wallWidthCm: num(spot.wallWidthCm, 0, 1200), basis: clean(spot.basis) },
    camera: clean(j.camera),
    ...(perspective ? { perspective } : {}),
  }
}

/**
 * Turns the measured scene and the sofa's real size into plain instructions: what to remove, how the room's
 * perspective/walls run, and how big the new sofa must look. The arithmetic is done here, not left to the image model.
 */
export function describeScene(scene: RoomScene, product?: SofaSize, existing: ResolvedPolicy = 'sofas', options: { spotChosen?: boolean } = {}): string {
  const lines: string[] = []
  const bits = [scene.room && `Room: ${scene.room}.`, scene.light && `Light: ${scene.light}.`, scene.camera && `Camera: ${scene.camera}.`].filter(Boolean)
  if (bits.length) lines.push(bits.join(' '))
  if (scene.perspective) lines.push(perspectiveSummary(scene.perspective))

  if (scene.existingSeating.length) {
    const list = scene.existingSeating
      .map((s) => `a ${s.kind}${s.position ? ` on the ${s.position}` : ''}${s.widthPctOfImage ? ` (about ${s.widthPctOfImage}% of the image width)` : ''}`)
      .join('; ')
    lines.push(
      existing === 'sofas'
        ? `Existing seating that must be REMOVED completely before the new piece is added: ${list}. Rebuild the floor, rug, wall and shadows behind and under it so nothing of the old piece remains.`
        : `Seating already in the photo: ${list}. Follow the existing-furniture rule: ${existing === 'none' ? 'all of it stays' : 'only a piece of the same kind as the new one is removed'}.`
    )
  } else {
    lines.push('There is no sofa in the photo yet.')
  }

  const w = product?.dimensions?.width ?? 0
  const h = product?.dimensions?.height ?? 0
  const d = product?.dimensions?.depth ?? 0
  // the customer tapped where the piece goes: no other place is suggested, and the size is not tied to a wall it may not stand at
  const wall = options.spotChosen ? 0 : scene.bestSpot.wallWidthCm
  if (wall > 0) lines.push(`Best spot for the sofa: the ${scene.bestSpot.position || 'main'} wall, clear width about ${wall} cm${scene.bestSpot.basis ? ` (estimated from ${scene.bestSpot.basis})` : ''}.`)
  if (w > 0) {
    const scale: string[] = [`SCALE PLAN: the real sofa is ${w} cm wide${d > 0 ? `, ${d} cm deep` : ''}${h > 0 ? ` and ${h} cm tall` : ''}.`]
    if (wall > 0) {
      const pct = Math.round((w / wall) * 100)
      scale.push(
        pct > 105
          ? `That is wider than the free wall (${pct}% of it): let it run into the corner or along the longer side, but never shrink it.`
          : `It must cover about ${pct}% of that wall's width. Do not make it smaller or larger than this.`
      )
    }
    if (h > 0) scale.push(`Its height is about ${Math.round((h / 205) * 100)}% of an interior door's height.`)
    lines.push(scale.join(' '))
  }
  return lines.join('\n')
}

/**
 * Optional "vision pre-pass": a cheap multimodal model measures the room (which sofas are there, how wide the free
 * wall is, perspective and walls) so the image prompt can be exact about removal, perspective and scale.
 */
export async function analyzeRoom(room: Buffer, mime: string, client: OpenRouterClient | null, analysis: { enabled: boolean; model: string }, product?: SofaSize, existing: ResolvedPolicy = 'sofas'): Promise<string> {
  const scene = await measureRoom(room, mime, client, analysis)
  return scene ? describeScene(scene, product, existing).slice(0, 1400) : ''
}

/**
 * The measurement alone (it depends on the photo, not on the sofa), so a job can keep it for the same photo: a second
 * and third picture of one room skip this round trip. `null` when switched off or when anything fails.
 * The photo should already be small (about 1024 px): measuring needs no detail, and on a slow route every byte counts.
 */
export async function measureRoom(room: Buffer, mime: string, client: OpenRouterClient | null, analysis: { enabled: boolean; model: string }, timeoutMs = 20_000): Promise<RoomScene | null> {
  if (!analysis.enabled || !client) return null
  try {
    const answer = await client.completeChat({
      models: [analysis.model],
      maxTokens: 1200,
      temperature: 0.1,
      json: true,
      // a reasoning model would spend the whole allowance thinking and stop mid-answer
      reasoning: 'low',
      timeoutMs,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: [{ type: 'text', text: 'Measure this room photo and answer with the JSON object.' }, { type: 'image_url', image_url: { url: `data:${mime};base64,${room.toString('base64')}` } }] },
      ],
    })
    return parseScene(answer)
  } catch {
    return null
  }
}
