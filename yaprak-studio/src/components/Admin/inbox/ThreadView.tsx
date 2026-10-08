import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bot, CheckCheck, Headset, Info, Lock, PanelLeftOpen, RotateCcw, Send, Sparkles, UserRound, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { avatarTint } from '@/components/Admin/crm/crm-utils'
import { STATUS_META, clock, dayLabel, displayName, sameDay } from '@/components/Admin/inbox/inbox-utils'
import type { ChatStatus, InboxDetail, InboxMessage, Note } from '@/types/admin'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

type Entry = { key: string; at: string; order: number; msg?: InboxMessage; note?: Note }

interface Props {
  detail: InboxDetail
  canned: string[]
  busy: boolean
  onBack?: () => void
  onContext?: () => void
  onReply: (text: string) => Promise<void>
  onNote: (text: string) => Promise<void>
  onStatus: (status: ChatStatus) => Promise<void>
  onSuggest: () => Promise<string>
}

function Bubble({ m }: { m: InboxMessage }) {
  if (m.sender === 'system') {
    return (
      <p className="mx-auto flex max-w-[88%] items-start gap-2 rounded-full bg-surface-soft px-4 py-2 text-center text-caption leading-relaxed text-text-secondary">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>{m.text}</span>
      </p>
    )
  }
  const mine = m.sender !== 'customer'
  const Icon = m.sender === 'ai' ? Bot : m.sender === 'admin' ? UserRound : null
  return (
    <div className={cn('flex max-w-[86%] flex-col gap-1', mine ? 'self-end' : 'self-start')}>
      {mine && (
        <span className={cn('flex items-center gap-1.5 px-1 text-[11px] font-semibold', m.sender === 'admin' ? 'text-brand-green' : 'text-text-muted')}>
          {Icon && <Icon className="size-3.5" aria-hidden />}
          {m.sender === 'ai' ? 'دستیار' : m.adminName ?? 'کارشناس'}
        </span>
      )}
      <p
        className={cn(
          'whitespace-pre-line rounded-2xl px-4 py-2.5 text-body leading-relaxed',
          m.sender === 'customer' && 'rounded-ss-md border border-border-soft bg-card text-text-primary',
          m.sender === 'ai' && 'rounded-se-md bg-accent text-text-primary',
          m.sender === 'admin' && 'rounded-se-md bg-brand-green text-white'
        )}
      >
        {m.text}
      </p>
      <span className={cn('px-1 text-[11px] text-text-muted', mine && 'text-end')}>{clock(m.at)}</span>
    </div>
  )
}

