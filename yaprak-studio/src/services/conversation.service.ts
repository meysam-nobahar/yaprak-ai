import { API_ENABLED, ApiError, apiFetch } from '@/lib/api'
import type { AssistantMemoryView, ChatStatus, InboxCounts, InboxDetail, InboxFilter, InboxItem, InboxMessage } from '@/types/admin'

export interface IConversationService {
  list(filter?: InboxFilter): Promise<{ items: InboxItem[]; counts: InboxCounts }>
  detail(id: string): Promise<InboxDetail>
  /** Only what is newer than `afterSeq`, with the conversation's current state. */
  poll(id: string, afterSeq: number): Promise<{ conversation: InboxItem; messages: InboxMessage[] }>
  reply(id: string, text: string): Promise<{ message: InboxMessage; conversation: InboxItem }>
  setStatus(id: string, status: ChatStatus): Promise<InboxDetail>
  assign(id: string, adminId: string | null): Promise<InboxDetail>
  addNote(id: string, text: string): Promise<InboxDetail>
  markRead(id: string): Promise<void>
  /** The team writes first: opens (or reopens) the conversation with a customer and sends the first message, if any. */
  start(customerId: string, text?: string): Promise<InboxDetail & { created: boolean }>
  /** A draft reply written by the assistant, for the team member to edit and send. */
  suggest(id: string): Promise<string>
  saveMemory(id: string, memory: { summary: string; facts: string[] }): Promise<AssistantMemoryView>
  saveCustomerMemory(customerId: string, memory: { summary: string; facts: string[] }): Promise<AssistantMemoryView>
}

const noServer = () => Promise.reject(new ApiError('برای مدیریت گفتگوها، برنامه باید به سرور وصل باشد.', 'NETWORK', 0))

const offline: IConversationService = {
  list: async () => ({ items: [], counts: { all: 0, waiting_human: 0, human: 0, ai: 0, resolved: 0, atRisk: 0, unassigned: 0 } }),
  detail: noServer,
  poll: noServer,
  reply: noServer,
  setStatus: noServer,
  assign: noServer,
  addNote: noServer,
  markRead: async () => undefined,
  start: noServer,
  suggest: noServer,
  saveMemory: noServer,
  saveCustomerMemory: noServer,
}

const qs = (f: InboxFilter) => {
  const p = new URLSearchParams()
  if (f.status && f.status !== 'all') p.set('status', f.status)
  if (f.assigned && f.assigned !== 'all') p.set('assigned', f.assigned)
  if (f.query?.trim()) p.set('query', f.query.trim())
  if (f.risk) p.set('risk', '1')
  const s = p.toString()
  return s ? `?${s}` : ''
}

const base = (id: string) => `/api/admin/conversations/${id}`

const http: IConversationService = {
  list: (filter = {}) => apiFetch(`/api/admin/conversations${qs(filter)}`),
  detail: (id) => apiFetch(base(id)),
  poll: (id, afterSeq) => apiFetch(`${base(id)}/messages?after=${afterSeq}`),
  reply: (id, text) => apiFetch(`${base(id)}/messages`, { method: 'POST', json: { text } }),
  setStatus: (id, status) => apiFetch(base(id), { method: 'PATCH', json: { status } }),
  assign: (id, adminId) => apiFetch(base(id), { method: 'PATCH', json: { assignedAdminId: adminId } }),
  addNote: (id, text) => apiFetch(`${base(id)}/notes`, { method: 'POST', json: { text } }),
  start: (customerId, text) => apiFetch('/api/admin/conversations', { method: 'POST', json: { customerId, text } }),
  markRead: (id) => apiFetch<unknown>(`${base(id)}/read`, { method: 'POST' }).then(() => undefined),
  suggest: (id) => apiFetch<{ text: string }>(`${base(id)}/suggest`, { method: 'POST' }).then((r) => r.text),
  saveMemory: (id, memory) => apiFetch<{ memory: AssistantMemoryView }>(`${base(id)}/memory`, { method: 'PUT', json: memory }).then((r) => r.memory),
  saveCustomerMemory: (customerId, memory) => apiFetch<{ memory: AssistantMemoryView }>(`/api/admin/crm/customers/${customerId}/memory`, { method: 'PUT', json: memory }).then((r) => r.memory),
}

export const conversationService: IConversationService = API_ENABLED ? http : offline
