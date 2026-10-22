import { Check } from 'lucide-react'
import type { MouseEvent } from 'react'
import { ProductImage } from '@/components/Common/ProductImage'
import { fabricThumb, formatSize, productCover } from '@/lib/catalog'
import { cn } from '@/lib/utils'
import type { Fabric, Product } from '@/types/models'

/** Where on the screen a tile was pressed, so the large view can grow out of it and shrink back into it. */
export interface Origin {
  x: number
  y: number
}

export const originOf = (e: MouseEvent<HTMLElement>, root: HTMLElement | null): Origin => {
  const r = e.currentTarget.getBoundingClientRect()
  const b = root?.getBoundingClientRect() ?? { left: 0, top: 0 }
  return { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top }
}

interface FabricTileProps {
  fabric: Fabric
  selected: boolean
  onOpen: (e: MouseEvent<HTMLButtonElement>) => void
  /** Small caption under the name, e.g. why it was suggested. */
  note?: string
}

/** One cloth: its own picture, name and code. Feedback starts the moment the finger lands. */
export function FabricTile({ fabric, selected, onOpen, note }: FabricTileProps) {
  const src = fabricThumb(fabric)
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${fabric.name}، کد ${fabric.code}${selected ? '، انتخاب‌شده' : ''}`}
      className="group flex min-w-0 cursor-pointer flex-col gap-1.5 text-start outline-none"
    >
      <span
        className={cn(
          'relative block aspect-square w-full overflow-hidden rounded-2xl border-2 bg-surface-soft shadow-xs transition-[transform,box-shadow,border-color] duration-150 ease-out group-active:scale-[0.96] group-focus-visible:ring-2 group-focus-visible:ring-brand-green motion-reduce:transition-none motion-reduce:group-active:scale-100',
          selected ? 'border-brand-green shadow-[0_0_0_3px_rgba(31,61,46,0.14)]' : 'border-transparent group-hover:border-border-default'
        )}
        style={{ backgroundColor: fabric.hex }}
      >
        {src && <img src={src} alt="" width={160} height={160} loading="lazy" decoding="async" draggable={false} className="size-full object-cover" />}
        {selected && (
          <span className="absolute end-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-brand-green text-white shadow-sm">
            <Check className="size-3.5" aria-hidden />
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-col px-0.5 leading-tight">
        <span className={cn('truncate text-[12.5px]', selected ? 'font-bold text-text-primary' : 'font-semibold text-text-primary')}>{fabric.name}</span>
        <span className="truncate text-[10.5px] text-text-muted">{note ?? <bdi dir="ltr">{fabric.code}</bdi>}</span>
      </span>
    </button>
  )
}

interface SofaTileProps {
  product: Product
  selected: boolean
  recommended?: boolean
  onOpen: (e: MouseEvent<HTMLButtonElement>) => void
}

/** One sofa: a large, calm picture with its name and size. */
export function SofaTile({ product, selected, recommended, onOpen }: SofaTileProps) {
  const size = formatSize(product, 'wd')
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${product.name}${selected ? '، انتخاب‌شده' : ''}`}
      className="group flex min-w-0 cursor-pointer flex-col gap-2 text-start outline-none"
    >
      <span
        className={cn(
          'relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border-2 bg-[linear-gradient(135deg,#f4f0e6,#e6dfce)] transition-[transform,box-shadow,border-color] duration-150 ease-out group-active:scale-[0.97] group-focus-visible:ring-2 group-focus-visible:ring-brand-green motion-reduce:transition-none motion-reduce:group-active:scale-100',
          selected ? 'border-brand-green shadow-[0_0_0_3px_rgba(31,61,46,0.14)]' : 'border-transparent group-hover:border-border-default'
        )}
      >
        <ProductImage src={productCover(product)} className="size-full object-contain p-2 mix-blend-multiply" />
        {recommended && <span className="absolute start-2 top-2 rounded-full bg-surface/90 px-2.5 py-1 text-[11px] font-bold text-brand-green shadow-xs">پیشنهاد ما</span>}
        {selected && (
          <span className="absolute end-2 top-2 flex size-7 items-center justify-center rounded-full bg-brand-green text-white shadow-sm">
            <Check className="size-4" aria-hidden />
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-col px-0.5 leading-tight">
        <span className="truncate text-body font-bold">{product.name}</span>
        <span className="truncate text-caption text-text-muted">{[product.seats, size && `${size} سانتی‌متر`].filter(Boolean).join(' · ') || product.collection}</span>
      </span>
    </button>
  )
}
