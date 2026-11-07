import { Flame, ImageIcon } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { ToneBadge } from '@/components/Admin/ToneBadge'
import { avatarTint } from '@/components/Admin/crm/crm-utils'
import type { CrmCustomer } from '@/types/admin'
import { formatPhoneFa, toFa } from '@/utils/format'
import { timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

interface CustomerCardProps {
  customer: CrmCustomer
  ownerName?: string
  selected: boolean
  onSelect: () => void
  onDragStart: (e: React.DragEvent) => void
  onDragEnd: () => void
}

export function CustomerCard({ customer: c, ownerName, selected, onSelect, onDragStart, onDragEnd }: CustomerCardProps) {
  const cover = c.images[0]
  const hot = c.badge?.tone === 'red'
  return (
    <button
      type="button"
      draggable
      data-card-id={c.id}
      aria-pressed={selected}
      onClick={onSelect}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cn(
        'group flex w-full cursor-grab flex-col gap-3 rounded-xl border bg-card p-3.5 text-start shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-brand-sage hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green active:cursor-grabbing motion-reduce:transition-none',
        selected ? 'border-brand-green shadow-md ring-1 ring-brand-green' : 'border-border-soft'
      )}
    >
      <span className="flex items-center gap-2.5">
        <Avatar className="size-9 shrink-0"><AvatarFallback className={cn('text-label font-bold', avatarTint(c.name))}>{c.name.charAt(0)}</AvatarFallback></Avatar>
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-body font-bold">{c.name}</span>
            {hot && <Flame className="size-4 shrink-0 text-error" aria-label="سرنخ داغ" />}
          </span>
          <bdi dir="ltr" className="truncate text-start text-caption text-text-muted">{formatPhoneFa(c.phone)}</bdi>
        </span>
      </span>

      {cover && (
        <span className="relative block aspect-[16/9] overflow-hidden rounded-lg bg-surface-soft">
          <img src={cover} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none" />
          {c.images.length > 1 && (
            <span className="absolute bottom-2 start-2 flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-caption font-semibold text-white backdrop-blur-sm">
              <ImageIcon className="size-3" aria-hidden /> {toFa(c.images.length)}
            </span>
          )}
        </span>
      )}

      {c.product && (
        <span className="flex items-center gap-2 text-label text-text-secondary">
          {c.fabric && <span className="size-3.5 shrink-0 rounded-full border border-border" style={{ backgroundColor: c.fabric.hex }} aria-hidden />}
          <span className="truncate">{c.product}{c.fabric ? ` · ${c.fabric.name}` : ''}</span>
        </span>
      )}

      {c.tags.length > 0 && (
        <span className="flex flex-wrap gap-1.5">
          {c.tags.slice(0, 2).map((t) => <span key={t} className="rounded-full bg-accent px-2.5 py-0.5 text-caption text-text-secondary">{t}</span>)}
          {c.tags.length > 2 && <span className="rounded-full bg-accent px-2.5 py-0.5 text-caption text-text-muted">+{toFa(c.tags.length - 2)}</span>}
        </span>
      )}

      <span className="flex flex-wrap items-center justify-between gap-2 border-t border-border-soft pt-2.5">
        {c.badge ? <ToneBadge tone={c.badge.tone}>{c.badge.label}</ToneBadge> : <span className="text-caption text-text-muted">{timeAgoFa(c.lastActivityAt)}</span>}
        <span className="flex shrink-0 items-center gap-2 whitespace-nowrap text-caption text-text-muted">
          {c.badge && <span>{timeAgoFa(c.lastActivityAt)}</span>}
          {ownerName && <span className="flex size-6 items-center justify-center rounded-full bg-brand-sage/50 text-caption font-bold text-brand-green" title={`مسئول: ${ownerName}`} aria-label={`مسئول: ${ownerName}`}>{ownerName.charAt(0)}</span>}
        </span>
      </span>
    </button>
  )
}
