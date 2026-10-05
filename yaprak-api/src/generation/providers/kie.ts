import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { ProviderError } from './types'
import type { ImageProvider, ProviderRequest, ProviderResult } from './types'

interface KieEnvelope<T> { code?: number; msg?: string; success?: boolean; data?: T }
interface KieUpload { downloadUrl?: string; fileUrl?: string }
interface KieTask { taskId?: string; state?: string; resultJson?: string; failMsg?: string; failCode?: string }

export interface KieOptions {
  apiKey: string
  model: string
  baseUrl?: string
  uploadUrl?: string
  pollMs?: number
  /** JSON file that remembers uploaded images (KIE keeps them ~3 days); saves upload quota. */
  cacheFile?: string
  fetchImpl?: typeof fetch
}

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

/**
 * KIE.AI (Nano Banana Edit) over REST: upload each image to KIE's temp file host (public URLs are required),
 * create a task, poll until success, download the result.
 */
export class KieProvider implements ImageProvider {
  readonly name = 'kie'
  private readonly baseUrl: string
  private readonly uploadUrl: string
  private readonly pollMs: number
  private readonly doFetch: typeof fetch
  private readonly cache = new Map<string, { url: string; expires: number }>()

  constructor(private readonly opts: KieOptions) {
    if (opts.cacheFile) {
      try {
        for (const [k, v] of Object.entries(JSON.parse(readFileSync(opts.cacheFile, 'utf8')) as Record<string, { url: string; expires: number }>)) this.cache.set(k, v)
      } catch { /* first run */ }
    }
    this.baseUrl = (opts.baseUrl ?? 'https://api.kie.ai').replace(/\/+$/, '')
    this.uploadUrl = (opts.uploadUrl ?? 'https://kieai.redpandaai.co').replace(/\/+$/, '')
    this.pollMs = opts.pollMs ?? 3000
    this.doFetch = opts.fetchImpl ?? fetch
  }

  private async call<T>(url: string, init: RequestInit, signal?: AbortSignal): Promise<T> {
    let res: Response
    try {
      res = await this.doFetch(url, { ...init, headers: { authorization: `Bearer ${this.opts.apiKey}`, 'content-type': 'application/json', ...init.headers }, signal })
    } catch (e) {
      if (signal?.aborted || (e instanceof Error && e.name === 'AbortError')) throw new ProviderError('TIMEOUT', 'request timed out')
      throw new ProviderError('UNAVAILABLE', e instanceof Error ? e.message : 'network error')
    }
    const json = (await res.json().catch(() => ({}))) as KieEnvelope<T>
    const code = json.code ?? res.status
    if (/free users can upload|upload limit|quota/i.test(json.msg ?? '')) throw new ProviderError('QUOTA', json.msg ?? 'upload quota exhausted')
    if (res.status === 429 || code === 429) throw new ProviderError('RATE_LIMIT', json.msg ?? 'rate limited')
    if (res.status === 401 || code === 401) throw new ProviderError('INVALID_REQUEST', 'KIE api key rejected')
    if (code === 402) throw new ProviderError('INVALID_REQUEST', 'KIE credits exhausted')
    if (res.status >= 500 || code >= 500) throw new ProviderError('UNAVAILABLE', json.msg ?? `HTTP ${res.status}`)
    if (!res.ok || code !== 200) throw new ProviderError('INVALID_REQUEST', json.msg ?? `HTTP ${res.status}`)
    return json.data as T
  }

  private async upload(img: ProviderRequest['images'][number], index: number, signal?: AbortSignal): Promise<string> {
    if (img.url) return img.url
    const hash = createHash('sha256').update(img.data).digest('hex')
    const hit = this.cache.get(hash)
    if (hit && hit.expires > Date.now()) return hit.url
    const ext = EXT[img.mime] ?? 'jpg'
    const data = await this.call<KieUpload>(
      `${this.uploadUrl}/api/file-base64-upload`,
      { method: 'POST', body: JSON.stringify({ base64Data: `data:${img.mime};base64,${img.data.toString('base64')}`, uploadPath: 'yaprak', fileName: `${Date.now()}-${index}.${ext}` }) },
      signal
    )
    const url = data?.downloadUrl ?? data?.fileUrl
    if (!url) throw new ProviderError('UNAVAILABLE', 'upload returned no url')
    this.cache.set(hash, { url, expires: Date.now() + 40 * 3600 * 1000 })
    if (this.opts.cacheFile) {
      try { writeFileSync(this.opts.cacheFile, JSON.stringify(Object.fromEntries(this.cache))) } catch { /* cache is best effort */ }
    }
    return url
  }

  async generate(req: ProviderRequest): Promise<ProviderResult> {
    const urls = await Promise.all(req.images.map((img, i) => this.upload(img, i, req.signal)))

    const created = await this.call<KieTask>(
      `${this.baseUrl}/api/v1/jobs/createTask`,
      { method: 'POST', body: JSON.stringify({ model: this.opts.model, input: { prompt: req.prompt.slice(0, 5000), image_urls: urls, output_format: 'jpeg', aspect_ratio: 'auto' } }) },
      req.signal
    )
    if (!created?.taskId) throw new ProviderError('UNAVAILABLE', 'no task id returned')

    for (;;) {
      if (req.signal?.aborted) throw new ProviderError('TIMEOUT', 'request timed out')
      await new Promise((r) => setTimeout(r, this.pollMs))
      const t = await this.call<KieTask>(`${this.baseUrl}/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(created.taskId)}`, { method: 'GET' }, req.signal)
      if (t?.state === 'success') {
        let resultUrl: string | undefined
        try { resultUrl = (JSON.parse(t.resultJson ?? '{}') as { resultUrls?: string[] }).resultUrls?.[0] } catch { /* handled below */ }
        if (!resultUrl) throw new ProviderError('NO_IMAGE', 'task finished without an image')
        const img = await this.doFetch(resultUrl, { signal: req.signal }).catch(() => { throw new ProviderError('UNAVAILABLE', 'result download failed') })
        if (!img.ok) throw new ProviderError('UNAVAILABLE', `result download HTTP ${img.status}`)
        return { image: Buffer.from(await img.arrayBuffer()), mime: img.headers.get('content-type')?.split(';')[0] || 'image/jpeg', model: this.opts.model }
      }
      if (t?.state === 'fail') {
        const msg = t.failMsg ?? 'generation failed'
        throw new ProviderError(/safety|policy|nsfw|prohibit/i.test(msg) ? 'SAFETY_BLOCKED' : 'UNKNOWN', msg)
      }
    }
  }
}
