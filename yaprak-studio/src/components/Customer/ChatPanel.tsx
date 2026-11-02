import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { CheckCircle2, Clock3, Headset, Info, Leaf, Mic, Send, Square, UserRound, Volume2, VolumeX } from 'lucide-react'
import { Caption } from '@/components/Common'
import { Button } from '@/components/ui/button'
import { gsap, prefersReducedMotion, useGSAP } from '@/lib/motion'
import type { ConversationStatus } from '@/services/chat.service'
import type { ChatMessage } from '@/types/journey'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

const QUICK_REPLIES = ['پارچه‌ی ضدلک پیشنهاد بده', 'کدام رنگ برای اتاق من بهتر است؟']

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
  status?: ConversationStatus | null
  assignedName?: string
  ticketNo?: number
  quickReplies?: string[]
  assistantName?: string
  /** Show the "talk to a person" button. */
  canRequestHuman?: boolean
  onRequestHuman?: () => Promise<boolean>
  unread?: number
  onRead?: () => void
}

function Banner({ status, assignedName }: { status: ConversationStatus; assignedName?: string }) {
  if (status === 'ai') return null
  const waiting = status === 'waiting_human'
  const Icon = waiting ? Clock3 : status === 'human' ? Headset : CheckCircle2
  const tone = waiting ? 'bg-warning/10 text-text-primary' : status === 'human' ? 'bg-brand-green/10 text-brand-green' : 'bg-surface-soft text-text-secondary'
  const text = waiting
    ? 'درخواست شما برای کارشناس ثبت شد. پاسخ را همین‌جا می‌بینید.'
    : status === 'human'
      ? `${assignedName ? `${assignedName} از یاپراک` : 'یکی از کارشناسان یاپراک'} در گفتگو است.`
      : 'این گفتگو بسته شده است؛ با ارسال پیام تازه دوباره باز می‌شود.'
  return (
    <p role="status" className={cn('flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-label', tone)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{text}</span>
    </p>
  )
}

export function ChatPanel({
  messages, typing, draft, onDraftChange, onSend, voice, className, status, assignedName, ticketNo,
  quickReplies, assistantName = 'دستیار یاپراک', canRequestHuman, onRequestHuman, unread = 0, onRead,
}: ChatPanelProps) {
  const log = useRef<HTMLDivElement>(null)
  const [asking, setAsking] = useState(false)
  const lastLength = messages.at(-1)?.text.length ?? 0
  const quick = quickReplies ?? QUICK_REPLIES
  const person = status === 'waiting_human' || status === 'human'

  // opening the chat (or a new reply arriving while it is open) marks the replies as read
  useEffect(() => {
    if (unread <= 0 || !onRead) return
    const t = setTimeout(onRead, 600)
    return () => clearTimeout(t)
  }, [unread, onRead])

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

  const askHuman = async () => {
    if (!onRequestHuman || asking) return
    setAsking(true)
    await onRequestHuman()
    setAsking(false)
  }

  return (
    <div className={cn('flex min-h-0 flex-col gap-3', className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-caption text-text-muted">
          {ticketNo ? <>گفتگو با {assistantName} · تیکت <bdi>{toFa(ticketNo)}</bdi></> : 'هر سوالی درباره‌ی مبل، پارچه و چیدمان بپرسید.'}
        </p>
        {voice?.canSpeak && (
          <button
            type="button"
            onClick={voice.toggleSpeak}
            aria-pressed={voice.speakReplies}
            aria-label={voice.speakReplies ? 'خاموش کردن خواندن پاسخ‌ها' : 'روشن کردن خواندن پاسخ‌ها'}
            className={cn('flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-caption font-semibold transition-colors', voice.speakReplies ? 'border-brand-green bg-brand-green/10 text-brand-green' : 'border-border-soft text-text-secondary hover:bg-surface-soft')}
          >
            {voice.speakReplies ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
            صدا
          </button>
        )}
      </div>

      {status && <Banner status={status} assignedName={assignedName} />}

      <div ref={log} role="log" aria-live="polite" aria-label="گفتگو" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pe-1">
        {messages.map((m) =>
          m.role === 'system' ? (
            <p key={m.id} data-msg className="mx-auto flex max-w-[92%] items-start gap-2 rounded-full bg-surface-soft px-4 py-2 text-center text-caption leading-relaxed text-text-secondary">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{m.text}</span>
            </p>
          ) : (
            <div key={m.id} data-msg className="flex gap-2">
              {m.role === 'assistant' && (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-green text-white" aria-hidden>
                  <Leaf className="size-[18px]" strokeWidth={1.5} />
                </span>
              )}
              {m.role === 'admin' && (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-sage text-brand-green" aria-hidden>
                  <UserRound className="size-[18px]" strokeWidth={1.7} />
                </span>
              )}
              <div className={cn('flex max-w-[85%] flex-col gap-1', m.role === 'user' && 'me-auto')}>
                {m.role === 'admin' && <span className="px-1 text-caption font-semibold text-brand-green">{m.author ? `${m.author} · کارشناس یاپراک` : 'کارشناس یاپراک'}</span>}
                <p
                  className={cn(
                    'whitespace-pre-line rounded-2xl px-4 py-3 text-body leading-relaxed',
                    m.role === 'assistant' && 'rounded-ss-md bg-surface-selected text-text-primary',
                    m.role === 'admin' && 'rounded-ss-md border border-brand-sage bg-surface text-text-primary',
                    m.role === 'user' && 'rounded-se-md bg-brand-green text-white'
                  )}
                >
                  {m.text}
                </p>
                <Caption className="px-1 text-caption">{m.time}</Caption>
              </div>
            </div>
          )
        )}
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
        {/* the handoff has its own button: do not offer it twice as a quick reply */}
        {!person && quick.filter((q) => !canRequestHuman || !/کارشناس|مشاور|اپراتور/.test(q)).map((q) => (
          <Button key={q} type="button" variant="outline" size="sm" className="shrink-0 rounded-full" onClick={() => onSend(q)} disabled={typing}>{q}</Button>
        ))}
        {canRequestHuman && !person && (
          <Button type="button" variant="outline" size="sm" className="shrink-0 rounded-full border-brand-green/40 text-brand-green" onClick={askHuman} disabled={asking || typing}>
            <Headset data-icon="inline-start" aria-hidden /> گفتگو با کارشناس
          </Button>
        )}
      </div>

      <form onSubmit={submit} className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <input
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder={voice?.listening ? 'در حال شنیدن…' : person ? 'پیام شما برای کارشناس ارسال می‌شود…' : 'پیام خود را بنویسید…'}
            aria-label="پیام شما"
            maxLength={1000}
            className="h-12 w-full rounded-full border border-border bg-surface ps-5 pe-14 text-body placeholder:text-text-muted focus:border-brand-green"
          />
          {voice?.canListen && (
            <button
              type="button"
              onClick={voice.listening ? voice.stop : voice.start}
              aria-label={voice.listening ? 'توقف ضبط صدا' : 'گفتن پیام با صدا'}
              aria-pressed={voice.listening}
              className={cn('absolute inset-y-0 end-1.5 my-auto flex size-9 cursor-pointer items-center justify-center rounded-full transition-colors', voice.listening ? 'bg-error text-white motion-safe:animate-breathe' : 'text-text-secondary hover:bg-surface-selected hover:text-brand-green')}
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
