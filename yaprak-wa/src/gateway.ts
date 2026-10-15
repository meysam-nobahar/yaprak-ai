export type GatewayState = 'starting' | 'qr' | 'connected' | 'disconnected'

export interface Outgoing {
  id: string
  /** 989121234567 (no plus sign). */
  to: string
  kind: 'text' | 'image'
  text: string
  fileUrl: string | null
  filename: string | null
}

/** Why a delivery failed. `permanent` means trying again will not help (the number is not on WhatsApp). */
export class DeliverError extends Error {
  constructor(
    message: string,
    readonly permanent = false
  ) {
    super(message)
  }
}

/** The small surface the loop needs from WhatsApp. The real one is built on open-wa (client.ts). */
export interface WaClient {
  state(): GatewayState
  phone(): string | undefined
  qr(): string | undefined
  deliver(m: Outgoing, getFile: (url: string) => Promise<Buffer>): Promise<void>
}

export interface GatewayDeps {
  /** Base address of the Yaprak API, e.g. https://app.example.ir */
  apiUrl: string
  key: string
  client: WaClient
  fetchFn?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  /** 0..1, added on top of the server's gap so sends do not look machine-regular. */
  random?: () => number
  log?: (line: string) => void
}

const CAP_SECONDS = 15

/**
 * Takes messages from the Yaprak outbox one at a time and sends them. It decides nothing about speed: the server
 * answers every claim with how long to wait, and answers "nothing" when the hourly cap is reached.
 */
export class Gateway {
  private readonly fetchFn: typeof fetch
  private readonly sleep: (ms: number) => Promise<void>
  private readonly random: () => number
  private readonly log: (line: string) => void
  private stopped = false

  constructor(private readonly d: GatewayDeps) {
    this.fetchFn = d.fetchFn ?? fetch
    this.sleep = d.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)))
    this.random = d.random ?? Math.random
    this.log = d.log ?? ((l) => console.log(`[wa] ${l}`))
  }

  stop() {
    this.stopped = true
  }

  private async api<T>(path: string, body: object = {}): Promise<T> {
    const res = await this.fetchFn(`${this.d.apiUrl.replace(/\/+$/, '')}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-gateway-key': this.d.key }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) })
    if (res.status === 401) throw new Error('کلید اتصال درست نیست (401)؛ کلید را در پنل دوباره بسازید.')
    if (!res.ok) throw new Error(`API answered ${res.status}`)
    return (await res.json()) as T
  }

  private async getFile(url: string): Promise<Buffer> {
    const res = await this.fetchFn(`${this.d.apiUrl.replace(/\/+$/, '')}${url}`, { signal: AbortSignal.timeout(30_000) })
    if (!res.ok) throw new DeliverError(`فایل تصویر خوانده نشد (${res.status})`, res.status === 404)
    return Buffer.from(await res.arrayBuffer())
  }

  /** One round: report status, take a message if the server allows, send it, report the result. Returns seconds to wait. */
  async tick(): Promise<number> {
    const state = this.d.client.state()
    await this.api('/api/wa-gateway/heartbeat', { state, ...(this.d.client.phone() ? { phone: this.d.client.phone() } : {}), ...(state === 'qr' && this.d.client.qr() ? { qr: this.d.client.qr() } : {}) })
    if (state !== 'connected') return 5

    const { message, waitSeconds } = await this.api<{ message: Outgoing | null; waitSeconds: number }>('/api/wa-gateway/claim')
    if (!message) return Math.min(waitSeconds, CAP_SECONDS)

    try {
      await this.d.client.deliver(message, (u) => this.getFile(u))
      await this.api(`/api/wa-gateway/${message.id}/result`, { ok: true })
      this.log(`sent ${message.id}`)
    } catch (e) {
      const error = e instanceof Error ? e.message : 'ارسال نشد'
      const permanent = e instanceof DeliverError && e.permanent
      this.log(`failed ${message.id}: ${error}`)
      await this.api(`/api/wa-gateway/${message.id}/result`, { ok: false, error, permanent })
    }
    return Math.min(CAP_SECONDS, waitSeconds + Math.round(this.random() * 5))
  }

  async run(): Promise<void> {
    while (!this.stopped) {
      let wait = 10
      try {
        wait = await this.tick()
      } catch (e) {
        this.log(`error: ${e instanceof Error ? e.message : String(e)}`)
      }
      await this.sleep(wait * 1000)
    }
  }
}
