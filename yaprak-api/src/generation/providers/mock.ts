import sharp from 'sharp'
import { ProviderError } from './types'
import type { ImageProvider, ProviderRequest, ProviderResult } from './types'

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new ProviderError('TIMEOUT', 'aborted'))
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(new ProviderError('TIMEOUT', 'aborted')) }, { once: true })
  })

/**
 * Offline stand-in for the image model: draws a simple sofa silhouette in the fabric colour onto the room photo.
 * It exists so the whole flow (upload -> job -> polling -> before/after) runs without an API key and in CI.
 */
export class MockProvider implements ImageProvider {
  readonly name = 'mock'
  constructor(private readonly delayMs = 2500) {}

  async limits() {
    return { maxReferences: 14 }
  }

  async generate(req: ProviderRequest): Promise<ProviderResult> {
    await sleep(this.delayMs, req.signal)

    const room = req.images.find((i) => i.role === 'room')
    if (!room) throw new ProviderError('INVALID_REQUEST', 'room image missing')

    const hex = /main colour (#[0-9A-Fa-f]{6})/.exec(req.prompt)?.[1] ?? '#8A8F7A'
    const { width = 1024, height = 768 } = await sharp(room.data).metadata()

    // a studio render: one block per piece, where the prompt says it stands, in its fabric colour
    if (req.images.some((i) => i.role === 'guide')) {
      const blocks = req.prompt.split(/\n(?=\d+\. ")/).slice(1).map((part) => {
        const m = /spanning (\d+)-(\d+)% from the left edge and (\d+)-(\d+)% from the top/.exec(part)
        const c = /main colour (#[0-9A-Fa-f]{6})/.exec(part)?.[1] ?? '#8A8F7A'
        if (!m) return ''
        const [x0, x1, y0, y1] = m.slice(1).map(Number)
        return `<rect x="${(x0 / 100) * width}" y="${(y0 / 100) * height}" width="${((x1 - x0) / 100) * width}" height="${((y1 - y0) / 100) * height}" rx="${width * 0.012}" fill="${c}" stroke="rgba(0,0,0,0.25)"/>`
      })
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${blocks.join('')}</svg>`
      const image = await sharp(room.data).composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).jpeg({ quality: 90 }).toBuffer()
      return { image, mime: 'image/jpeg', model: 'mock-compositor' }
    }

    const w = Math.round(width * 0.56)
    const h = Math.round(height * 0.3)
    const x = Math.round((width - w) / 2)
    const y = Math.round(height * 0.84 - h)
    const arm = Math.round(w * 0.11)
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs><filter id="b"><feGaussianBlur stdDeviation="${Math.round(width * 0.012)}"/></filter></defs>
  <ellipse cx="${x + w / 2}" cy="${y + h + h * 0.04}" rx="${w * 0.52}" ry="${h * 0.1}" fill="rgba(20,16,10,0.35)" filter="url(#b)"/>
  <rect x="${x + arm * 0.6}" y="${y}" width="${w - arm * 1.2}" height="${h * 0.55}" rx="${h * 0.16}" fill="${hex}"/>
  <rect x="${x}" y="${y + h * 0.25}" width="${arm}" height="${h * 0.75}" rx="${h * 0.14}" fill="${hex}"/>
  <rect x="${x + w - arm}" y="${y + h * 0.25}" width="${arm}" height="${h * 0.75}" rx="${h * 0.14}" fill="${hex}"/>
  <rect x="${x + arm * 0.5}" y="${y + h * 0.5}" width="${w - arm}" height="${h * 0.42}" rx="${h * 0.1}" fill="${hex}"/>
  <rect x="${x + arm * 0.5}" y="${y + h * 0.5}" width="${w - arm}" height="${h * 0.42}" rx="${h * 0.1}" fill="rgba(255,255,255,0.12)"/>
</svg>`

    const image = await sharp(room.data)
      .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
      .jpeg({ quality: 90 })
      .toBuffer()
    return { image, mime: 'image/jpeg', model: 'mock-compositor' }
  }
}
