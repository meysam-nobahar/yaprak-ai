import { API_ENABLED, ApiError, adminToken, apiUrl, clientId } from '@/lib/api'
import { assistantService } from './assistant.service'

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface ChatContext {
  productId?: string
  fabricId?: string
  versions?: number
}

export interface IChatService {
  /** Streams the answer; resolves with the full text. onDelta receives each fragment as it arrives. */
  ask(messages: ChatTurn[], context: ChatContext, onDelta: (piece: string) => void, signal?: AbortSignal): Promise<string>
}

const lastUser = (messages: ChatTurn[]) => [...messages].reverse().find((m) => m.role === 'user')?.content ?? ''

const offline: IChatService = {
  async ask(messages, _context, onDelta) {
    const answer = await assistantService.reply(lastUser(messages))
    for (const word of answer.split(/(\s+)/)) {
      onDelta(word)
      await new Promise((r) => setTimeout(r, 14))
    }
    return answer
  },
}

const http: IChatService = {
  async ask(messages, context, onDelta, signal) {
    let res: Response
    try {
      res = await fetch(apiUrl('/api/chat'), {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-client-id': clientId() },
        body: JSON.stringify({ messages: messages.slice(-16), context }),
        signal,
      })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') throw e
      throw new ApiError('ارتباط با دستیار برقرار نشد.', 'NETWORK', 0)
    }
    if (!res.ok || !res.body) throw new ApiError('دستیار در دسترس نیست. کمی بعد دوباره امتحان کنید.', 'CHAT', res.status)

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let full = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let nl: number
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim()
        buffer = buffer.slice(nl + 1)
        if (!line.startsWith('data:')) continue
        try {
          const event = JSON.parse(line.slice(5)) as { delta?: string; done?: boolean }
          if (event.delta) {
            full += event.delta
            onDelta(event.delta)
          }
        } catch {
          /* ignore malformed keep-alive */
        }
      }
    }
    return full
  },
}

export const chatService: IChatService = API_ENABLED ? http : offline

/** Admin assistant: same streaming endpoint, admin token, answers collected into one message. */
export async function askAdminAssistant(question: string): Promise<string> {
  let res: Response
  try {
    res = await fetch(apiUrl('/api/admin/assistant'), {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-client-id': clientId(), authorization: `Bearer ${adminToken.get() ?? ''}` },
      body: JSON.stringify({ messages: [{ role: 'user', content: question }] }),
    })
  } catch {
    throw new ApiError('ارتباط با دستیار برقرار نشد.', 'NETWORK', 0)
  }
  if (res.status === 401) throw new ApiError('نشست شما منقضی شده است. دوباره وارد شوید.', 'UNAUTHORIZED', 401)
  if (!res.ok || !res.body) throw new ApiError('دستیار در دسترس نیست.', 'CHAT', res.status)
  const text = await res.text()
  return text
    .split('\n')
    .filter((l) => l.startsWith('data:'))
    .map((l) => { try { return (JSON.parse(l.slice(5)) as { delta?: string }).delta ?? '' } catch { return '' } })
    .join('')
}
