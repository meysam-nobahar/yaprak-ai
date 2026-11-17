import { FlipHorizontal2 } from 'lucide-react'
import { ArrangementPlan } from '@/components/Catalog/ArrangementPlan'
import { arrangementSize, FORM_LABEL } from '@/lib/modular'
import { hapticTick } from '@/lib/haptics'
import { cn } from '@/lib/utils'
import type { Product } from '@/types/models'
import { toFa } from '@/utils/format'

interface Props {
  product: Product
  selectedId: string
  mirror: boolean
  /** The room's longer side in cm, when the customer gave it: a larger arrangement gets a gentle note. */
  roomCm?: number
  onSelect: (id: string) => void
  onMirror: (mirror: boolean) => void
}

/**
 * The arrangements of a modular sofa, each drawn from above with its true overall size, and a switch that shows it the
 * other way round. The chosen one is built in the room as one sofa.
 */
export function ArrangementPicker({ product, selectedId, mirror, roomCm, onSelect, onMirror }: Props) {
  const modular = product.modular
  if (!modular?.arrangements.length) return null
  const chosen = modular.arrangements.find((a) => a.id === selectedId) ?? modular.arrangements[0]
  const size = arrangementSize(modular, chosen)
  const tooBig = roomCm && size.width > roomCm - 60

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="line-clamp-2 min-w-0 text-caption text-text-muted" aria-live="polite">
          {tooBig ? <span className="text-warning">این چیدمان {toFa(size.width)} سانت است؛ برای اتاق شما بزرگ است.</span> : `چیدمان‌های ${product.name}`}
        </span>
        <button
          type="button"
          aria-pressed={mirror}
          onClick={() => { hapticTick(); onMirror(!mirror) }}
          className={cn('press inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-label font-semibold', mirror ? 'bg-brand-green text-white' : 'bg-black/[0.05] text-text-secondary hover:text-text-primary')}
        >
          <FlipHorizontal2 className="size-4" aria-hidden /> قرینه
        </button>
      </div>
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 scrollbar-none lg:-mx-5 lg:px-5" role="radiogroup" aria-label={`چیدمان ${product.name}`}>
        {modular.arrangements.map((a) => {
          const on = a.id === chosen.id
          const s = arrangementSize(modular, a)
          return (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => { hapticTick(); onSelect(a.id) }}
              className={cn('press flex w-36 shrink-0 cursor-pointer snap-center flex-col gap-1.5 rounded-2xl bg-surface p-2 text-start shadow-raised ring-2 lg:w-40', on ? 'ring-brand-green' : 'ring-transparent')}
            >
              <span className="flex h-20 items-center justify-center rounded-xl bg-canvas p-2">
                <ArrangementPlan modular={modular} arrangement={a} mirror={mirror} className="h-full w-full" />
              </span>
              <span className="truncate px-1 text-label font-bold">{a.name}</span>
              <span className="truncate px-1 text-caption text-text-muted">{FORM_LABEL[a.form]} · {toFa(s.width)}×{toFa(s.depth)}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
