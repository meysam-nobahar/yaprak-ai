import { ArrowRightLeft, CalendarCheck, ImageIcon, MessageCircle, LogIn, MessageSquareText, MessagesSquare, ReceiptText, StickyNote, Tag, UserCheck, UserPlus } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { dateTimeFa } from '@/components/Admin/crm/crm-utils'
import type { TimelineEvent, TimelineKind } from '@/types/admin'
import { timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

const ICON: Record<TimelineKind, LucideIcon> = {
  signup: UserPlus,
  lead: UserPlus,
  login: LogIn,
  preview: ImageIcon,
  stage: ArrowRightLeft,
  owner: UserCheck,
  tags: Tag,
  sms: MessageSquareText,
  note: StickyNote,
  chat: MessagesSquare,
  quote: ReceiptText,
  booking: CalendarCheck,
  whatsapp: MessageCircle,
}

const KIND_LABEL: Record<TimelineKind, string> = {
  signup: 'ثبت‌نام',
  lead: 'افزوده شد',
  login: 'ورود',
  preview: 'پیش‌نمایش',
  stage: 'مرحله',
  owner: 'مسئول',
  tags: 'برچسب',
  sms: 'پیامک',
  note: 'یادداشت',
  chat: 'گفتگو',
  quote: 'پیش‌فاکتور',
  booking: 'مشاوره',
  whatsapp: 'واتس‌اپ',
}

/** Everything that happened with this customer, newest first. */
export function CustomerTimeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) return <p className="rounded-lg bg-surface-soft p-4 text-label text-text-secondary">هنوز سابقه‌ای ثبت نشده است.</p>
  return (
    <ol className="relative flex flex-col" aria-label="سوابق مشتری">
      {events.map((e, i) => {
        const Icon = ICON[e.kind]
        const failed = e.status === 'failed'
        return (
          <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
            {i < events.length - 1 && <span aria-hidden className="absolute start-[17px] top-9 bottom-0 w-px bg-border-soft" />}
            <span className={cn('z-10 flex size-9 shrink-0 items-center justify-center rounded-full border', failed ? 'border-error/30 bg-error/10 text-error' : 'border-border-soft bg-accent text-brand-green')}>
              <Icon className="size-4" aria-hidden />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1 pt-0.5">
              <div className="flex items-start justify-between gap-3">
                <span className={cn('text-label leading-relaxed', e.kind === 'note' ? 'font-normal' : 'font-semibold')}>{e.title}</span>
                <span className="shrink-0 rounded-full bg-surface-soft px-2 py-0.5 text-caption text-text-muted">{KIND_LABEL[e.kind]}</span>
              </div>
              {e.detail && <span className={cn('text-caption', failed ? 'text-error' : 'text-text-secondary')}>{e.detail}</span>}
              {e.image && <img src={e.image} alt="" loading="lazy" className="mt-1 aspect-[16/9] w-full max-w-60 rounded-lg border border-border-soft object-cover" />}
              <span className="text-caption text-text-muted" title={dateTimeFa(e.at)}>
                {e.by ? `${e.by} · ` : ''}{timeAgoFa(e.at)}
              </span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
