import { afterEach, describe, expect, it, vi } from 'vitest'
import { httpGenerationService } from '@/services/generation.service'

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
const job = (status: string, extra: object = {}) => ({ id: 'gen_1', status, stage: status === 'succeeded' ? 'done' : 'composing', progress: 60, result: null, error: null, ...extra })
const request = { productId: 'prd-chilan', fabricId: 'fab-8541', notes: '', roomPhoto: { url: '/r.jpg', label: 'اتاق', isSample: false, uploadId: 'up_1', uploadUrl: '/files/rooms/up_1.jpg' } }

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('waiting for a picture on a weak connection', () => {
  it('a missed status check is not a failure: it keeps waiting and gets the picture', async () => {
    vi.useFakeTimers()
    const answers: (() => Response)[] = [
      () => ok(job('running')), // the job is created
      () => { throw new TypeError('Failed to fetch') }, // a dropped check
      () => new Response('<html>502</html>', { status: 502 }), // the server restarting behind its proxy
      () => ok(job('succeeded', { result: { imageUrl: '/files/generated/gen_1.jpg', durationMs: 42_000 } })),
    ]
    vi.stubGlobal('fetch', vi.fn(async () => answers.shift()!()))
    const done = httpGenerationService.generate(request, 1)
    await vi.advanceTimersByTimeAsync(10_000)
    const result = await done
    expect(result.imageUrl).toContain('gen_1.jpg')
    expect(result.processingSeconds).toBe(42)
  })

  it('only a long silence ends the wait, and then it says the picture may still arrive', async () => {
    vi.useFakeTimers()
    let first = true
    vi.stubGlobal('fetch', vi.fn(async () => { if (first) { first = false; return ok(job('running')) } throw new TypeError('Failed to fetch') }))
    const done = httpGenerationService.generate(request, 1).catch((e) => e)
    await vi.advanceTimersByTimeAsync(90_000)
    const err = await done
    expect(err.code).toBe('NETWORK')
    expect(err.message).toContain('پیش‌نمایش‌های من')
  })
})
