/** One measured route from this server to an outside service. */
export interface Probe {
  id: string
  label: string
  ok: boolean
  status: number | null
  ms: number | null
  /** What the answer says about the route, in Persian. */
  note: string
}

export interface ProbeTarget {
  id: string
  label: string
  url: string
  headers?: Record<string, string>
}

/**
 * Calls each address once (15 s at most) and says what came back: a JSON answer means the route works; a web page means
 * something in between (a filter, a blocked edge) answered instead; no answer means the route is cut or too slow.
 */
export async function probe(targets: ProbeTarget[], fetchImpl: typeof fetch = fetch): Promise<Probe[]> {
  return Promise.all(targets.map(async (t) => {
    const started = Date.now()
    try {
      const res = await fetchImpl(t.url, { headers: t.headers, signal: AbortSignal.timeout(15_000) })
      const text = await res.text().catch(() => '')
      const ms = Date.now() - started
      let json = false
      try { JSON.parse(text); json = true } catch { /* a web page */ }
      if (!json) return { id: t.id, label: t.label, ok: false, status: res.status, ms, note: `به‌جای پاسخ سرویس، یک صفحهٔ وب برگشت (HTTP ${res.status}): مسیر فیلتر یا مسدود است.` }
      if (res.status === 401 || res.status === 403) return { id: t.id, label: t.label, ok: res.status !== 403 || !/relay key/.test(text), status: res.status, ms, note: /relay key/.test(text) ? 'رله کلید را نپذیرفت؛ کلید پنل و RELAY_KEY در Cloudflare باید یکی باشند.' : 'مسیر باز است؛ کلید یا توکن پذیرفته نشد.' }
      return { id: t.id, label: t.label, ok: res.ok, status: res.status, ms, note: res.ok ? (ms > 4000 ? 'وصل است ولی کند.' : 'وصل است.') : `پاسخ داد ولی با خطا (HTTP ${res.status}).` }
    } catch (e) {
      const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
      return { id: t.id, label: t.label, ok: false, status: null, ms: Date.now() - started, note: timeout ? 'در ۱۵ ثانیه پاسخی نیامد: مسیر قطع یا بسیار کند است.' : 'اتصال برقرار نشد: مسیر قطع است.' }
    }
  }))
}

/** How the server itself is doing: a short uptime after a crash or an out-of-memory kill shows up here. */
export function serverHealth() {
  const m = process.memoryUsage()
  return { uptimeSeconds: Math.round(process.uptime()), rssMb: Math.round(m.rss / 1048576), heapMb: Math.round(m.heapUsed / 1048576), node: process.version }
}
