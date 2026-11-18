import { toFa } from '@/utils/format'
import { ArrowLeft, Check } from 'lucide-react'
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
      aria-label={`${fabric.name}، کد ${toFa(fabric.code)}${selected ? '، انتخاب‌شده' : ''}`}
      className="group flex w-full min-w-0 cursor-pointer flex-col gap-1.5 text-start outline-none"
    >
      <span
        className={cn(
          'relative block aspect-square w-full overflow-hidden rounded-2xl border-2 bg-surface-soft shadow-xs transition-[transform,box-shadow,border-color] duration-150 ease-out group-active:scale-[0.96] group-focus-visible:ring-2 group-focus-visible:ring-brand-green motion-reduce:transition-none motion-reduce:group-active:scale-100',
          selected ? 'border-brand-green shadow-[0_0_0_3px_rgba(59,72,52,0.16)]' : 'border-transparent group-hover:border-border-default'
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
        <span className={cn('truncate text-caption', selected ? 'font-bold text-text-primary' : 'font-semibold text-text-primary')}>{fabric.name}</span>
        <span className="truncate text-caption text-text-muted">{note ?? toFa(fabric.code)}</span>
      </span>
    </button>
  )
}

interface SofaTileProps {
  product: Product
  selected: boolean
  recommended?: boolean
  onOpen: (e: MouseEvent<HTMLButtonElement>) => void
  /** The large card of the choose-and-build row: name and size on a pill over the picture. */
  feature?: boolean
}

/** One sofa: a large, calm picture with its name and size. */
export function SofaTile({ product, selected, recommended, onOpen, feature }: SofaTileProps) {
  const size = formatSize(product, 'wd')
  if (feature) {
    return (
      <button type="button" onClick={onOpen} aria-label={`${product.name}${selected ? '، انتخاب‌شده' : ''}`} aria-pressed={selected} className="group block w-full cursor-pointer text-start outline-none">
        <span className={cn('relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border-2 bg-stage shadow-raised transition-[transform,border-color] duration-150 ease-out group-active:scale-[0.98] group-focus-visible:ring-2 group-focus-visible:ring-brand-green motion-reduce:transition-none', selected ? 'border-brand-green' : 'border-transparent')}>
          <ProductImage src={productCover(product)} className="size-full object-contain p-4 pb-14 mix-blend-multiply transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none" />
          <span className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-full bg-surface/95 py-1.5 pe-1.5 ps-4 shadow-floating backdrop-blur">
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-label font-bold">{product.name}</span>
              <span className="truncate text-caption text-text-muted">{[product.seats, size && `${size} سانتی‌متر`].filter(Boolean).join(' · ') || product.collection}</span>
            </span>
            <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full transition-colors', selected ? 'bg-brand-green text-white' : 'bg-leaf-soft text-brand-green')}>{selected ? <Check className="size-4" aria-hidden /> : <ArrowLeft className="size-4" aria-hidden />}</span>
          </span>
        </span>
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${product.name}${selected ? '، انتخاب‌شده' : ''}`}
      className="group flex w-full min-w-0 cursor-pointer flex-col gap-2 text-start outline-none"
    >
      <span
        className={cn(
          'relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border-2 bg-stage transition-[transform,box-shadow,border-color] duration-150 ease-out group-active:scale-[0.97] group-focus-visible:ring-2 group-focus-visible:ring-brand-green motion-reduce:transition-none motion-reduce:group-active:scale-100',
          selected ? 'border-brand-green shadow-[0_0_0_3px_rgba(59,72,52,0.16)]' : 'border-transparent group-hover:border-border-default'
        )}
      >
        <ProductImage src={productCover(product)} className="size-full object-contain p-2 mix-blend-multiply" />
        {recommended && <span className="absolute start-2 top-2 rounded-full bg-surface/90 px-2.5 py-1 text-micro font-bold text-brand-ink shadow-xs">پیشنهاد ما</span>}
        {selected && (
          <span className="absolute end-2 top-2 flex size-7 items-center justify-center rounded-full bg-brand-green text-white shadow-sm">
            <Check className="size-4" aria-hidden />
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-col px-0.5 leading-tight">
        <span className="truncate text-body font-bold">{product.name}</span>
        <span className="line-clamp-2 text-caption text-text-muted">{[product.seats, size && `${size} سانتی‌متر`].filter(Boolean).join(' · ') || product.collection}</span>
      </span>
    </button>
  )
}
