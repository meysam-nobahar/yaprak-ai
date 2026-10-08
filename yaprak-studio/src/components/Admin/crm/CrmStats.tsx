import { Flame, ImageIcon, UserRoundX, UsersRound } from 'lucide-react'
import type { CrmCustomer } from '@/types/admin'
import { toFa } from '@/utils/format'

interface Props {
  customers: CrmCustomer[] | null
}

/** Four numbers that say where attention is needed today. */
export function CrmStats({ customers }: Props) {
  const list = customers ?? []
  const items = [
    { icon: UsersRound, label: 'کل مشتریان', value: list.length, hint: 'در همهٔ مرحله‌ها', tone: undefined },
    { icon: Flame, label: 'سرنخ داغ', value: list.filter((c) => c.badge?.tone === 'red').length, hint: 'آمادهٔ پیگیری', tone: 'text-error bg-error/10' },
    { icon: UserRoundX, label: 'بدون مسئول', value: list.filter((c) => !c.ownerId).length, hint: 'کسی پیگیر نیست', tone: 'text-warning bg-warning/10' },
    { icon: ImageIcon, label: 'پیش‌نمایش‌ها', value: list.reduce((n, c) => n + (c.previews ?? c.images.length), 0), hint: 'ساخته‌شده توسط مشتریان', tone: undefined },
  ]
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="خلاصهٔ مشتریان">
      {items.map(({ icon: Icon, label, value, hint, tone }) => (
        <li key={label} className="flex items-center gap-3 rounded-xl border border-border-soft bg-card p-3.5 sm:p-4">
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${tone ?? 'bg-accent text-brand-green'}`}><Icon className="size-5" aria-hidden /></span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="text-h3 font-extrabold">{customers ? toFa(value) : '—'}</span>
            <span className="truncate text-label font-semibold text-text-secondary">{label}</span>
            <span className="hidden truncate text-caption text-text-muted sm:block">{hint}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
