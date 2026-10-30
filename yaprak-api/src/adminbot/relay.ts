/**
 * A Cloudflare Worker that forwards Telegram's Bot API and OpenRouter's API, for a server in Iran: Telegram is
 * unreachable from there and the route to OpenRouter is filtered and unstable. The owner pastes it into their own
 * Cloudflare account and sets RELAY_KEY; the panel shows this text with a copy button.
 */
export const RELAY_WORKER = `// Yaprak · relay for Telegram and OpenRouter (Cloudflare Worker)
// Settings > Variables: add a secret named RELAY_KEY with the same value you enter in the Yaprak panel.
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    // only Telegram's Bot API (and its files) and OpenRouter's API; nothing else is forwarded
    let target
    if (/^\\/(file\\/)?bot\\d+:[\\w-]+\\//.test(url.pathname)) target = 'https://api.telegram.org' + url.pathname + url.search
    else if (url.pathname.startsWith('/openrouter/api/')) target = 'https://openrouter.ai' + url.pathname.slice('/openrouter'.length) + url.search
    else return new Response('not found', { status: 404 })
    if (!env.RELAY_KEY || request.headers.get('x-relay-key') !== env.RELAY_KEY) return new Response(JSON.stringify({ error: { code: 403, message: 'relay key mismatch' } }), { status: 403, headers: { 'content-type': 'application/json' } })
    const headers = new Headers(request.headers)
    headers.delete('x-relay-key')
    headers.delete('host')
    return fetch(target, { method: request.method, headers, body: request.method === 'GET' ? undefined : request.body })
  },
}
`
