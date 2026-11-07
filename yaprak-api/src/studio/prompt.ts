import { effectiveDimensions } from '../catalog/categories'
import { fabricTraits } from '../generation/prompts'
import type { ImageRole } from '../generation/prompts'
import { sanitizeNotes } from '../lib/sanitize'
import type { StudioJobInfo, StudioJobPiece } from './types'

/** Bump on any wording change, so studio results can be compared per version. */
export const STUDIO_PROMPT_VERSION = 'studio-v1.0.0'

export type StudioImageRole = ImageRole

/** How many photos of each piece and of its fabric to send, so the whole request stays within the model's limit. */
export function allocateStudioReferences(pieces: Pick<StudioJobPiece, 'fabric' | 'product'>[], maxReferences: number): { product: number; fabric: number }[] {
  const free = Math.max(0, maxReferences - 2)
  // one fabric close-up per upholstered piece, while there is room for it
  let left = free
  const fabric = pieces.map((p): number => (p.fabric && p.fabric.images.length > 0 && left > 0 ? (left--, 1) : 0))
  const product = pieces.map(() => 0)
  // hand out product photos one round at a time (at most three per piece), so no piece is left without one
  for (let round = 0; round < 3 && left > 0; round++) {
    pieces.forEach((p, i) => {
      if (left > 0 && product[i] === round && p.product.images.length > round) { product[i]++; left-- }
    })
  }
  return pieces.map((_p, i) => ({ product: product[i], fabric: fabric[i] }))
}

