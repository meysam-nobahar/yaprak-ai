/**
 * A Cloudflare Worker that forwards the Bot API to api.telegram.org, for servers that cannot reach Telegram (Iran).
 * The owner pastes it into their own Cloudflare account and sets RELAY_KEY; the panel shows this text with a copy button.
 */
export const RELAY_WORKER = `// Yaprak · Telegram relay (Cloudflare Worker)
// Settings > Variables: add a secret named RELAY_KEY with the same value you enter in the Yaprak panel.
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    // only the Bot API and its files; nothing else is forwarded
    if (!/^\\/(file\\/)?bot\\d+:[\\w-]+\\//.test(url.pathname)) return new Response('not found', { status: 404 })
    if (!env.RELAY_KEY || request.headers.get('x-relay-key') !== env.RELAY_KEY) return new Response('forbidden', { status: 403 })
    const target = 'https://api.telegram.org' + url.pathname + url.search
    const headers = new Headers(request.headers)
    headers.delete('x-relay-key')
    headers.delete('host')
    return fetch(target, { method: request.method, headers, body: request.method === 'GET' ? undefined : request.body })
  },
}
`
