import sharp from 'sharp'
import type { Metadata } from 'sharp'
import { projectSofaFootprint } from '../generation/perspective'
import type { RoomPerspective } from '../generation/perspective'
import { badRequest } from './errors'

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
export const MAX_EDGE = 2048
const ALLOWED = new Set(['jpeg', 'png', 'webp'])

export interface NormalizedImage {
  data: Buffer
  mime: 'image/jpeg'
  width: number
  height: number
}

/**
 * Validates by content (magic bytes via sharp, not the client's Content-Type), applies EXIF rotation,
 * strips metadata (GPS etc.), flattens transparency, downsizes to MAX_EDGE and re-encodes as JPEG.
 */
export async function normalizeUpload(input: Buffer): Promise<NormalizedImage> {
  if (input.length === 0) throw badRequest('EMPTY_FILE', 'فایل خالی است.')
  if (input.length > MAX_UPLOAD_BYTES) throw badRequest('FILE_TOO_LARGE', 'حجم عکس باید حداکثر ۱۰ مگابایت باشد.')

  let meta: Metadata
  try {
    meta = await sharp(input, { limitInputPixels: 80_000_000 }).metadata()
  } catch {
    throw badRequest('INVALID_IMAGE', 'این فایل یک عکس معتبر نیست.')
  }
  if (!meta.format || !ALLOWED.has(meta.format)) throw badRequest('UNSUPPORTED_TYPE', 'فقط JPG، PNG یا WebP پذیرفته می‌شود.')
  if ((meta.width ?? 0) < 100 || (meta.height ?? 0) < 100) throw badRequest('IMAGE_TOO_SMALL', 'عکس خیلی کوچک است؛ دست‌کم ۱۰۰ پیکسل لازم است.')

  const { data, info } = await sharp(input, { limitInputPixels: 80_000_000 })
    .rotate()
    .flatten({ background: '#ffffff' })
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer({ resolveWithObject: true })

  return { data, mime: 'image/jpeg', width: info.width, height: info.height }
}

/**
 * Model output is never trusted: it must decode, be reasonably large and is re-encoded.
 * If its aspect ratio drifted from the room photo, it is cover-cropped back to the photo's ratio.
 */
export async function finalizeResult(output: Buffer, target: { width: number; height: number }): Promise<NormalizedImage> {
  let meta: Metadata
  try {
    meta = await sharp(output).metadata()
  } catch {
    throw badRequest('INVALID_OUTPUT', 'خروجی مدل تصویر معتبر نبود.')
  }
  const w = meta.width ?? 0
  const h = meta.height ?? 0
  if (Math.max(w, h) < 512) throw badRequest('OUTPUT_TOO_SMALL', 'خروجی مدل بسیار کوچک بود.')

  const ratio = w / h
  const want = target.width / target.height
  let pipeline = sharp(output).flatten({ background: '#ffffff' })
  if (Math.abs(ratio - want) / want > 0.12) {
    const outW = Math.min(w, Math.round(Math.min(h, w / want) * want))
    const outH = Math.round(outW / want)
    pipeline = pipeline.resize({ width: outW, height: outH, fit: 'cover', position: 'centre' })
  }
  const { data, info } = await pipeline.jpeg({ quality: 90, mozjpeg: true }).toBuffer({ resolveWithObject: true })
  return { data, mime: 'image/jpeg', width: info.width, height: info.height }
}

/** Reference photos (product / fabric) are downsized before being sent to the model: less cost, faster. */
export async function prepareReference(input: Buffer, maxEdge = 1024): Promise<{ data: Buffer; mime: 'image/jpeg' }> {
  const data = await sharp(input, { limitInputPixels: 80_000_000 })
    .rotate()
    .flatten({ background: '#ffffff' })
    .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer()
  return { data, mime: 'image/jpeg' }
}

/** The photo mirrored left to right (a chaise shown on the other side). */
export async function mirrorImage(input: Buffer): Promise<Buffer> {
  return sharp(input).flop().jpeg({ quality: 90 }).toBuffer()
}

/** A drawing (an arrangement's plan) as a JPEG on white, for the image model. */
export async function svgToJpeg(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg)).flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toBuffer()
}

/**
 * SVG path data for an arrowhead pointing upward (along −Y), to be rotated by the turn angle.
 * Clamps the arrow length so the arrowhead stays visible inside the frame even near an edge,
 * and paints a white outline so it reads clearly over dark or patterned floors.
 */
