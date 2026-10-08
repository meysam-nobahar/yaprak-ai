import { API_ENABLED, ApiError, adminToken, apiUrl, apiFetch, clientId } from '@/lib/api'
import { useCustomerStore } from '@/store/customer.store'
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

export type ConversationStatus = 'ai' | 'waiting_human' | 'human' | 'resolved'

export interface ConversationState {
  id: string
  ticketNo: number
  status: ConversationStatus
  unreadCustomer: number
  assignedName?: string
}

/** What the admin set up for the customer's chat. */
export interface ChatConfig {
  assistantName: string
  greeting: string
  quickReplies: string[]
  offerHuman: boolean
  enabled: boolean
}

export interface RemoteMessage {
  id: string
  seq: number
  sender: 'customer' | 'ai' | 'admin' | 'system'
  text: string
  at: string
  adminName?: string
}

export interface Snapshot {
  conversation: ConversationState | null
  messages: RemoteMessage[]
  config: ChatConfig
}

export interface SendHandlers {
  onConversation: (c: ConversationState) => void
  /** The customer's own message as stored, or a notice from the system. */
  onMessage: (m: RemoteMessage) => void
  onDelta: (piece: string) => void
  /** The assistant's finished answer as stored. */
  onAi: (m: RemoteMessage) => void
}

export interface IChatService {
  /** Offline mode only: streams a canned answer. */
  ask(messages: ChatTurn[], context: ChatContext, onDelta: (piece: string) => void, signal?: AbortSignal): Promise<string>
  load(): Promise<Snapshot>
  poll(afterSeq: number): Promise<{ conversation: ConversationState | null; messages: RemoteMessage[] }>
  send(text: string, context: ChatContext, handlers: SendHandlers, signal?: AbortSignal): Promise<void>
  requestHuman(brief?: string): Promise<{ conversation: ConversationState; messages: RemoteMessage[] }>
  markRead(): Promise<void>
}

export const DEFAULT_CHAT_CONFIG: ChatConfig = {
  assistantName: 'دستیار یاپراک',
  greeting: 'پیش‌نمایش شما آماده است. درباره‌ی مبل، رنگ و پارچه هر چه می‌خواهید بپرسید؛ برای دیدن مدل یا پارچه‌ی دیگر هم از دکمه‌ی «ویرایش» نسخه‌ی تازه بسازید.',
  quickReplies: ['پارچه‌ی ضدلک پیشنهاد بده', 'کدام رنگ برای اتاق من بهتر است؟'],
  offerHuman: false,
  enabled: true,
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
  load: async () => ({ conversation: null, messages: [], config: DEFAULT_CHAT_CONFIG }),
  poll: async () => ({ conversation: null, messages: [] }),
  send: async () => {
    throw new ApiError('سرور متصل نیست.', 'NETWORK', 0)
  },
  requestHuman: async () => {
    throw new ApiError('سرور متصل نیست.', 'NETWORK', 0)
  },
  markRead: async () => undefined,
}

const http: IChatService = {
  ask: offline.ask,
  load: () => apiFetch<Snapshot>('/api/chat/conversation'),
  poll: (afterSeq) => apiFetch(`/api/chat/conversation/messages?after=${afterSeq}`),
  requestHuman: (brief) => apiFetch('/api/chat/human', { method: 'POST', ...(brief ? { json: { brief } } : {}) }),
  markRead: () => apiFetch<unknown>('/api/chat/read', { method: 'POST' }).then(() => undefined),

  async send(text, context, h, signal) {
    const token = useCustomerStore.getState().token
    let res: Response
    try {
      res = await fetch(apiUrl('/api/chat/send'), {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-client-id': clientId(), ...(token && token !== 'local' ? { authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ text, context: { productId: context.productId, fabricId: context.fabricId } }),
        signal,
      })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') throw e
      throw new ApiError('ارتباط با دستیار برقرار نشد.', 'NETWORK', 0)
    }
    if (!res.ok || !res.body) {
      const err = (await res.json().catch(() => undefined)) as { error?: { message?: string } } | undefined
      throw new ApiError(err?.error?.message ?? 'دستیار در دسترس نیست. کمی بعد دوباره امتحان کنید.', 'CHAT', res.status)
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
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
          const ev = JSON.parse(line.slice(5)) as { type?: string; text?: string; message?: RemoteMessage; conversation?: ConversationState }
          if (ev.type === 'delta' && ev.text) h.onDelta(ev.text)
          else if (ev.type === 'message' && ev.message) h.onMessage(ev.message)
          else if (ev.type === 'ai' && ev.message) h.onAi(ev.message)
          else if (ev.type === 'conversation' && ev.conversation) h.onConversation(ev.conversation)
        } catch {
          /* ignore malformed keep-alive */
        }
      }
    }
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
