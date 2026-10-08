import type { FastifyReply, FastifyRequest } from 'fastify'

/** Switches the reply to server-sent events and returns a writer plus a function that ends the stream. */
export function openSse(req: FastifyRequest, reply: FastifyReply, allowedOrigins: string[]) {
  const controller = new AbortController()
  reply.hijack()
  const res = reply.raw
  // Abort upstream work only when the client really went away (not when the request body finished).
  res.on('close', () => { if (!res.writableFinished) controller.abort() })
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-store',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
    ...(req.headers.origin && allowedOrigins.includes(req.headers.origin) ? { 'access-control-allow-origin': req.headers.origin, vary: 'origin' } : {}),
  })
  return {
    signal: controller.signal,
    send: (obj: unknown) => res.write(`data: ${JSON.stringify(obj)}\n\n`),
    end: () => {
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`)
      res.end()
    },
  }
}
