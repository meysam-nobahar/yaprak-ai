import { useRef } from 'react'
import type { FormEvent } from 'react'
import { Leaf, Mic, Send, Square, Volume2, VolumeX } from 'lucide-react'
import { Caption } from '@/components/Common'
import { Button } from '@/components/ui/button'
import { gsap, prefersReducedMotion, useGSAP } from '@/lib/motion'
import type { ChatMessage } from '@/types/journey'
import { cn } from '@/lib/utils'

const QUICK_REPLIES = ['پارچه‌ی ضدلک پیشنهاد بده', 'کدام رنگ برای اتاق من بهتر است؟', 'ارسال برای مشاور']

export interface ChatVoice {
  canListen: boolean
  canSpeak: boolean
  listening: boolean
  speakReplies: boolean
  start: () => void
  stop: () => void
  toggleSpeak: () => void
}

interface ChatPanelProps {
  messages: ChatMessage[]
  typing: boolean
  draft: string
  onDraftChange: (value: string) => void
  onSend: (text: string) => void
  voice?: ChatVoice
  className?: string
}

export function ChatPanel({ messages, typing, draft, onDraftChange, onSend, voice, className }: ChatPanelProps) {
  const log = useRef<HTMLDivElement>(null)
  const lastLength = messages.at(-1)?.text.length ?? 0

  useGSAP(
    () => {
      const el = log.current
      if (!el) return
      el.scrollTo({ top: el.scrollHeight, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    },
    { scope: log, dependencies: [messages.length, lastLength, typing] }
  )

  useGSAP(
    () => {
      const last = log.current?.querySelector('[data-msg]:last-of-type')
      if (last && !prefersReducedMotion() && messages.length > 1) {
        gsap.from(last, { autoAlpha: 0, y: 10, duration: 0.35, ease: 'power3.out', clearProps: 'opacity,visibility,transform' })
      }
    },
    { scope: log, dependencies: [messages.length] }
  )

  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSend(draft)
  }

  return (
    <div className={cn('flex min-h-0 flex-col gap-3', className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-caption text-text-muted">هر سوالی درباره‌ی مبل، پارچه و چیدمان بپرسید.</p>
        {voice?.canSpeak && (
          <button
            type="button"
            onClick={voice.toggleSpeak}
            aria-pressed={voice.speakReplies}
            aria-label={voice.speakReplies ? 'خاموش کردن خواندن پاسخ‌ها' : 'روشن کردن خواندن پاسخ‌ها'}
            className={cn('flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-caption font-semibold transition-colors', voice.speakReplies ? 'border-brand-green bg-brand-green/10 text-brand-green' : 'border-border-soft text-text-secondary hover:bg-surface-soft')}
          >
            {voice.speakReplies ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
            صدا
          </button>
        )}
      </div>

      <div ref={log} role="log" aria-live="polite" aria-label="گفتگو" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pe-1">
        {messages.map((m) => (
          <div key={m.id} data-msg className="flex gap-2">
            {m.role === 'assistant' && (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-green text-white" aria-hidden>
                <Leaf className="size-[18px]" strokeWidth={1.5} />
              </span>
            )}
            <div className={cn('flex max-w-[85%] flex-col gap-1', m.role === 'user' && 'me-auto')}>
              <p className={cn('whitespace-pre-line rounded-2xl px-4 py-3 text-body leading-relaxed', m.role === 'assistant' ? 'rounded-ss-md bg-surface-selected text-text-primary' : 'rounded-se-md bg-brand-green text-white')}>
                {m.text}
              </p>
              <Caption className="px-1 text-[11px]">{m.time}</Caption>
            </div>
          </div>
        ))}
        {typing && (
          <div className="flex items-center gap-2" aria-label="دستیار در حال نوشتن">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-green text-white" aria-hidden><Leaf className="size-[18px]" strokeWidth={1.5} /></span>
            <span className="flex gap-1 rounded-2xl rounded-ss-md bg-surface-selected px-4 py-4" aria-hidden>
              {[0, 1, 2].map((i) => <span key={i} className="size-1.5 rounded-full bg-text-muted motion-safe:animate-bounce" style={{ animationDelay: `${i * 140}ms` }} />)}
            </span>
          </div>
        )}
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-none sm:mx-0 sm:flex-wrap sm:px-0">
        {QUICK_REPLIES.map((q) => (
          <Button key={q} type="button" variant="outline" size="sm" className="shrink-0 rounded-full" onClick={() => onSend(q)} disabled={typing}>{q}</Button>
        ))}
      </div>

      <form onSubmit={submit} className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <input
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder={voice?.listening ? 'در حال شنیدن…' : 'پیام خود را بنویسید…'}
            aria-label="پیام شما"
            className="h-12 w-full rounded-full border border-border bg-surface ps-5 pe-14 text-body placeholder:text-text-muted focus:border-brand-green"
          />
          {voice?.canListen && (
            <button
              type="button"
              onClick={voice.listening ? voice.stop : voice.start}
              aria-label={voice.listening ? 'توقف ضبط صدا' : 'گفتن پیام با صدا'}
              aria-pressed={voice.listening}
              className={cn('absolute inset-y-0 end-1.5 my-auto flex size-9 items-center justify-center rounded-full transition-colors', voice.listening ? 'bg-error text-white motion-safe:animate-breathe' : 'text-text-secondary hover:bg-surface-selected hover:text-brand-green')}
            >
              {voice.listening ? <Square className="size-3.5 fill-current" aria-hidden /> : <Mic className="size-[18px]" aria-hidden />}
            </button>
          )}
        </div>
        <Button type="submit" size="icon-lg" className="shrink-0 rounded-full" aria-label="ارسال پیام" disabled={!draft.trim() || typing}>
          <Send className="-scale-x-100" aria-hidden />
        </Button>
      </form>
    </div>
  )
}
