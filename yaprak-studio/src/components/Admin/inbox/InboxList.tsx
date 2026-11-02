import { Bot, CheckCheck, Clock3, Headset, Inbox, ListFilter, MessageSquarePlus, Search, X } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { avatarTint } from '@/components/Admin/crm/crm-utils'
import { STATUS_META, displayName, waitingFor } from '@/components/Admin/inbox/inbox-utils'
import type { ChatStatus, InboxCounts, InboxFilter, InboxItem } from '@/types/admin'
import { toFa } from '@/utils/format'
import { timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

const TABS: { value: ChatStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'همه' },
  { value: 'waiting_human', label: 'منتظر' },
  { value: 'human', label: 'فعال' },
  { value: 'ai', label: 'دستیار' },
  { value: 'resolved', label: 'بسته' },
]

const ASSIGNED: { value: InboxFilter['assigned']; label: string }[] = [
  { value: 'all', label: 'همهٔ گفتگوها' },
  { value: 'me', label: 'گفتگوهای من' },
  { value: 'none', label: 'بدون مسئول' },
]

const PREFIX = { customer: '', ai: 'دستیار: ', admin: 'شما: ', system: '' } as const

interface Props {
  items: InboxItem[] | null
  counts: InboxCounts | null
  filter: Required<InboxFilter>
  onFilter: (next: Partial<InboxFilter>) => void
  selectedId: string | null
  onSelect: (id: string) => void
  onNew: () => void
}