function arrowSvg(cx: number, cy: number, width: number, height: number, r: number, turnDeg: number): string {
  const idealLen = Math.round(r * 2.5)
  const sw = Math.max(3, Math.round(r / 5))
  const headW = Math.max(12, Math.round(r * 0.72))
  const headH = Math.max(10, Math.round(r * 0.56))
  const margin = Math.max(8, Math.round(r * 0.3))
  const rad = (turnDeg * Math.PI) / 180
  const dx = Math.sin(rad)
  const dy = -Math.cos(rad)
  const maxX = dx > 1e-6 ? (width - margin - cx) / dx : dx < -1e-6 ? (margin - cx) / dx : Infinity
  const maxY = dy > 1e-6 ? (height - margin - cy) / dy : dy < -1e-6 ? (margin - cy) / dy : Infinity
  const space = Math.floor(Math.min(maxX, maxY))
  const len = Math.max(headH + 6, Math.min(idealLen, space))
  const tipY = -len
  return [
    `<g transform="translate(${cx},${cy}) rotate(${turnDeg})">`,
    // white outline for contrast
    `<line x1="0" y1="0" x2="0" y2="${tipY + headH}" stroke="#ffffff" stroke-width="${sw + 4}" stroke-linecap="round"/>`,
    `<polygon points="0,${tipY} ${-headW / 2},${tipY + headH} ${headW / 2},${tipY + headH}" fill="#ffffff" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"/>`,
    // red shaft
    `<line x1="0" y1="0" x2="0" y2="${tipY + headH}" stroke="#FF2D55" stroke-width="${sw}" stroke-linecap="round"/>`,
    // red arrowhead
    `<polygon points="0,${tipY} ${-headW / 2},${tipY + headH} ${headW / 2},${tipY + headH}" fill="#FF2D55" stroke="#FF2D55" stroke-width="1" stroke-linejoin="round"/>`,
    '</g>',
  ].join('')
}

/**
 * SVG path data for a projected perspective footprint rectangle on the floor plane, with the front (seat) edge
 * highlighted slightly stronger so the image model sees both exact depth/scale and the front/back axis.
 */
function footprintSvg(
  spot: { x: number; y: number; turn?: number },
  width: number,
  height: number,
  r: number,
  dimensions: { width: number; depth: number; height?: number },
  perspective?: Partial<RoomPerspective>
): string {
  const fp = projectSofaFootprint(spot, dimensions, width / Math.max(1, height), perspective)
  if (!fp) return ''
  const pts = fp.corners.map((c) => `${Math.round(c.x * width)},${Math.round(c.y * height)}`)
  const sw = Math.max(3, Math.round(r / 6))
  const [f0, f1] = [pts[2]!, pts[3]!]
  const [fx0, fy0] = f0.split(',').map(Number)
  const [fx1, fy1] = f1.split(',').map(Number)
  return [
    `<polygon points="${pts.join(' ')}" fill="#FF2D55" fill-opacity="0.14" stroke="#ffffff" stroke-width="${sw + 3}" stroke-linejoin="round" stroke-opacity="0.85"/>`,
    `<polygon points="${pts.join(' ')}" fill="none" stroke="#FF2D55" stroke-width="${sw}" stroke-linejoin="round" stroke-opacity="0.92"/>`,
    `<line x1="${fx0}" y1="${fy0}" x2="${fx1}" y2="${fy1}" stroke="#ffffff" stroke-width="${sw + 4}" stroke-linecap="round" stroke-opacity="0.9"/>`,
    `<line x1="${fx0}" y1="${fy0}" x2="${fx1}" y2="${fy1}" stroke="#FF2D55" stroke-width="${sw + 1}" stroke-linecap="round" stroke-opacity="0.95"/>`,
  ].join('')
}

/**
 * The picture with a ring and a dot where the customer tapped (x, y from 0 to 1): it only shows the image model a spot,
 * at a light size, the way a finger would point at it.
 *
 * When piece dimensions (and optional room perspective) are provided, also draws the piece's projected perspective
 * footprint on the floor and uses a compact centre ring so the ring does not spill forward outside the footprint.
 * When `turn` is given (degrees clockwise, 0 = up / away from camera), a red arrow is drawn from the ring's centre
 * pointing in that direction, so the image model knows which way the front of the piece should face.
 */
export async function markSpot(
  input: Buffer,
  spot: { x: number; y: number; turn?: number },
  maxEdge = 1024,
  options?: {
    dimensions?: { width: number; depth: number; height?: number }
    perspective?: Partial<RoomPerspective>
  }
): Promise<Buffer> {
  const { data, info } = await sharp(input).rotate().resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer({ resolveWithObject: true })
  const r = Math.round(Math.max(info.width, info.height) * 0.035)
  const [cx, cy] = [Math.round(spot.x * info.width), Math.round(spot.y * info.height)]
  const footprintPart = options?.dimensions ? footprintSvg(spot, info.width, info.height, r, options.dimensions, options.perspective) : ''
  const ringR = footprintPart ? Math.max(8, Math.round(r * 0.42)) : r
  const arrowPart = spot.turn !== undefined ? arrowSvg(cx, cy, info.width, info.height, r, spot.turn) : ''
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}">${footprintPart}${arrowPart}<circle cx="${cx}" cy="${cy}" r="${ringR}" fill="none" stroke="#ffffff" stroke-width="${Math.max(3, ringR / 3)}"/><circle cx="${cx}" cy="${cy}" r="${ringR}" fill="none" stroke="#FF2D55" stroke-width="${Math.max(2, ringR / 5)}"/><circle cx="${cx}" cy="${cy}" r="${Math.max(3, ringR / 4)}" fill="#FF2D55"/></svg>`)
  return sharp(data).composite([{ input: svg, top: 0, left: 0 }]).jpeg({ quality: 88 }).toBuffer()
}
