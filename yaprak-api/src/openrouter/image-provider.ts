import { ProviderError } from '../generation/providers/types'
import type { ImageProvider, ProviderErrorCode, ProviderImage, ProviderRequest, ProviderResult } from '../generation/providers/types'
import { imageModel } from './catalog'
import type { Quality, Resolution } from './catalog'
import { OpenRouterError } from './errors'
import type { ImageModelInfo, OpenRouterClient } from './client'

const KIND_TO_CODE: Record<OpenRouterError['kind'], ProviderErrorCode> = {
  AUTH: 'AUTH',
  QUOTA: 'QUOTA',
  MODERATION: 'SAFETY_BLOCKED',
  RATE_LIMIT: 'RATE_LIMIT',
  TIMEOUT: 'TIMEOUT',
  UNAVAILABLE: 'UNAVAILABLE',
  ROUTE: 'ROUTE',
  RELAY: 'RELAY',
  BAD_REQUEST: 'INVALID_REQUEST',
  NO_OUTPUT: 'NO_IMAGE',
}

export const toProviderError = (e: unknown): ProviderError => {
  if (e instanceof ProviderError) return e
  if (e instanceof OpenRouterError) return new ProviderError(KIND_TO_CODE[e.kind], e.message)
  return new ProviderError('UNKNOWN', e instanceof Error ? e.message : 'unknown error')
}

/** "16:9" -> 1.777…; "auto" and anything unreadable -> null. */
const ratioOf = (s: string): number | null => {
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(s)
  return m ? Number(m[1]) / Number(m[2]) : null
}

/** The supported aspect ratio closest to the photo's own (compared on a log scale, so 2:1 and 1:2 are equally far from 1:1). */
export function nearestAspectRatio(width: number, height: number, supported: string[]): string | undefined {
  const want = Math.log(width / height)
  let best: { value: string; d: number } | undefined
  for (const v of supported) {
    const r = ratioOf(v)
    if (!r) continue
    const d = Math.abs(Math.log(r) - want)
    if (!best || d < best.d) best = { value: v, d }
  }
  return best?.value
}

const TIER_ORDER = ['512', '768', '1K', '1.5K', '2K', '4K']
const tierRank = (t: string) => TIER_ORDER.indexOf(t)

/** The resolution to ask for: the wanted tier if the model has it, else the nearest one below, else the lowest above. */
export function pickResolution(wanted: Resolution, supported: string[]): string | undefined {
  if (supported.length === 0) return undefined
  const target = wanted === 'auto' ? '2K' : wanted
  if (supported.includes(target)) return target
  const ranked = supported.filter((s) => tierRank(s) >= 0).sort((a, b) => tierRank(a) - tierRank(b))
  const below = ranked.filter((s) => tierRank(s) < tierRank(target))
  return below.at(-1) ?? ranked[0]
}

export function pickQuality(wanted: Quality, supported: string[]): string | undefined {
  if (supported.length === 0) return undefined
  const target = wanted === 'auto' ? 'high' : wanted
  return supported.includes(target) ? target : undefined
}

/**
 * Keeps the room photo and as many reference photos as the model allows. When some must go, the extra fabric
 * close-ups leave first, then the extra product photos, so one view of the piece and one of the fabric always stay.
 */
export function fitReferences(images: ProviderImage[], max: number): ProviderImage[] {
  if (images.length <= max) return images
  const keep = new Set(images)
  const drop = (role: ProviderImage['role']) => {
    const same = images.filter((i) => i.role === role && keep.has(i))
    // never drop the first of its kind
    for (let i = same.length - 1; i >= 1 && keep.size > max; i--) keep.delete(same[i]!)
  }
  drop('fabric')
  drop('product')
  // still too many (a tiny model limit): cut from the end, but the room photo stays
  const rest = images.filter((i) => keep.has(i))
  while (rest.length > max && rest.length > 1) rest.pop()
  return rest
}

export interface OpenRouterImageOptions {
  client: OpenRouterClient
  model: string
  /** Tried once when the main model is down or returns no picture. */
  fallbackModel?: string
  quality: Quality
  resolution: Resolution
}

/** Image editing through OpenRouter's dedicated image API, shaped to what each model says it supports. */
export class OpenRouterImageProvider implements ImageProvider {
  readonly name = 'openrouter'

  constructor(private readonly opts: OpenRouterImageOptions) {}

  private async info(model: string): Promise<ImageModelInfo | undefined> {
    return (await this.opts.client.imageModels()).get(model)
  }

  async limits(): Promise<{ maxReferences: number }> {
    const live = (await this.info(this.opts.model))?.maxReferences
    return { maxReferences: live ?? imageModel(this.opts.model)?.maxReferences ?? 3 }
  }

  async generate(req: ProviderRequest): Promise<ProviderResult> {
    const { fallbackModel } = this.opts
    // on a retry the fallback goes first: the main model just failed or ran out of time, and the customer is waiting
    const swap = req.preferFallback && fallbackModel && fallbackModel !== this.opts.model
    const model = swap ? fallbackModel : this.opts.model
    const second = swap ? this.opts.model : fallbackModel
    try {
      return await this.once(model, req)
    } catch (e) {
      const err = toProviderError(e)
      const canFallBack = second && second !== model && (err.code === 'UNAVAILABLE' || err.code === 'NO_IMAGE') && !req.signal?.aborted
      if (!canFallBack) throw err
      return this.once(second, req)
    }
  }

  private async once(model: string, req: ProviderRequest): Promise<ProviderResult> {
    const info = await this.info(model)
    const max = info?.maxReferences ?? imageModel(model)?.maxReferences ?? 3
    const refs = fitReferences(req.images, max)
    try {
      const out = await this.opts.client.generateImage({
        model,
        prompt: req.prompt,
        references: refs.map((i) => ({ mime: i.mime, data: i.data })),
        aspectRatio: req.size && info ? nearestAspectRatio(req.size.width, req.size.height, info.aspectRatios) : undefined,
        resolution: info ? pickResolution(this.opts.resolution, info.resolutions) : undefined,
        quality: info ? pickQuality(this.opts.quality, info.qualities) : undefined,
        signal: req.signal,
        timeoutMs: req.timeoutMs,
      })
      return { image: out.image, mime: out.mime, model: out.model, costUsd: out.costUsd }
    } catch (e) {
      throw toProviderError(e)
    }
  }
}