const plain = (s: string, max = 60) => s.replace(/["\n\r`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
const pct = (n: number) => Math.round(n * 100)

/** Wording for where a piece's front points, from its turn relative to the camera. */
export function facing(turn: number): string {
  const t = ((turn % 360) + 540) % 360 - 180
  const a = Math.abs(t)
  const side = t > 0 ? 'left' : 'right'
  if (a <= 15) return 'its front faces the camera'
  if (a <= 60) return `seen at three-quarters, its front turned towards the picture's ${side}`
  if (a <= 120) return `seen from the side, its front pointing to the picture's ${side}`
  if (a <= 165) return `seen mostly from behind, its front turned away and to the picture's ${side}`
  return 'seen from behind, its front facing away from the camera'
}

export function kind(p: Pick<StudioJobPiece, 'product' | 'guidance'>): string {
  const base = { sofa: 'sofa', chair: 'armchair', table: 'table', storage: 'storage unit' }[p.product.category]
  return plain(p.guidance?.kind || base, 60)
}

export function size(p: Pick<StudioJobPiece, 'product' | 'guidance'>): string {
  const d = effectiveDimensions(p.product, p.guidance)
  if (!d || !(d.width > 0)) return ''
  return `, about ${[d.width, d.depth, d.height].filter((n) => n > 0).join(' x ')} cm (width x depth x height)`
}

export interface StudioPromptInput {
  info: StudioJobInfo
  /** Photos actually attached per piece, in the order of info.pieces. */
  counts: { product: number; fabric: number }[]
}

export function buildStudioPrompt({ info, counts }: StudioPromptInput): { text: string; version: string; imageRoles: StudioImageRole[] } {
  const stage = Boolean(info.stage)
  const mask = info.method === 'mask'
  const roles: StudioImageRole[] = ['room', 'guide']
  const list = [
    stage
      ? '- Image 1: a plain 3D render of an empty photo studio (floor and seamless backdrop). This is the BASE for the camera angle, framing and floor plane.'
      : "- Image 1: the real room photograph. This is the BASE image that you edit.",
    mask
      ? '- Image 2: the LAYOUT GUIDE: the same frame with a flat colour silhouette for every piece, showing exactly where it stands, how big it is and which way it faces. It is a guide only; never paint its flat colours into the result.'
      : '- Image 2: the LAYOUT GUIDE: the same frame with plain grey placeholder volumes, showing exactly where each piece stands, how big it is and which way it faces. The placeholders are simplified blocks; never copy their grey colour or blocky shape into the result.',
  ]

  // number the reference photos in the order they are attached
  let n = 2
  const blocks = info.pieces.map((p, i) => {
    const c = counts[i] ?? { product: 0, fabric: 0 }
    const refs = c.product > 0 ? (c.product === 1 ? `image ${n + 1}` : `images ${n + 1}-${n + c.product}`) : ''
    if (c.product > 0) {
      list.push(`- ${c.product === 1 ? `Image ${n + 1}` : `Images ${n + 1}-${n + c.product}`}: reference photos of piece ${i + 1} ("${plain(p.product.name)}"). Copy this exact design.`)
      roles.push(...Array<StudioImageRole>(c.product).fill('product'))
      n += c.product
    }
    let fabricLine = 'Materials: exactly as in its reference photos.'
    if (p.fabric && c.fabric > 0) {
      list.push(`- Image ${n + 1}: close-up of the fabric for piece ${i + 1}. Copy its weave, texture and colour.`)
      roles.push('fabric')
      n += 1
      fabricLine = `Upholstery: the fabric "${plain(p.fabric.name)}" from image ${n} (main colour ${p.fabric.hex.toUpperCase()}; ${fabricTraits(p.fabric.properties)}) on every upholstered surface; legs and frame keep the materials of the reference photos.`
    } else if (p.fabric) {
      fabricLine = `Upholstery: the fabric "${plain(p.fabric.name)}" (main colour ${p.fabric.hex.toUpperCase()}; ${fabricTraits(p.fabric.properties)}).`
    }
    const where = `${mask && p.color ? `the ${p.color.name} silhouette` : 'the placeholder'} spanning ${pct(p.region.x0)}-${pct(p.region.x1)}% from the left edge and ${pct(p.region.y0)}-${pct(p.region.y1)}% from the top edge of image 2`
    const notes = (p.product.aiNotes ?? '').replace(/["`]/g, "'").replace(/\s+/g, ' ').trim().slice(0, 400)
    return [
      `${i + 1}. "${plain(p.product.name)}": ${kind(p)}${size(p)}.`,
      `   Position: ${where}; ${facing(p.turn)}.${p.mirror ? ' It is the mirror image of the reference (the chaise or open end is on the other side).' : ''}`,
      `   Design: ${refs ? `follow ${refs}` : `no reference photo; use a typical contemporary ${kind(p)}`}.${notes ? ` ${notes}` : ''}`,
      `   ${fabricLine}`,
    ].join('\n')
  })

  const order = [...info.pieces.map((p, i) => ({ i, d: p.distance }))].sort((a, b) => a.d - b.d).map((x) => `piece ${x.i + 1}`)
  const orderLine = info.pieces.length > 1 ? `\n   Front to back: ${order.join(', then ')}. Nearer pieces may hide parts of farther ones, exactly as in image 2.` : ''

  const baseRule = stage
    ? 'Base: turn the render into a real photographic studio: a seamless matte paper backdrop, a smooth light floor, large soft light from one side and a gentle fill. Keep the camera height, angle, lens and framing of image 1. Nothing else in the frame besides the pieces.'
    : info.removeExisting
      ? 'Base: keep image 1 as it is (walls, floor, windows, curtains, rugs, plants, decor, camera, perspective, grain, white balance and aspect ratio). Remove the sofas, armchairs and tables already in the photo that stand where the new pieces go or would compete with them, and rebuild the floor, rug, wall and shadows behind them as if they had never been there.'
      : 'Base: keep image 1 exactly as it is, including the furniture already in it (walls, floor, windows, decor, camera, perspective, grain, white balance and aspect ratio). The new pieces are additions.'

  const toneLine = info.stage ? `\nBackdrop tone: ${{ light: 'soft warm white', warm: 'warm sand beige', stone: 'pale stone grey' }[info.stage]}.` : ''
  const notes = sanitizeNotes(info.notes)

  const text = `You are a professional interior photographer's retoucher working for the furniture brand Yaprak.

GOAL
A designer has arranged furniture ${stage ? 'in an empty studio' : "in a real room photograph"}; image 2 shows the arrangement. Produce one photorealistic photograph of ${stage ? 'a professional furniture studio shot' : 'the same room'} in which every piece listed below stands exactly where the arrangement puts it.${toneLine}

ATTACHED IMAGES (in this exact order)
${list.join('\n')}

PIECES
${blocks.join('\n')}

HOW TO EDIT
1. Placement is fixed by image 2: each piece covers the same area, at the same size, with the same orientation.${orderLine}
   Do not move, resize, rotate, mirror, add or leave out any piece.
2. Shape fidelity: build every piece from its own reference photos (silhouette, proportions, cushions, arms, legs, base, chaise side). The guide only gives position and rough size; its simplified shape is not the design.
3. ${baseRule}
4. Fabric: apply each piece's fabric at a realistic weave scale, following seams, piping, folds and cushion shapes, with the colour true under the scene's light.
5. Light: one consistent light for the whole picture, matching ${stage ? 'the studio light' : 'the light already in the room'}. Soft contact shadows under every piece and ambient occlusion where pieces meet the floor and each other; nothing floats.
6. Output: one photorealistic image with the same framing and aspect ratio as image 1. No text, labels, borders, watermarks, colour silhouettes, grey blocks, collages or before/after layouts.
${notes ? `\nDESIGNER NOTES (follow when they do not conflict with the rules above)\n"""\n${notes}\n"""` : ''}`

  return { text: text.trim(), version: STUDIO_PROMPT_VERSION, imageRoles: roles }
}
