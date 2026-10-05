import type { AdminConversation, ConversationStatus } from '@/types/admin'
import { adminConversations } from '@/data/admin'
import { delay } from './delay'

export interface IConversationService {
  list(): Promise<AdminConversation[]>
  sendAdminMessage(id: string, text: string, adminId: string): Promise<AdminConversation>
  setStatus(id: string, status: ConversationStatus): Promise<AdminConversation>
  assign(id: string, adminId: string | undefined): Promise<AdminConversation>
  saveNotes(id: string, notes: string): Promise<AdminConversation>
  markRead(id: string): Promise<void>
}

const db: AdminConversation[] = adminConversations.map((c) => ({ ...c, messages: [...c.messages], suggestedReplies: [...c.suggestedReplies] }))

const find = (id: string) => {
  const c = db.find((x) => x.id === id)
  if (!c) throw new Error('گفتگو پیدا نشد.')
  return c
}

const touch = (c: AdminConversation) => {
  c.updatedAt = new Date().toISOString()
  return { ...c, messages: [...c.messages] }
}

export const conversationService: IConversationService = {
  list: () => delay([...db].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((c) => ({ ...c, messages: [...c.messages] })), 200),
  sendAdminMessage: (id, text, adminId) => {
    const c = find(id)
    c.messages.push({ id: `m-${Date.now()}`, sender: 'admin', text, at: new Date().toISOString() })
    c.status = 'human_assigned'
    c.assignedAdminId = adminId
    c.unread = 0
    return delay(touch(c), 250)
  },
  setStatus: (id, status) => {
    const c = find(id)
    c.status = status
    return delay(touch(c), 150)
  },
  assign: (id, adminId) => {
    const c = find(id)
    c.assignedAdminId = adminId
    if (adminId && c.status !== 'closed') c.status = 'human_assigned'
    return delay(touch(c), 150)
  },
  saveNotes: (id, notes) => {
    const c = find(id)
    c.internalNotes = notes
    return delay(touch(c), 200)
  },
  markRead: async (id) => {
    find(id).unread = 0
  },
}
