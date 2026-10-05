import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import { initialChat } from '@/data/journey'
import { useVoice } from '@/hooks/useVoice'
import { chatService } from '@/services/chat.service'
import type { ChatContext } from '@/services/chat.service'
import type { ChatMessage } from '@/types/journey'
import { nowFa } from '@/utils/format'

/** Chat with streaming answers plus optional voice (dictation + reading answers aloud). */
export function useAssistantChat(context: ChatContext) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialChat)
  const [draft, setDraft] = useState('')
  const [typing, setTyping] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const contextRef = useRef(context)
  contextRef.current = context

  const voice = useVoice(
    (text, final) => {
      setDraft(text)
      if (final && text) void send(text)
    },
    (message) => toast.error(message)
  )

  const send = useCallback(async (text: string) => {
    const clean = text.trim()
    if (!clean || typing) return
    const history = [...messages, { id: `u${Date.now()}`, role: 'user' as const, text: clean, time: nowFa() }]
    setMessages(history)
    setDraft('')
    setTyping(true)

    const answerId = `a${Date.now()}`
    abort.current = new AbortController()
    let answer = ''
    try {
      // Only real conversation turns go to the model, not the canned greeting.
      const turns = history.filter((m) => m.id !== initialChat[0]?.id).map((m) => ({ role: m.role, content: m.text }))
      answer = await chatService.ask(
        turns,
        contextRef.current,
        (piece) => {
          setTyping(false)
          setMessages((list) => {
            const exists = list.some((m) => m.id === answerId)
            return exists
              ? list.map((m) => (m.id === answerId ? { ...m, text: m.text + piece } : m))
              : [...list, { id: answerId, role: 'assistant', text: piece, time: nowFa() }]
          })
        },
        abort.current.signal
      )
      if (voice.speakReplies) voice.speak(answer)
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        setMessages((list) => [...list, { id: answerId, role: 'assistant', text: e instanceof Error ? e.message : 'پاسخی دریافت نشد. دوباره امتحان کنید.', time: nowFa() }])
      }
    } finally {
      setTyping(false)
    }
  }, [messages, typing, voice])

  return { messages, draft, setDraft, typing, send, voice }
}
