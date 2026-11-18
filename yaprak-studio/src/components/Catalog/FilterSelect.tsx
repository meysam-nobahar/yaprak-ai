import type { LucideIcon } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { hapticTick } from '@/lib/haptics'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'

/** Radix does not allow an empty value, so «everything» travels under this one. */
const ALL = '__all'

interface Props {
  icon: LucideIcon
  /** What it filters by, as read aloud and shown while nothing is chosen. */
  label: string
  /** «همه» row at the top of the menu. */
  allLabel: string
  value: string
  onChange: (value: string) => void
  options: { id: string; name: string; count?: number }[]
}

/**
 * One compact menu for a filter that can grow long (the kinds of sofa, the collections of cloth): an icon and a short
 * word on the bar, the whole list in a menu. Its border turns graphite when something is chosen, so a narrowed list is never a surprise.
 */
export function FilterSelect({ icon: Icon, label, allLabel, value, onChange, options }: Props) {
  const current = options.find((o) => o.id === value)
  return (
    <Select value={value || ALL} onValueChange={(v) => { hapticTick(); onChange(v === ALL ? '' : v) }}>
      <SelectTrigger
        aria-label={label}
        className={cn(
          'h-12 data-[size=default]:h-12 max-w-[10rem] shrink-0 cursor-pointer gap-2 rounded-sm bg-card ps-3.5 pe-3 text-label font-semibold text-text-primary',
          current && 'border-brand-green'
        )}
      >
        <Icon className="size-[18px] text-text-secondary" aria-hidden />
        <SelectValue>{current ? current.name : label}</SelectValue>
      </SelectTrigger>
      <SelectContent position="popper" align="end" className="max-h-72 min-w-44 rounded-lg p-1">
        <SelectItem value={ALL} className="min-h-11 rounded-sm text-label font-semibold">{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id} className="min-h-11 rounded-sm text-label font-semibold">
            {o.name}
            {o.count !== undefined && <span className="ms-auto text-micro font-normal text-text-muted">{toFa(o.count)}</span>}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
