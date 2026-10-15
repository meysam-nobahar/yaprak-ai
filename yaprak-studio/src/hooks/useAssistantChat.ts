import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { initialChat } from '@/data/journey'
import { useVoice } from '@/hooks/useVoice'
import { API_ENABLED } from '@/lib/api'
import { chatService, DEFAULT_CHAT_CONFIG } from '@/services/chat.service'
import type { ChatConfig, ChatContext, ConversationState, RemoteMessage } from '@/services/chat.service'
import { useCustomerStore } from '@/store/customer.store'
import type { ChatMessage } from '@/types/journey'
import { nowFa } from '@/utils/format'
import { clockFa } from '@/utils/time'

const ROLE = { customer: 'user', ai: 'assistant', admin: 'admin', system: 'system' } as const

const fromRemote = (m: RemoteMessage): ChatMessage => ({ id: m.id, seq: m.seq, role: ROLE[m.sender], text: m.text, time: clockFa(m.at), author: m.adminName })
const GREETING = 'greeting'

/**
 * The customer's chat. With a server it is a stored conversation: answers stream in, the thread survives a refresh,
 * and replies from a team member appear by themselves. Without a server it is a simple offline demo.
 */
export function useAssistantChat(context: ChatContext) {
  const token = useCustomerStore((s) => s.token)
  const [messages, setMessages] = useState<ChatMessage[]>(API_ENABLED ? [{ id: GREETING, role: 'assistant', text: DEFAULT_CHAT_CONFIG.greeting, time: '' }] : initialChat)
  const [config, setConfig] = useState<ChatConfig>(DEFAULT_CHAT_CONFIG)
  const [conversation, setConversation] = useState<ConversationState | null>(null)
  const [ready, setReady] = useState(!API_ENABLED)
  const [draft, setDraft] = useState('')
  const [typing, setTyping] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const contextRef = useRef(context)
  const lastSeq = useRef(0)
  const busy = useRef(false)
  const sendRef = useRef<(text: string) => void>(() => undefined)
  useEffect(() => { contextRef.current = context }, [context])

  /** Adds stored messages we do not have yet, in order. */
  const merge = useCallback((list: RemoteMessage[]) => {
    if (list.length === 0) return
    lastSeq.current = Math.max(lastSeq.current, ...list.map((m) => m.seq))
    setMessages((prev) => {
      const have = new Set(prev.filter((m) => m.seq).map((m) => m.seq))
      const fresh = list.filter((m) => !have.has(m.seq)).map(fromRemote)
      return fresh.length ? [...prev.filter((m) => m.id !== GREETING), ...fresh] : prev
    })
  }, [])

  // load the stored conversation (again after signing in: a chat started as a guest joins the account)
  useEffect(() => {
    if (!API_ENABLED) return
    let alive = true
    chatService
      .load()
      .then((s) => {
        if (!alive) return
        setConfig(s.config)
        setConversation(s.conversation)
        lastSeq.current = Math.max(0, ...s.messages.map((m) => m.seq))
        setMessages(s.messages.length ? s.messages.map(fromRemote) : [{ id: GREETING, role: 'assistant', text: s.config.greeting, time: '' }])
        setReady(true)
      })
      .catch(() => {
        if (!alive) return
        setMessages([{ id: GREETING, role: 'assistant', text: DEFAULT_CHAT_CONFIG.greeting, time: '' }])
        setReady(true)
      })
    return () => { alive = false }
  }, [token])

  // replies from the team arrive by polling
  useEffect(() => {
    if (!API_ENABLED || !ready) return
    const id = setInterval(async () => {
      if (busy.current || document.hidden) return
      try {
        const r = await chatService.poll(lastSeq.current)
        if (r.conversation) setConversation(r.conversation)
        merge(r.messages)
      } catch {
        /* the next tick tries again */
      }
    }, 5000)
    return () => clearInterval(id)
  }, [ready, merge])

  const voice = useVoice(
    (text, final) => {
      setDraft(text)
      if (final && text) sendRef.current(text)
    },
    (message) => toast.error(message)
  )

  const send = useCallback(async (text: string) => {
    const clean = text.trim()
    if (!clean || busy.current) return
    busy.current = true
    setDraft('')
    const pendingId = `p${Date.now()}`
    const streamId = `s${Date.now()}`
    setMessages((list) => [...list, { id: pendingId, role: 'user', text: clean, time: nowFa() }])
    abort.current = new AbortController()

    // offline demo: one canned turn, nothing is stored
    if (!API_ENABLED) {
      setTyping(true)
      try {
        const turns = [...messages.filter((m) => m.id !== initialChat[0]?.id && (m.role === 'user' || m.role === 'assistant')).map((m) => ({ role: m.role as 'user' | 'assistant', content: m.text })), { role: 'user' as const, content: clean }]
        const answer = await chatService.ask(turns, contextRef.current, (piece) => {
          setTyping(false)
          setMessages((list) => (list.some((m) => m.id === streamId) ? list.map((m) => (m.id === streamId ? { ...m, text: m.text + piece } : m)) : [...list, { id: streamId, role: 'assistant', text: piece, time: nowFa() }]))
        }, abort.current.signal)
        if (voice.speakReplies) voice.speak(answer)
      } finally {
        setTyping(false)
        busy.current = false
      }
      return
    }

    if (conversation?.status !== 'human') setTyping(true)
    let answer = ''
    try {
      await chatService.send(clean, contextRef.current, {
        onConversation: setConversation,
        onMessage: (m) => {
          lastSeq.current = Math.max(lastSeq.current, m.seq)
          setMessages((list) => {
            // the stored message carries the server's time: the customer's line and the answer then share one clock
            if (m.sender === 'customer') return list.map((x) => (x.id === pendingId ? { ...x, id: m.id, seq: m.seq, time: clockFa(m.at) } : x))
            return list.some((x) => x.seq === m.seq) ? list : [...list, fromRemote(m)]
          })
        },
        onDelta: (piece) => {
          setTyping(false)
          answer += piece
          setMessages((list) => (list.some((m) => m.id === streamId) ? list.map((m) => (m.id === streamId ? { ...m, text: m.text + piece } : m)) : [...list, { id: streamId, role: 'assistant', text: piece, time: nowFa() }]))
        },
        onAi: (m) => {
          lastSeq.current = Math.max(lastSeq.current, m.seq)
          setMessages((list) => list.map((x) => (x.id === streamId ? fromRemote(m) : x)))
        },
      }, abort.current.signal)
      if (voice.speakReplies && answer) voice.speak(answer)
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        setMessages((list) => [...list, { id: `e${Date.now()}`, role: 'system', text: e instanceof Error ? e.message : 'پیام ارسال نشد. دوباره امتحان کنید.', time: nowFa() }])
      }
    } finally {
      setTyping(false)
      busy.current = false
    }
  }, [messages, conversation, voice])

  useEffect(() => { sendRef.current = (text) => void send(text) }, [send])

  const requestHuman = useCallback(async (brief?: string) => {
    try {
      const r = await chatService.requestHuman(brief)
      setConversation(r.conversation)
      merge(r.messages)
      return true
    } catch (e) {
      toast.error('درخواست ثبت نشد', { description: e instanceof Error ? e.message : undefined })
      return false
    }
  }, [merge])

  const markRead = useCallback(() => {
    if (!conversation?.unreadCustomer) return
    setConversation((c) => (c ? { ...c, unreadCustomer: 0 } : c))
    void chatService.markRead().catch(() => undefined)
  }, [conversation?.unreadCustomer])

  return { messages, draft, setDraft, typing, send, voice, config, conversation, ready, requestHuman, markRead }
}
