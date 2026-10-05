import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Bot, CheckCheck, MessageSquare, NotebookPen, RotateCcw, Search, Send, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { AdminPage } from '@/components/Admin/AdminPage'
import { ToneBadge } from '@/components/Admin/ToneBadge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { adminMiscService } from '@/services/adminOps.service'
import { conversationService } from '@/services/conversation.service'
import { useAuthStore } from '@/store/auth.store'
import type { AdminConversation, ConversationStatus, TeamMember, Tone } from '@/types/admin'
import { toFa } from '@/utils/format'
import { clockFa, timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

const STATUS: Record<ConversationStatus, { label: string; tone: Tone }> = {
  ai_active: { label: 'پاسخ با دستیار', tone: 'blue' },
  handoff_suggested: { label: 'نیاز به پاسخ انسانی', tone: 'red' },
  human_assigned: { label: 'در دست بررسی', tone: 'green' },
  closed: { label: 'بسته', tone: 'gray' },
}

type Filter = 'all' | 'attention' | 'open' | 'closed'

export function ConversationsPage() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user) as TeamMember
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('c')

  const [list, setList] = useState<AdminConversation[] | null>(null)
  const [team, setTeam] = useState<TeamMember[]>([])
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [notes, setNotes] = useState('')
  const log = useRef<HTMLDivElement>(null)

  useEffect(() => {
    conversationService.list().then(setList)
    adminMiscService.team().then(setTeam)
  }, [])

  const selected = list?.find((c) => c.id === selectedId)

  useEffect(() => {
    if (!selected) return
    setDraft('')
    setNotes(selected.internalNotes)
    if (selected.unread) {
      void conversationService.markRead(selected.id)
      setList((l) => l?.map((c) => (c.id === selected.id ? { ...c, unread: 0 } : c)) ?? l)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id])

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight })
  }, [selected?.id, selected?.messages.length])

  const rows = useMemo(() => {
    const q = query.trim()
    return (list ?? []).filter((c) => {
      const byFilter =
        filter === 'all' || (filter === 'attention' && c.status === 'handoff_suggested') ||
        (filter === 'open' && c.status !== 'closed') || (filter === 'closed' && c.status === 'closed')
      return byFilter && (!q || c.customerName.includes(q) || c.messages.some((m) => m.text.includes(q)))
    })
  }, [list, filter, query])

  const replace = (next: AdminConversation) => setList((l) => l?.map((c) => (c.id === next.id ? next : c)) ?? l)

  const send = async () => {
    if (!selected || !draft.trim() || sending) return
    setSending(true)
    replace(await conversationService.sendAdminMessage(selected.id, draft.trim(), user.id))
    setSending(false)
    setDraft('')
  }

  const attention = list?.filter((c) => c.status === 'handoff_suggested').length ?? 0

  return (
    <AdminPage title="گفتگوها" description={list ? `${toFa(attention)} گفتگو منتظر پاسخ انسانی است` : 'در حال بارگذاری…'}>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Card data-anim="block" className={cn('gap-0 py-0', selected && 'hidden xl:flex')}>
          <div className="flex flex-col gap-3 border-b border-border-soft p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-text-muted" aria-hidden />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جستجو در گفتگوها…" aria-label="جستجو در گفتگوها" className="h-11 ps-11" />
            </div>
            <ToggleGroup type="single" value={filter} onValueChange={(v) => v && setFilter(v as Filter)} spacing={2} aria-label="فیلتر گفتگوها" className="w-full flex-wrap">
              {([['all', 'همه'], ['attention', 'نیاز به پاسخ'], ['open', 'باز'], ['closed', 'بسته']] as const).map(([v, l]) => (
                <ToggleGroupItem key={v} value={v} variant="chip" size="sm">{l}</ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <ul className="flex max-h-[calc(100dvh-20rem)] min-h-64 flex-col overflow-y-auto">
            {list === null && Array.from({ length: 4 }, (_, i) => <li key={i} className="p-4"><Skeleton className="h-14 rounded-lg" /></li>)}
            {list && rows.length === 0 && <li className="p-8 text-center text-label text-text-muted">گفتگویی با این فیلتر نیست.</li>}
            {rows.map((c) => {
              const last = c.messages[c.messages.length - 1]
              return (
                <li key={c.id} className="border-b border-border-soft last:border-b-0">
                  <button
                    type="button"
                    aria-current={c.id === selectedId}
                    onClick={() => setParams({ c: c.id }, { replace: true })}
                    className={cn('flex w-full items-start gap-3 p-4 text-start transition-colors hover:bg-surface-soft', c.id === selectedId && 'bg-accent')}
                  >
                    <Avatar className="size-11"><AvatarFallback className="bg-brand-sage/60 font-bold text-brand-green">{c.customerName.charAt(0)}</AvatarFallback></Avatar>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-body font-bold">{c.customerName}</span>
                        <span className="shrink-0 text-[11px] text-text-muted">{timeAgoFa(c.updatedAt)}</span>
                      </span>
                      <span className="truncate text-label text-text-secondary">{last?.text}</span>
                      <span className="flex items-center gap-2">
                        <ToneBadge tone={STATUS[c.status].tone}>{STATUS[c.status].label}</ToneBadge>
                        {c.unread > 0 && <Badge className="size-6 rounded-full p-0 text-[11px]">{toFa(c.unread)}</Badge>}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>

        {selected ? (
          <Card data-anim="aside" className="h-[calc(100dvh-13rem)] min-h-[34rem] gap-0 overflow-hidden py-0">
            <header className="flex flex-wrap items-center gap-3 border-b border-border-soft p-4">
              <Button variant="ghost" size="icon" className="xl:hidden" aria-label="بازگشت به فهرست" onClick={() => setParams({}, { replace: true })}><ArrowRight aria-hidden /></Button>
              <Avatar className="size-11"><AvatarFallback className="bg-brand-sage/60 font-bold text-brand-green">{selected.customerName.charAt(0)}</AvatarFallback></Avatar>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h2 className="truncate text-body-lg font-bold">{selected.customerName}</h2>
                <ToneBadge tone={STATUS[selected.status].tone} className="w-fit">{STATUS[selected.status].label}</ToneBadge>
              </div>
              <div className="flex w-full flex-wrap items-center gap-2">
                <Select value={selected.assignedAdminId ?? 'none'} onValueChange={async (v) => replace(await conversationService.assign(selected.id, v === 'none' ? undefined : v))} dir="rtl">
                  <SelectTrigger className="h-10 w-40" aria-label="مسئول گفتگو"><UserRound className="size-4" aria-hidden /><SelectValue /></SelectTrigger>
                  <SelectContent dir="rtl">
                    <SelectItem value="none">بدون مسئول</SelectItem>
                    {team.filter((t) => t.active).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Popover>
                  <PopoverTrigger asChild><Button variant="outline" size="sm"><NotebookPen aria-hidden /> یادداشت داخلی</Button></PopoverTrigger>
                  <PopoverContent align="end" className="w-80 gap-3">
                    <p className="text-caption text-text-muted">این یادداشت برای مشتری دیده نمی‌شود.</p>
                    <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} aria-label="یادداشت داخلی" className="resize-none rounded-sm" />
                    <Button size="sm" onClick={async () => { replace(await conversationService.saveNotes(selected.id, notes)); toast.success('یادداشت ذخیره شد') }}>ذخیره</Button>
                  </PopoverContent>
                </Popover>
                {selected.status === 'closed' ? (
                  <Button variant="outline" size="sm" onClick={async () => replace(await conversationService.setStatus(selected.id, 'human_assigned'))}><RotateCcw aria-hidden /> بازگشایی</Button>
                ) : (
                  <Button variant="outline" size="sm" onClick={async () => { replace(await conversationService.setStatus(selected.id, 'closed')); toast.success('گفتگو بسته شد') }}><CheckCheck aria-hidden /> بستن گفتگو</Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => navigate(`/admin/customers?c=${selected.customerId}`)}>پرونده‌ی مشتری</Button>
              </div>
            </header>

            <div ref={log} role="log" aria-live="polite" aria-label="پیام‌ها" className="flex flex-1 flex-col gap-3 overflow-y-auto bg-surface-soft/60 p-4 sm:p-6">
              {selected.messages.map((m) => (
                <div key={m.id} className={cn('flex max-w-[85%] flex-col gap-1', m.sender === 'customer' ? 'self-start' : 'self-end')}>
                  {m.sender === 'ai' && <span className="flex items-center gap-1 px-1 text-[11px] text-text-muted"><Bot className="size-3" aria-hidden /> دستیار یاپراک</span>}
                  <p className={cn('rounded-lg px-4 py-3 text-body leading-relaxed', m.sender === 'customer' ? 'bg-card shadow-xs' : m.sender === 'ai' ? 'bg-accent' : 'bg-brand-green text-white')}>{m.text}</p>
                  <span className="px-1 text-[11px] text-text-muted">{clockFa(m.at)}</span>
                </div>
              ))}
            </div>

            {selected.status !== 'closed' && (
              <footer className="flex flex-col gap-3 border-t border-border-soft p-4">
                {selected.suggestedReplies.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="flex items-center gap-2 text-caption text-text-muted"><Badge variant="outline">پیش‌نویس</Badge> دستیار پیشنهاد می‌دهد؛ تا شما نفرستید ارسال نمی‌شود.</span>
                    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                      {selected.suggestedReplies.map((r) => (
                        <button key={r} type="button" onClick={() => setDraft(r)} className="rounded-lg border border-dashed border-border bg-card p-3 text-start text-label leading-relaxed transition-colors hover:bg-accent sm:max-w-sm">{r}</button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="flex items-end gap-2">
                  <Textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') void send() }}
                    rows={2}
                    placeholder="پاسخ خود را بنویسید…"
                    aria-label="پاسخ شما"
                    className="min-h-14 flex-1 resize-none rounded-sm bg-card p-3"
                  />
                  <Button size="icon-lg" onClick={send} disabled={!draft.trim() || sending} aria-label="ارسال پاسخ">{sending ? <Spinner /> : <Send className="-scale-x-100" aria-hidden />}</Button>
                </div>
              </footer>
            )}
          </Card>
        ) : (
          <Card className="hidden min-h-[34rem] xl:flex">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon"><MessageSquare aria-hidden /></EmptyMedia>
                <EmptyTitle>یک گفتگو را انتخاب کنید</EmptyTitle>
                <EmptyDescription>پیام‌ها، پیش‌نویس‌های دستیار و یادداشت داخلی همین‌جا نمایش داده می‌شوند.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </Card>
        )}
      </div>
    </AdminPage>
  )
}
