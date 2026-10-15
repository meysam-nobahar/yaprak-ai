import { Bot, Clock3, Inbox, Search } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { avatarTint } from '@/components/Admin/crm/crm-utils'
import { STATUS_META, displayName, waitingFor } from '@/components/Admin/inbox/inbox-utils'
import type { ChatStatus, InboxCounts, InboxFilter, InboxItem } from '@/types/admin'
import { toFa } from '@/utils/format'
import { timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

const TABS: { value: ChatStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'همه' },
  { value: 'waiting_human', label: 'منتظر کارشناس' },
  { value: 'human', label: 'با کارشناس' },
  { value: 'ai', label: 'دستیار' },
  { value: 'resolved', label: 'بسته‌شده' },
]

const PREFIX = { customer: '', ai: 'دستیار: ', admin: 'شما: ', system: '' } as const

interface Props {
  items: InboxItem[] | null
  counts: InboxCounts | null
  filter: Required<InboxFilter>
  onFilter: (next: Partial<InboxFilter>) => void
  selectedId: string | null
  onSelect: (id: string) => void
}

export function InboxList({ items, counts, filter, onFilter, selectedId, onSelect }: Props) {
  const status = filter.status === 'open' ? 'all' : filter.status
  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex flex-col gap-3 border-b border-border-soft p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-text-muted" aria-hidden />
          <Input value={filter.query} onChange={(e) => onFilter({ query: e.target.value })} placeholder="نام، شماره، تیکت یا متن پیام…" aria-label="جستجوی گفتگوها" className="h-11 ps-10" />
        </div>
        <Select value={filter.assigned} onValueChange={(v) => onFilter({ assigned: v as InboxFilter['assigned'] })} dir="rtl">
          <SelectTrigger className="h-10 w-full" aria-label="فیلتر مسئول"><SelectValue /></SelectTrigger>
          <SelectContent dir="rtl">
            <SelectItem value="all">گفتگوهای همه</SelectItem>
            <SelectItem value="me">گفتگوهای من</SelectItem>
            <SelectItem value="none">بدون مسئول</SelectItem>
          </SelectContent>
        </Select>
        {(counts?.atRisk ?? 0) > 0 || filter.risk ? (
          <button type="button" aria-pressed={filter.risk} onClick={() => onFilter({ risk: !filter.risk })} className={cn('flex h-10 cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 text-label font-semibold transition-colors', filter.risk ? 'border-error bg-error text-white' : 'border-error/40 bg-error/5 text-error hover:bg-error/10')}>
            <span className="flex items-center gap-2"><Clock3 className="size-4" aria-hidden /> فقط گفتگوهای در خطر</span>
            <span className="rounded-full bg-white/25 px-2 text-[11px] leading-5">{toFa(counts?.atRisk ?? 0)}</span>
          </button>
        ) : null}
        <div role="tablist" aria-label="وضعیت گفتگو" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TABS.map((t) => {
            const n = counts?.[t.value] ?? 0
            const active = status === t.value
            const urgent = t.value === 'waiting_human' && n > 0
            return (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFilter({ status: t.value })}
                className={cn(
                  'flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-caption font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green',
                  active ? 'border-brand-green bg-brand-green text-white' : 'border-border-soft bg-card text-text-secondary hover:border-brand-sage hover:text-text-primary'
                )}
              >
                {t.label}
                <span className={cn('rounded-full px-1.5 text-[11px] leading-5', active ? 'bg-white/20' : urgent ? 'bg-warning/15 text-warning' : 'bg-surface-soft text-text-muted')}>{toFa(n)}</span>
              </button>
            )
          })}
        </div>
      </div>

      <ul className="min-h-0 flex-1 overflow-y-auto" aria-label="فهرست گفتگوها">
        {items === null && Array.from({ length: 5 }, (_, i) => <li key={i} className="border-b border-border-soft p-3"><Skeleton className="h-16 rounded-lg" /></li>)}
        {items?.length === 0 && (
          <li className="flex flex-col items-center gap-3 px-6 py-14 text-center text-text-muted">
            <Inbox className="size-8" aria-hidden />
            <span className="text-label">{filter.query ? 'گفتگویی با این جستجو پیدا نشد.' : 'هنوز گفتگویی در این بخش نیست.'}</span>
          </li>
        )}
        {items?.map((c) => {
          const wait = waitingFor(c)
          const meta = STATUS_META[c.status]
          const name = displayName(c)
          const selected = c.id === selectedId
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onSelect(c.id)}
                aria-current={selected}
                className={cn(
                  'flex w-full cursor-pointer gap-3 border-b border-s-[3px] border-border-soft p-3.5 text-start transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-green',
                  selected ? 'border-s-brand-green bg-accent' : 'border-s-transparent hover:bg-surface-soft'
                )}
              >
                <Avatar className="size-10 shrink-0"><AvatarFallback className={cn('text-label font-bold', avatarTint(name))}>{c.customer ? name.charAt(0) : <Bot className="size-4" aria-hidden />}</AvatarFallback></Avatar>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={cn('truncate text-body', c.unreadAdmin > 0 ? 'font-extrabold' : 'font-bold')}>{name}</span>
                      <span className="shrink-0 text-[11px] text-text-muted">#{toFa(c.ticketNo)}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-text-muted">{timeAgoFa(c.lastMessageAt)}</span>
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className={cn('truncate text-label', c.unreadAdmin > 0 ? 'font-semibold text-text-primary' : 'text-text-secondary')}>{PREFIX[c.lastSender]}{c.lastMessagePreview || '—'}</span>
                    {c.unreadAdmin > 0 && <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-green px-1.5 text-[11px] font-bold text-white" aria-label={`${toFa(c.unreadAdmin)} پیام خوانده‌نشده`}>{toFa(c.unreadAdmin)}</span>}
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={cn('flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold', meta.chip)}>
                      <span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden />
                      {meta.label}
                    </span>
                    {wait && <span title={wait.hint} className={cn('flex items-center gap-1 text-[11px]', wait.critical ? 'rounded-full bg-error px-2 py-0.5 font-bold text-white' : wait.late ? 'rounded-full bg-error/10 px-2 py-0.5 font-semibold text-error' : 'text-text-muted')}><Clock3 className="size-3" aria-hidden /> {wait.text} انتظار{wait.late ? ' · دیر شده' : ''}</span>}
                    {c.status === 'waiting_human' && !c.assignedName && <span className="rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-semibold text-warning">بدون مسئول</span>}
                    {c.assignedName && <span className="ms-auto truncate text-[11px] text-text-muted">{c.assignedName}</span>}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