/** The chat list, in the way people already know from messengers: a round avatar, the name and time, a one-line preview and the unread count. */
export function InboxList({ items, counts, filter, onFilter, selectedId, onSelect, onNew }: Props) {
  const status = filter.status === 'open' ? 'all' : filter.status
  const narrowed = filter.assigned !== 'all' || filter.risk
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-2 px-3 pt-3">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-text-muted" aria-hidden />
            <Input value={filter.query} onChange={(e) => onFilter({ query: e.target.value })} placeholder="جستجو در گفتگوها" aria-label="جستجوی گفتگوها" className="h-11 rounded-full border-transparent bg-surface-soft ps-10 pe-10 focus-visible:bg-card" />
            {filter.query && <button type="button" onClick={() => onFilter({ query: '' })} aria-label="پاک کردن جستجو" className="absolute end-1.5 top-1/2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-text-muted hover:bg-border-soft"><X className="size-4" aria-hidden /></button>}
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon" className="relative size-11 shrink-0 rounded-full" aria-label="فیلتر گفتگوها">
                <ListFilter aria-hidden />
                {narrowed && <span className="absolute end-2 top-2 size-2 rounded-full bg-brand-green ring-2 ring-card" aria-hidden />}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" dir="rtl" className="w-64 gap-1 p-2">
              <p className="px-2 py-1 text-caption font-semibold text-text-muted">مسئول گفتگو</p>
              {ASSIGNED.map((a) => (
                <button key={a.value} type="button" aria-pressed={filter.assigned === a.value} onClick={() => onFilter({ assigned: a.value })} className={cn('flex h-10 cursor-pointer items-center justify-between rounded-lg px-3 text-label transition-colors hover:bg-surface-soft', filter.assigned === a.value && 'bg-accent font-semibold')}>
                  {a.label}
                  {filter.assigned === a.value && <CheckCheck className="size-4 text-brand-green" aria-hidden />}
                </button>
              ))}
              <p className="mt-1 px-2 py-1 text-caption font-semibold text-text-muted">فوریت</p>
              <button type="button" aria-pressed={filter.risk} onClick={() => onFilter({ risk: !filter.risk })} className={cn('flex h-10 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 text-label transition-colors hover:bg-surface-soft', filter.risk && 'bg-error/10 font-semibold text-error')}>
                <span className="flex items-center gap-2"><Clock3 className="size-4" aria-hidden /> فقط گفتگوهای در خطر</span>
                <span className="text-caption text-text-muted">{toFa(counts?.atRisk ?? 0)}</span>
              </button>
              {narrowed && <Button variant="ghost" size="sm" className="mt-1" onClick={() => onFilter({ assigned: 'all', risk: false })}>پاک کردن فیلترها</Button>}
            </PopoverContent>
          </Popover>
          <Button variant="default" size="icon" className="size-11 shrink-0 rounded-full" onClick={onNew} aria-label="گفتگوی تازه"><MessageSquarePlus aria-hidden /></Button>
        </div>

        <div role="tablist" aria-label="وضعیت گفتگو" className="-mx-3 flex justify-between overflow-x-auto border-b border-border-soft px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TABS.map((t) => {
            const n = counts?.[t.value] ?? 0
            const active = status === t.value
            const urgent = t.value === 'waiting_human' && n > 0
            return (
              <button
                key={t.value}
                type="button"
                role="tab"
                title={t.value === 'human' ? 'گفتگوهایی که کارشناس پاسخ می‌دهد' : undefined}
                aria-selected={active}
                onClick={() => onFilter({ status: t.value })}
                className={cn(
                  'relative flex h-11 shrink-0 cursor-pointer items-center gap-1.5 px-2.5 text-label font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-green',
                  active ? 'text-brand-ink' : 'text-text-secondary hover:text-text-primary'
                )}
              >
                {t.label}
                {n > 0 && t.value !== 'all' && <span className={cn('min-w-5 rounded-full px-1.5 text-caption leading-5', active ? 'bg-brand-green text-white' : urgent ? 'bg-warning/15 text-warning-strong' : 'bg-surface-soft text-text-muted')}>{toFa(n)}</span>}
                <span className={cn('absolute inset-x-2.5 bottom-0 h-0.5 rounded-full bg-brand-green transition-opacity', active ? 'opacity-100' : 'opacity-0')} aria-hidden />
              </button>
            )
          })}
        </div>
      </div>

      <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5" aria-label="فهرست گفتگوها">
        {items === null && Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="flex items-center gap-3 p-3"><Skeleton className="size-[52px] shrink-0 rounded-full" /><span className="flex flex-1 flex-col gap-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3.5 w-4/5" /></span></li>
        ))}
        {items?.length === 0 && (
          <li className="flex flex-col items-center gap-3 px-6 py-16 text-center text-text-muted">
            <span className="flex size-14 items-center justify-center rounded-full bg-surface-soft"><Inbox className="size-7" aria-hidden /></span>
            <span className="text-label leading-relaxed">{filter.query ? 'گفتگویی با این جستجو پیدا نشد.' : 'هنوز گفتگویی در این بخش نیست.'}</span>
          </li>
        )}
        {items?.map((c) => {
          const wait = waitingFor(c)
          const name = displayName(c)
          const selected = c.id === selectedId
          const unread = c.unreadAdmin > 0
          const meta = STATUS_META[c.status]
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onSelect(c.id)}
                aria-current={selected}
                className={cn(
                  'group flex w-full cursor-pointer items-center gap-3 rounded-xl p-3 text-start transition-[background-color,transform] duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green',
                  selected ? 'bg-brand-green text-white' : 'hover:bg-surface-soft'
                )}
              >
                <span className="relative shrink-0">
                  <Avatar className="size-[52px]"><AvatarFallback className={cn('text-body-lg font-bold', selected ? 'bg-white/20 text-white' : avatarTint(name))}>{c.customer ? name.charAt(0) : <Bot className="size-5" aria-hidden />}</AvatarFallback></Avatar>
                  <span className={cn('absolute -bottom-0.5 -end-0.5 size-3.5 rounded-full ring-[3px]', selected ? 'ring-brand-green' : 'ring-card group-hover:ring-surface-soft', meta.dot)} title={meta.label} aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className={cn('truncate text-body', unread ? 'font-extrabold' : 'font-bold')}>{name}</span>
                    <span className={cn('shrink-0 text-caption', selected ? 'text-white/80' : unread ? 'font-semibold text-brand-ink' : 'text-text-muted')}>{timeAgoFa(c.lastMessageAt)}</span>
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className={cn('truncate text-label', selected ? 'text-white/90' : unread ? 'font-semibold text-text-primary' : 'text-text-secondary')}>
                      {PREFIX[c.lastSender] && <span className={selected ? 'text-white' : 'text-brand-ink'}>{PREFIX[c.lastSender]}</span>}
                      {c.lastMessagePreview || '—'}
                    </span>
                    {unread && <span className={cn('flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-caption font-bold', selected ? 'bg-white text-brand-ink' : 'bg-brand-green text-white')} aria-label={`${toFa(c.unreadAdmin)} پیام خوانده‌نشده`}>{toFa(c.unreadAdmin)}</span>}
                  </span>
                  {(wait || c.status === 'waiting_human') && (
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption font-semibold">
                      <span className={cn('flex items-center gap-1 rounded-full px-2 py-0.5', selected ? 'bg-white/20 text-white' : wait?.critical ? 'bg-error text-white' : wait?.late ? 'bg-error/10 text-error' : 'bg-warning/15 text-warning-strong')} title={wait?.hint}>
                        <Headset className="size-3" aria-hidden /> {wait ? `${wait.text}${wait.late ? ' · دیر شده' : ''}` : 'منتظر کارشناس'}
                      </span>
                      {!c.assignedName && <span className={selected ? 'text-white/80' : 'text-text-muted'}>بدون مسئول</span>}
                    </span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