export function ThreadView({ detail, canned, busy, onBack, onContext, onReply, onNote, onStatus, onSuggest }: Props) {
  const { conversation: c, customer } = detail
  const name = displayName(c)
  const meta = STATUS_META[c.status]
  const [mode, setMode] = useState<'reply' | 'note'>('reply')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [suggesting, setSuggesting] = useState(false)
  const [drafted, setDrafted] = useState(false)
  const [canMenu, setCanMenu] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const stick = useRef(true)

  const entries = useMemo<Entry[]>(() => {
    const list: Entry[] = [
      ...detail.messages.map((m) => ({ key: m.id, at: m.at, order: m.seq, msg: m })),
      ...detail.notes.map((n, i) => ({ key: n.id, at: n.at, order: 1e9 + i, note: n })),
    ]
    return list.sort((a, b) => a.at.localeCompare(b.at) || a.order - b.order)
  }, [detail.messages, detail.notes])

  // stay at the bottom while new messages arrive, unless the person scrolled up to read
  useEffect(() => {
    const el = scroller.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [entries.length])

  const submit = async () => {
    const text = draft.trim()
    if (!text || sending) return
    setSending(true)
    try {
      await (mode === 'note' ? onNote(text) : onReply(text))
      setDraft('')
      setDrafted(false)
      stick.current = true
    } catch (e) {
      toast.error(mode === 'note' ? 'یادداشت ثبت نشد' : 'پیام ارسال نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setSending(false)
    }
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void submit()
    }
  }

  const suggest = async () => {
    setSuggesting(true)
    try {
      setDraft(await onSuggest())
      setDrafted(true)
      setMode('reply')
    } catch (e) {
      toast.error('پیشنهاد ساخته نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setSuggesting(false)
    }
  }

  const act = (status: ChatStatus, label: string, variant: 'default' | 'outline', Icon: typeof Headset) => (
    <Button size="sm" variant={variant} disabled={busy} onClick={() => void onStatus(status)}>
      <Icon data-icon="inline-start" aria-hidden /> {label}
    </Button>
  )

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-3 border-b border-border-soft px-4 py-3">
        {onBack && <Button variant="ghost" size="icon" onClick={onBack} aria-label="بازگشت به فهرست"><ArrowRight aria-hidden /></Button>}
        <Avatar className="size-10 shrink-0"><AvatarFallback className={cn('text-label font-bold', avatarTint(name))}>{customer ? name.charAt(0) : <Bot className="size-4" aria-hidden />}</AvatarFallback></Avatar>
        <div className="flex min-w-48 flex-1 flex-col gap-0.5">
          <h2 className="truncate text-body-lg font-bold">
            {customer ? <Link to={`/admin/customers?c=${customer.id}`} className="hover:text-brand-green hover:underline">{name}</Link> : name}
          </h2>
          <span className="flex flex-wrap items-center gap-2 text-caption text-text-muted">
            <span>تیکت <bdi>{toFa(c.ticketNo)}</bdi></span>
            <span className={cn('flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 font-semibold', meta.chip)}><span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden />{meta.label}</span>
            {c.assignedName && <span>مسئول: {c.assignedName}</span>}
          </span>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 @2xl:w-auto">
          {(c.status === 'ai' || c.status === 'waiting_human') && act('human', 'تحویل گرفتن', 'default', Headset)}
          {c.status === 'human' && act('ai', 'برگرداندن به دستیار', 'outline', Bot)}
          {c.status !== 'resolved' ? act('resolved', 'حل شد', c.status === 'human' ? 'default' : 'outline', CheckCheck) : act('human', 'بازگشایی', 'outline', RotateCcw)}
          {onContext && <Button variant="outline" size="icon-sm" onClick={onContext} aria-label="اطلاعات مشتری"><PanelLeftOpen aria-hidden /></Button>}
        </div>
      </header>

      <div
        ref={scroller}
        role="log"
        aria-live="polite"
        aria-label={`گفتگو با ${name}`}
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80 }}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-surface-soft/60 p-4"
      >
        {entries.map((e, i) => (
          <div key={e.key} className="flex flex-col gap-3">
            {(i === 0 || !sameDay(entries[i - 1].at, e.at)) && <span className="mx-auto rounded-full bg-card px-3 py-1 text-[11px] font-semibold text-text-muted shadow-xs">{dayLabel(e.at)}</span>}
            {e.msg && <Bubble m={e.msg} />}
            {e.note && (
              <div className="mx-auto flex w-full max-w-[92%] flex-col gap-1 rounded-xl border border-dashed border-warning/50 bg-warning/5 px-4 py-2.5">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-warning"><Lock className="size-3.5" aria-hidden /> یادداشت داخلی · {e.note.author} · فقط تیم می‌بیند</span>
                <span className="whitespace-pre-line text-label leading-relaxed">{e.note.text}</span>
                <span className="text-[11px] text-text-muted">{clock(e.note.at)}</span>
              </div>
            )}
          </div>
        ))}
        {entries.length === 0 && <p className="m-auto text-label text-text-muted">هنوز پیامی نیست.</p>}
      </div>

      <div className={cn('flex flex-col gap-2 border-t p-3', mode === 'note' ? 'border-warning/40 bg-warning/5' : 'border-border-soft bg-card')}>
        {mode === 'reply' && c.status === 'ai' && <p className="flex items-start gap-2 text-caption text-text-secondary"><Bot className="mt-0.5 size-3.5 shrink-0" aria-hidden /> دستیار در حال پاسخگویی است. با ارسال پیام، گفتگو را تحویل می‌گیرید و دستیار ساکت می‌شود.</p>}
        {mode === 'reply' && c.status === 'resolved' && <p className="flex items-start gap-2 text-caption text-text-secondary"><Info className="mt-0.5 size-3.5 shrink-0" aria-hidden /> این گفتگو بسته شده؛ با ارسال پاسخ دوباره باز می‌شود.</p>}
        {drafted && mode === 'reply' && <p className="flex items-start gap-2 text-caption text-brand-green"><Sparkles className="mt-0.5 size-3.5 shrink-0" aria-hidden /> پیش‌نویس هوش مصنوعی: قبل از ارسال بخوانید و در صورت نیاز ویرایش کنید.</p>}

        <div role="tablist" aria-label="نوع پیام" className="flex w-fit gap-1 rounded-full bg-surface-soft p-1">
          {([['reply', 'پاسخ به مشتری'], ['note', 'یادداشت داخلی']] as const).map(([v, label]) => (
            <button key={v} type="button" role="tab" aria-selected={mode === v} onClick={() => setMode(v)} className={cn('h-8 cursor-pointer rounded-full px-3.5 text-caption font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green', mode === v ? (v === 'note' ? 'bg-warning text-white' : 'bg-brand-green text-white') : 'text-text-secondary hover:text-text-primary')}>
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-end gap-2">
          <Textarea
            value={draft}
            onChange={(e) => { setDraft(e.target.value); if (drafted && !e.target.value) setDrafted(false) }}
            onKeyDown={onKey}
            rows={2}
            maxLength={mode === 'note' ? 500 : 1000}
            placeholder={mode === 'note' ? 'یادداشت برای هم‌تیمی‌ها… (مشتری نمی‌بیند)' : 'پاسخ شما… (Enter برای ارسال، Shift+Enter برای خط تازه)'}
            aria-label={mode === 'note' ? 'یادداشت داخلی' : 'پاسخ به مشتری'}
            className="max-h-40 min-h-12 flex-1 resize-none rounded-xl bg-card p-3"
          />
          <div className="flex shrink-0 items-center gap-1.5">
            {mode === 'reply' && (
              <>
                <Popover open={canMenu} onOpenChange={setCanMenu}>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="outline" size="icon" aria-label="پاسخ‌های آماده" disabled={canned.length === 0}><Zap aria-hidden /></Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" dir="rtl" className="w-80 gap-1 p-2">
                    <p className="px-2 py-1 text-caption font-semibold text-text-muted">پاسخ‌های آماده (در تنظیمات قابل ویرایش)</p>
                    {canned.map((t, i) => (
                      <button key={i} type="button" onClick={() => { setDraft((d) => (d ? `${d}\n${t}` : t)); setCanMenu(false) }} className="cursor-pointer rounded-lg px-3 py-2 text-start text-label leading-relaxed transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green">
                        {t}
                      </button>
                    ))}
                  </PopoverContent>
                </Popover>
                <Button type="button" variant="outline" size="icon" onClick={suggest} disabled={suggesting} aria-label="پیشنهاد پاسخ با هوش مصنوعی" title="پیشنهاد پاسخ با هوش مصنوعی">
                  {suggesting ? <Spinner /> : <Sparkles aria-hidden />}
                </Button>
              </>
            )}
            <Button type="button" size="icon" onClick={() => void submit()} disabled={!draft.trim() || sending} aria-label={mode === 'note' ? 'ثبت یادداشت' : 'ارسال پاسخ'} className={cn(mode === 'note' && 'bg-warning hover:bg-warning/90')}>
              {sending ? <Spinner /> : <Send className="-scale-x-100" aria-hidden />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
