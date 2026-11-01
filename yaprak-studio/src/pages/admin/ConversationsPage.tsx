import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Headset, MessageSquarePlus, MessagesSquare, ServerOff } from 'lucide-react'
import { toast } from 'sonner'
import { AdminPage } from '@/components/Admin/AdminPage'
import { ContextPanel } from '@/components/Admin/inbox/ContextPanel'
import { InboxList } from '@/components/Admin/inbox/InboxList'
import { ThreadView } from '@/components/Admin/inbox/ThreadView'
import { NewChatDialog } from '@/components/Admin/inbox/NewChatDialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { API_ENABLED } from '@/lib/api'
import { adminMiscService } from '@/services/adminOps.service'
import { adminSettingsService } from '@/services/adminSettings.service'
import { conversationService } from '@/services/conversation.service'
import type { ChatStatus, InboxCounts, InboxDetail, InboxFilter, InboxItem, TeamMember } from '@/types/admin'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

const LIST_EVERY = 8_000
const THREAD_EVERY = 4_000

const msg = (e: unknown) => (e instanceof Error ? e.message : undefined)

/** The team's inbox: every conversation as a ticket, with the thread, the customer and what the assistant remembers. */
export function ConversationsPage() {
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('c')
  const wide = useMediaQuery('(min-width: 1280px)')
  const split = useMediaQuery('(min-width: 1024px)')

  const [filter, setFilter] = useState<Required<InboxFilter>>({ status: 'all', assigned: 'all', query: '', risk: false })
  const [list, setList] = useState<{ items: InboxItem[]; counts: InboxCounts } | null>(null)
  const [detail, setDetail] = useState<InboxDetail | null>(null)
  const [team, setTeam] = useState<TeamMember[]>([])
  const [canned, setCanned] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [ctxOpen, setCtxOpen] = useState(false)
  const [starting, setStarting] = useState(false)
  const lastSeq = useRef(0)
  const listLoaded = useRef(false)

  // depends on the filter only: depending on the list itself would reload it after every reload
  const loadList = useCallback(async () => {
    try {
      setList(await conversationService.list(filter))
      listLoaded.current = true
    } catch (e) {
      if (!listLoaded.current) toast.error('فهرست گفتگوها دریافت نشد', { description: msg(e) })
    }
  }, [filter])

  // the list refreshes by itself; typing in the search box waits a moment before asking
  useEffect(() => {
    if (!API_ENABLED) return
    const first = setTimeout(() => void loadList(), filter.query ? 250 : 0)
    const tick = setInterval(() => { if (!document.hidden) { void loadList() } }, LIST_EVERY)
    return () => { clearTimeout(first); clearInterval(tick) }
  }, [loadList, filter.query])

  useEffect(() => {
    if (!API_ENABLED) return
    adminMiscService.team().then(setTeam).catch(() => undefined)
    adminSettingsService.load().then((s) => s && setCanned(s.assistant.cannedReplies)).catch(() => undefined)
  }, [])

  // open the chosen conversation, mark it read, and keep it fresh
  useEffect(() => {
    if (!API_ENABLED || !selectedId) return
    let alive = true
    conversationService
      .detail(selectedId)
      .then((d) => {
        if (!alive) return
        setDetail(d)
        lastSeq.current = d.messages.at(-1)?.seq ?? 0
        if (d.conversation.unreadAdmin > 0) void conversationService.markRead(selectedId).then(() => loadList())
      })
      .catch((e) => {
        if (!alive) return
        toast.error('گفتگو باز نشد', { description: msg(e) })
        setParams({}, { replace: true })
      })
    const tick = setInterval(async () => {
      if (document.hidden) return
      try {
        const r = await conversationService.poll(selectedId, lastSeq.current)
        if (!alive) return
        if (r.messages.length) {
          lastSeq.current = r.messages.at(-1)!.seq
          setDetail((d) => (d && d.conversation.id === selectedId ? { ...d, conversation: r.conversation, messages: [...d.messages, ...r.messages.filter((m) => !d.messages.some((x) => x.seq === m.seq))] } : d))
          if (r.messages.some((m) => m.sender === 'customer')) void conversationService.markRead(selectedId)
          void loadList()
        } else {
          setDetail((d) => (d && d.conversation.id === selectedId && d.conversation.status !== r.conversation.status ? { ...d, conversation: r.conversation } : d))
        }
      } catch {
        /* the next tick tries again */
      }
    }, THREAD_EVERY)
    return () => { alive = false; clearInterval(tick) }
    // loadList changes with the filter; the open thread must not reload for that
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, setParams])

  const select = (id: string | null) => {
    if (id !== selectedId) setDetail(null)
    setParams(id ? { c: id } : {}, { replace: true })
  }

  const onFilter = (next: Partial<InboxFilter>) => setFilter((f) => ({ ...f, ...next }) as Required<InboxFilter>)

  const refresh = (d: InboxDetail) => {
    setDetail(d)
    lastSeq.current = d.messages.at(-1)?.seq ?? 0
    void loadList()
  }

  const guarded = async (fn: () => Promise<void>, failure: string) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast.error(failure, { description: msg(e) })
    } finally {
      setBusy(false)
    }
  }

  const id = detail?.conversation.id ?? selectedId ?? ''
  const waiting = list?.counts.waiting_human ?? 0

  if (!API_ENABLED) {
    return (
      <AdminPage title="گفتگوها" description="صندوق پیام و تیکت‌های مشتریان">
        <Card className="items-center gap-3 p-10 text-center">
          <ServerOff className="size-8 text-text-muted" aria-hidden />
          <p className="text-body-lg font-bold">برای مدیریت گفتگوها، برنامه باید به سرور وصل باشد.</p>
          <p className="max-w-md text-label text-text-secondary">گفتگوی مشتریان با دستیار روی سرور ذخیره می‌شود تا شما بتوانید ببینید، پاسخ بدهید و گفتگو را تحویل بگیرید.</p>
        </Card>
      </AdminPage>
    )
  }

  const listPane = <InboxList items={list?.items ?? null} counts={list?.counts ?? null} filter={filter} onFilter={onFilter} selectedId={selectedId} onSelect={select} />

  const threadPane = detail ? (
    <ThreadView
      key={detail.conversation.id}
      detail={detail}
      canned={canned}
      busy={busy}
      onBack={split ? undefined : () => select(null)}
      onContext={wide ? undefined : () => setCtxOpen(true)}
      onReply={async (text) => {
        const r = await conversationService.reply(id, text)
        lastSeq.current = Math.max(lastSeq.current, r.message.seq)
        setDetail((d) => (d ? { ...d, conversation: r.conversation, messages: [...d.messages, r.message] } : d))
        void loadList()
      }}
      onNote={async (text) => refresh(await conversationService.addNote(id, text))}
      onStatus={(s: ChatStatus) =>
        guarded(async () => {
          refresh(await conversationService.setStatus(id, s))
          toast.success({ ai: 'گفتگو به دستیار برگشت', human: 'گفتگو را تحویل گرفتید', resolved: 'گفتگو بسته شد', waiting_human: 'در انتظار کارشناس' }[s])
        }, 'تغییر وضعیت انجام نشد')
      }
      onSuggest={() => conversationService.suggest(id)}
    />
  ) : selectedId ? (
    <div className="flex flex-1 flex-col gap-3 p-4"><Skeleton className="h-16 rounded-xl" /><Skeleton className="h-full min-h-60 rounded-xl" /></div>
  ) : (
    <div className="m-auto flex max-w-sm flex-col items-center gap-3 p-8 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-accent text-brand-green"><MessagesSquare className="size-7" aria-hidden /></span>
      <p className="text-body-lg font-bold">یک گفتگو را انتخاب کنید</p>
      <p className="text-label leading-relaxed text-text-secondary">
        {waiting > 0 ? <><Headset className="me-1 inline size-4 text-warning" aria-hidden />{toFa(waiting)} مشتری منتظر پاسخ کارشناس است؛ بالای فهرست دیده می‌شوند.</> : 'گفتگوهایی که دستیار به شما ارجاع می‌دهد بالای فهرست می‌آیند.'}
      </p>
    </div>
  )

  const ctxPane = detail && (
    <ContextPanel
      detail={detail}
      team={team}
      onAssign={(adminId) => guarded(async () => refresh(await conversationService.assign(id, adminId)), 'تغییر مسئول انجام نشد')}
      onSaveMemory={async (m) => {
        const mem = await conversationService.saveMemory(id, m)
        setDetail((d) => (d ? { ...d, memory: mem } : d))
        return mem
      }}
    />
  )

  return (
    <AdminPage
      title="گفتگوها"
      description={list ? `${toFa(list.counts.all)} گفتگو${waiting ? ` · ${toFa(waiting)} منتظر کارشناس` : ''}` : 'در حال بارگذاری…'}
      actions={<Button onClick={() => setStarting(true)}><MessageSquarePlus data-icon="inline-start" aria-hidden /> گفتگوی تازه</Button>}
    >
      <NewChatDialog open={starting} onOpenChange={setStarting} canned={canned} onStarted={(cid) => { setFilter((f) => ({ ...f, status: 'all', assigned: 'all', query: '', risk: false })); select(cid); void loadList() }} />
      <div
        className={cn(
          'grid h-[calc(100dvh-12.5rem)] min-h-[34rem] overflow-hidden rounded-2xl border border-border-soft bg-card shadow-xs',
          wide ? 'grid-cols-[22rem_minmax(0,1fr)_21rem]' : split ? 'grid-cols-[20rem_minmax(0,1fr)]' : 'grid-cols-1'
        )}
      >
        <section aria-label="گفتگوها" className={cn('flex min-h-0 flex-col border-border-soft', split ? 'border-e' : selectedId && 'hidden')}>{listPane}</section>
        <section aria-label="گفتگوی انتخاب‌شده" className={cn('flex min-h-0 min-w-0 flex-col', !split && !selectedId && 'hidden')}>{threadPane}</section>
        {wide && <aside aria-label="اطلاعات مشتری" className="min-h-0 overflow-y-auto border-s border-border-soft bg-surface-soft/40">{ctxPane}</aside>}
      </div>

      {!wide && (
        <Sheet open={ctxOpen && Boolean(detail)} onOpenChange={setCtxOpen}>
          <SheetContent side="left" dir="rtl" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-sm">
            <SheetHeader className="sr-only">
              <SheetTitle>اطلاعات مشتری</SheetTitle>
              <SheetDescription>مشتری، مسئول گفتگو و حافظهٔ دستیار</SheetDescription>
            </SheetHeader>
            <div className="pt-10">{ctxPane}</div>
          </SheetContent>
        </Sheet>
      )}
    </AdminPage>
  )
}
