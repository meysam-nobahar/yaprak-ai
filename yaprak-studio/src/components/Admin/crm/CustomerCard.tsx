import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { ToneBadge } from '@/components/Admin/ToneBadge'
import type { CrmCustomer } from '@/types/admin'
import { formatPhoneFa } from '@/utils/format'
import { timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

interface CustomerCardProps {
  customer: CrmCustomer
  selected: boolean
  onSelect: () => void
  onDragStart: (e: React.DragEvent) => void
  onDragEnd: () => void
}

export function CustomerCard({ customer: c, selected, onSelect, onDragStart, onDragEnd }: CustomerCardProps) {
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
        'flex w-full cursor-grab flex-col gap-2.5 rounded-lg border bg-card p-3.5 text-start shadow-xs transition-shadow hover:shadow-sm active:cursor-grabbing',
        selected ? 'border-2 border-brand-green' : 'border-border-soft'
      )}
    >
      <span className="flex items-center gap-2.5">
        <Avatar className="size-8"><AvatarFallback className="bg-brand-sage/60 text-label font-bold text-brand-green">{c.name.charAt(0)}</AvatarFallback></Avatar>
        <span className="truncate text-body font-bold">{c.name}</span>
      </span>
      <span className="text-caption text-text-secondary">{formatPhoneFa(c.phone)}</span>
      {c.product && (
        <span className="flex items-center gap-2 text-label text-text-secondary">
          {c.fabric && <span className="size-3.5 shrink-0 rounded-full border border-border" style={{ backgroundColor: c.fabric.hex }} aria-hidden />}
          <span className="truncate">{c.product}{c.fabric ? ` · ${c.fabric.name}` : ''}</span>
        </span>
      )}
      {c.badge && <ToneBadge tone={c.badge.tone} className="w-fit">{c.badge.label}</ToneBadge>}
      <span className="text-caption text-text-muted">{timeAgoFa(c.lastActivityAt)}</span>
    </button>
  )
}
