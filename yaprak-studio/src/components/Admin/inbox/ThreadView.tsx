import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, Bot, Check, CheckCheck, EllipsisVertical, Headset, Info, Lock, PanelLeftOpen, RotateCcw, Send, Sparkles, X, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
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

/** Same sender close together reads as one group: the name shows once and the bubbles join up. */
const sameGroup = (a: Entry | undefined, b: Entry | undefined) =>
  Boolean(a?.msg && b?.msg && a.msg.sender !== 'system' && a.msg.sender === b.msg.sender && a.msg.adminName === b.msg.adminName && sameDay(a.at, b.at) && Date.parse(b.at) - Date.parse(a.at) < 5 * 60_000)

function Bubble({ m, first, last, read }: { m: InboxMessage; first: boolean; last: boolean; read: boolean }) {
  if (m.sender === 'system') {
    return (
      <p className="msg-in mx-auto flex max-w-[88%] items-start gap-2 rounded-full bg-card/90 px-4 py-1.5 text-center text-caption leading-relaxed text-text-secondary shadow-xs">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>{m.text}</span>
      </p>
    )
  }
  // the team's side sits at the reading start (right in Persian), the customer's opposite, as in every messenger
  const mine = m.sender !== 'customer'
  const who = m.sender === 'ai' ? 'دستیار' : m.adminName ?? 'کارشناس'
  return (
    <div className={cn('msg-in flex max-w-[84%] flex-col', mine ? 'self-start' : 'self-end', first ? 'mt-2' : 'mt-0.5')}>
      <div
        className={cn(
          'relative flow-root whitespace-pre-line rounded-[18px] px-3.5 pb-1.5 pt-2 text-body leading-[1.75] shadow-xs',
          m.sender === 'customer' && 'border border-border-soft bg-card text-text-primary',
          m.sender === 'ai' && 'bg-accent text-text-primary',
          m.sender === 'admin' && 'bg-brand-green text-white',
          mine ? (first ? '' : 'rounded-ss-md') : first ? '' : 'rounded-se-md',
          mine ? (last ? 'rounded-es-[5px]' : 'rounded-es-md') : last ? 'rounded-ee-[5px]' : 'rounded-ee-md'
        )}
      >
        {mine && first && (
          <span className={cn('mb-0.5 flex items-center gap-1.5 text-[12px] font-bold', m.sender === 'admin' ? 'text-white/90' : 'text-brand-ink')}>
            {m.sender === 'ai' && <Bot className="size-3.5" aria-hidden />}
            {who}
          </span>
        )}
        {m.text}
        <span className={cn('float-end ms-3 mt-1.5 flex translate-y-[3px] items-center gap-1 text-caption leading-none', m.sender === 'admin' ? 'text-white/80' : 'text-text-muted')}>
          {clock(m.at)}
          {m.sender === 'admin' && (read ? <CheckCheck className="size-3.5" aria-label="خوانده شد" /> : <Check className="size-3.5" aria-label="ارسال شد" />)}
        </span>
      </div>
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
  const [away, setAway] = useState(0)
  const scroller = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const stick = useRef(true)
  const seen = useRef(0)

  const entries = useMemo<Entry[]>(() => {
    const list: Entry[] = [
      ...detail.messages.map((m) => ({ key: m.id, at: m.at, order: m.seq, msg: m })),
      ...detail.notes.map((n, i) => ({ key: n.id, at: n.at, order: 1e9 + i, note: n })),
    ]
    return list.sort((a, b) => a.at.localeCompare(b.at) || a.order - b.order)
  }, [detail.messages, detail.notes])

  // stay at the bottom while new messages arrive; when the person scrolled up to read, count what came instead
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    if (stick.current) {
      el.scrollTop = el.scrollHeight
      seen.current = entries.length
    } else setAway(Math.max(0, entries.length - seen.current))
  }, [entries.length])

  const toBottom = () => {
    const el = scroller.current
    if (!el) return
    stick.current = true
    seen.current = entries.length
    setAway(0)
    el.scrollTo({ top: el.scrollHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  const grow = () => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }
  useEffect(grow, [draft])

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
      field.current?.focus()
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
      field.current?.focus()
    } catch (e) {
      toast.error('پیشنهاد ساخته نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setSuggesting(false)
    }
  }

  const read = (c.unreadCustomer ?? 0) === 0
  const primary =
    c.status === 'ai' || c.status === 'waiting_human'
      ? { label: 'تحویل گرفتن', status: 'human' as const, Icon: Headset }
      : c.status === 'human'
        ? { label: 'حل شد', status: 'resolved' as const, Icon: CheckCheck }
        : { label: 'بازگشایی', status: 'human' as const, Icon: RotateCcw }
  const note = mode === 'note'

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <header className="relative z-10 flex items-center gap-2 border-b border-border-soft bg-card/85 px-3 py-2.5 backdrop-blur-md">
        {onBack && <Button variant="ghost" size="icon" onClick={onBack} aria-label="بازگشت به فهرست" className="shrink-0 rounded-full"><ArrowRight aria-hidden /></Button>}
        <Avatar className="size-11 shrink-0"><AvatarFallback className={cn('text-body-lg font-bold', avatarTint(name))}>{customer ? name.charAt(0) : <Bot className="size-5" aria-hidden />}</AvatarFallback></Avatar>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="truncate text-body-lg font-bold leading-tight">
            {customer ? <Link to={`/admin/customers?c=${customer.id}`} className="hover:text-brand-ink hover:underline">{name}</Link> : name}
          </h2>
          <span className="flex items-center gap-1.5 truncate text-caption text-text-muted">
            <span className={cn('size-2 shrink-0 rounded-full', meta.dot)} aria-hidden />
            <span className="truncate">{meta.label}<span className="max-sm:hidden"> · تیکت <bdi>{toFa(c.ticketNo)}</bdi>{c.assignedName ? ` · ${c.assignedName}` : ''}</span></span>
          </span>
        </div>
        <Button size="sm" variant={c.status === 'resolved' ? 'outline' : 'default'} disabled={busy} onClick={() => void onStatus(primary.status)} aria-label={primary.label} className="shrink-0 rounded-full max-sm:size-10 max-sm:px-0">
          <primary.Icon data-icon="inline-start" aria-hidden /> <span className="max-sm:sr-only">{primary.label}</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="shrink-0 rounded-full" aria-label="گزینه‌های بیشتر"><EllipsisVertical aria-hidden /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            {c.status === 'human' && <DropdownMenuItem onSelect={() => void onStatus('ai')}><Bot aria-hidden /> برگرداندن به دستیار</DropdownMenuItem>}
            {c.status !== 'resolved' && c.status !== 'human' && <DropdownMenuItem onSelect={() => void onStatus('resolved')}><CheckCheck aria-hidden /> بستن گفتگو (حل شد)</DropdownMenuItem>}
            {c.status === 'human' && <DropdownMenuItem onSelect={() => void onStatus('waiting_human')}><Headset aria-hidden /> برگرداندن به صف انتظار</DropdownMenuItem>}
            {onContext && <DropdownMenuItem onSelect={onContext}><PanelLeftOpen aria-hidden /> اطلاعات مشتری</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scroller}
          role="log"
          aria-live="polite"
          aria-label={`گفتگو با ${name}`}
          onScroll={(e) => {
            const el = e.currentTarget
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
            if (stick.current && away) { seen.current = entries.length; setAway(0) }
          }}
          className="inbox-wallpaper flex h-full flex-col overflow-y-auto overscroll-contain px-3 py-3 sm:px-5"
        >
          {entries.map((e, i) => {
            const prev = entries[i - 1]
            const next = entries[i + 1]
            const newDay = i === 0 || !sameDay(prev!.at, e.at)
            return (
              <div key={e.key} className="flex flex-col">
                {newDay && <span className="sticky top-0 z-[1] mx-auto my-2 rounded-full bg-card/90 px-3 py-1 text-caption font-semibold text-text-secondary shadow-xs backdrop-blur-sm">{dayLabel(e.at)}</span>}
                {e.msg && <Bubble m={e.msg} first={newDay || !sameGroup(prev, e)} last={!sameGroup(e, next)} read={read} />}
                {e.note && (
                  <div className="msg-in mx-auto my-2 flex w-full max-w-[92%] flex-col gap-1 rounded-2xl border border-dashed border-warning/50 bg-card/90 px-4 py-2.5">
                    <span className="flex items-center gap-1.5 text-caption font-semibold text-warning-strong"><Lock className="size-3.5" aria-hidden /> یادداشت داخلی · {e.note.author} · فقط تیم می‌بیند</span>
                    <span className="whitespace-pre-line text-label leading-relaxed">{e.note.text}</span>
                    <span className="text-caption text-text-muted">{clock(e.note.at)}</span>
                  </div>
                )}
              </div>
            )
          })}
          {entries.length === 0 && <p className="m-auto rounded-full bg-card/90 px-4 py-2 text-label text-text-muted">هنوز پیامی نیست.</p>}
        </div>
        {away > 0 && (
          <button type="button" onClick={toBottom} aria-label={`${toFa(away)} پیام تازه؛ رفتن به آخر گفتگو`} className="absolute bottom-3 end-4 flex h-10 cursor-pointer items-center gap-2 rounded-full bg-card px-3.5 text-label font-semibold shadow-md transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green">
            <ArrowDown className="size-4" aria-hidden /> {toFa(away)} پیام تازه
          </button>
        )}
      </div>

      <div className={cn('flex flex-col gap-2 border-t px-3 pb-3 pt-2.5 transition-colors', note ? 'border-warning/40 bg-warning/10' : 'border-border-soft bg-card')}>
        {!note && c.status === 'ai' && <p className="flex items-start gap-2 px-1 text-caption text-text-secondary"><Bot className="mt-0.5 size-3.5 shrink-0" aria-hidden /> دستیار در حال پاسخگویی است؛ با ارسال پیام، گفتگو را تحویل می‌گیرید و دستیار ساکت می‌شود.</p>}
        {!note && c.status === 'resolved' && <p className="flex items-start gap-2 px-1 text-caption text-text-secondary"><Info className="mt-0.5 size-3.5 shrink-0" aria-hidden /> این گفتگو بسته شده؛ با ارسال پاسخ دوباره باز می‌شود.</p>}
        {drafted && !note && <p className="flex items-start gap-2 px-1 text-caption text-brand-ink"><Sparkles className="mt-0.5 size-3.5 shrink-0" aria-hidden /> پیش‌نویس هوش مصنوعی: قبل از ارسال بخوانید و در صورت نیاز ویرایش کنید.</p>}
        {note && (
          <p className="flex items-center justify-between gap-2 px-1 text-caption font-semibold text-warning-strong">
            <span className="flex items-center gap-2"><Lock className="size-3.5" aria-hidden /> یادداشت داخلی؛ مشتری نمی‌بیند</span>
            <button type="button" onClick={() => setMode('reply')} aria-label="بازگشت به پاسخ به مشتری" className="flex size-7 cursor-pointer items-center justify-center rounded-full hover:bg-warning/15"><X className="size-4" aria-hidden /></button>
          </p>
        )}

        <div className={cn('flex items-end gap-1 rounded-[26px] border bg-card p-1.5 transition-shadow focus-within:shadow-sm', note ? 'border-warning/50' : 'border-border')}>
          <Textarea
            ref={field}
            value={draft}
            onChange={(e) => { setDraft(e.target.value); if (drafted && !e.target.value) setDrafted(false) }}
            onKeyDown={onKey}
            rows={1}
            maxLength={note ? 500 : 1000}
            placeholder={note ? 'یادداشت برای هم‌تیمی‌ها…' : 'پیام شما…'}
            aria-label={note ? 'یادداشت داخلی' : 'پاسخ به مشتری'}
            className="max-h-40 min-h-11 flex-1 resize-none rounded-[22px] border-0 bg-transparent px-3.5 py-2.5 shadow-none focus-visible:ring-0"
          />
          <div className="flex shrink-0 items-center gap-0.5">
            {!note && (
              <>
                <Popover open={canMenu} onOpenChange={setCanMenu}>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="ghost" size="icon" className="size-10 rounded-full text-text-secondary" aria-label="پاسخ‌های آماده" title="پاسخ‌های آماده" disabled={canned.length === 0}><Zap aria-hidden /></Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" dir="rtl" className="w-80 max-w-[calc(100vw-2rem)] gap-1 p-2">
                    <p className="px-2 py-1 text-caption font-semibold text-text-muted">پاسخ‌های آماده (در تنظیمات قابل ویرایش)</p>
                    {canned.map((t, i) => (
                      <button key={i} type="button" onClick={() => { setDraft((d) => (d ? `${d}\n${t}` : t)); setCanMenu(false); field.current?.focus() }} className="cursor-pointer rounded-lg px-3 py-2 text-start text-label leading-relaxed transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green">
                        {t}
                      </button>
                    ))}
                  </PopoverContent>
                </Popover>
                <Button type="button" variant="ghost" size="icon" className="size-10 rounded-full text-text-secondary" onClick={suggest} disabled={suggesting} aria-label="پیشنهاد پاسخ با هوش مصنوعی" title="پیشنهاد پاسخ با هوش مصنوعی">
                  {suggesting ? <Spinner /> : <Sparkles aria-hidden />}
                </Button>
              </>
            )}
            <Button type="button" variant="ghost" size="icon" className={cn('size-10 rounded-full', note ? 'bg-warning/20 text-warning-strong' : 'text-text-secondary')} aria-pressed={note} onClick={() => setMode(note ? 'reply' : 'note')} aria-label="یادداشت داخلی" title="یادداشت داخلی (مشتری نمی‌بیند)"><Lock aria-hidden /></Button>
            <Button type="button" size="icon" onClick={() => void submit()} disabled={!draft.trim() || sending} aria-label={note ? 'ثبت یادداشت' : 'ارسال پاسخ'} className={cn('size-10 rounded-full transition-transform active:scale-90', note && 'bg-warning-strong hover:bg-warning-strong/90')}>
              {sending ? <Spinner /> : <Send className="-scale-x-100" aria-hidden />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
