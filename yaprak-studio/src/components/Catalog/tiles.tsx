import { toFa } from '@/utils/format'
import { ArrowLeft, Blocks, Check, Ruler, ZoomIn, Star } from 'lucide-react'
import type { MouseEvent } from 'react'
import { ProductImage } from '@/components/Common/ProductImage'
import { fabricThumb, formatSize, productCover } from '@/lib/catalog'
import { isModular } from '@/lib/modular'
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

/** The cards of the design system: 20 px corners, a hairline border, a soft raised shadow. A chosen card gets a graphite edge. */
const card = 'relative block w-full overflow-hidden rounded-xl border shadow-raised transition-[transform,border-color] duration-150 ease-out group-active:scale-[0.98] group-focus-visible:ring-2 group-focus-visible:ring-brand-green motion-reduce:transition-none motion-reduce:group-active:scale-100'
const cardEdge = (selected: boolean) => (selected ? 'border-transparent' : 'border-border-soft group-hover:border-border-default')
/** The chosen card's edge: a 2 px line drawn inside the card, so no scroll area or neighbour can clip it. */
const Edge = () => <span aria-hidden className="pointer-events-none absolute inset-0 z-[5] rounded-[inherit] ring-2 ring-inset ring-brand-green" />
/** The text on a card sits on a frosted strip inside it: the card's 20 minus the 6 px it is inset by. */
const strip = 'absolute inset-x-1.5 bottom-1.5 flex min-w-0 items-center rounded-md ring-1 ring-black/5 backdrop-blur-md'

/** The round button that opens the large view of a card, kept apart from the card's own tap (which chooses it). */
function LookButton({ label, onLook }: { label: string; onLook: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => { e.stopPropagation(); onLook() }}
      className="press absolute end-2 top-2 z-10 flex size-9 cursor-pointer items-center justify-center rounded-full bg-surface/80 text-text-primary shadow-xs ring-1 ring-black/5 backdrop-blur-md transition-colors hover:bg-surface"
    >
      <ZoomIn className="size-[18px]" aria-hidden />
    </button>
  )
}

interface FabricTileProps {
  fabric: Fabric
  selected: boolean
  onOpen: (e: MouseEvent<HTMLButtonElement>) => void
  /** Opens the large view of this cloth (a magnifier on the card). */
  onLook?: () => void
  /** Small caption shown as the tooltip, e.g. why it was suggested. */
  note?: string
}

/** One cloth: its own picture, with its name on a frosted strip over its lower edge (the code is in its label and in the search). */
export function FabricTile({ fabric, selected, onOpen, onLook, note }: FabricTileProps) {
  const src = fabricThumb(fabric)
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${fabric.name}، کد ${toFa(fabric.code)}${selected ? '، انتخاب‌شده' : ''}`}
        title={note ?? `کد ${toFa(fabric.code)}`}
        className="block w-full min-w-0 cursor-pointer text-start outline-none"
      >
        <span className={cn(card, 'aspect-square bg-surface-soft', cardEdge(selected))} style={{ backgroundColor: fabric.hex }}>
          {src && <img src={src} alt="" width={160} height={160} loading="lazy" decoding="async" draggable={false} className="size-full object-cover" />}
          {selected && <Edge />}
          <span className={cn(strip, 'h-7 gap-1.5 bg-black/35 px-2 text-white')}>
            {selected && <Check className="size-3.5 shrink-0" aria-hidden />}
            <span className="truncate text-micro font-bold">{fabric.name}</span>
          </span>
        </span>
      </button>
      {onLook && <LookButton label={`جزئیات ${fabric.name}`} onLook={onLook} />}
    </div>
  )
}

interface SofaTileProps {
  product: Product
  selected: boolean
  recommended?: boolean
  onOpen: (e: MouseEvent<HTMLButtonElement>) => void
  /** Opens the large view of this sofa (a magnifier on the card). */
  onLook?: () => void
  /** The large card of the choose-and-build row: name and size on a pill over the picture. */
  feature?: boolean
}

/** One sofa: a large, calm picture; its name and size sit on a frosted strip inside the card. */
export function SofaTile({ product, selected, recommended, onOpen, onLook, feature }: SofaTileProps) {
  const size = formatSize(product, 'wd')
  if (feature) {
    return (
      <button type="button" onClick={onOpen} aria-label={`${product.name}${selected ? '، انتخاب‌شده' : ''}`} aria-pressed={selected} className="group block w-full cursor-pointer text-start outline-none">
        <span className={cn(card, 'aspect-[4/3] bg-stage', cardEdge(selected))}>
          {selected && <Edge />}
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
    <div className="group relative">
      <button type="button" onClick={onOpen} aria-label={`${product.name}${selected ? '، انتخاب‌شده' : ''}`} className="block w-full min-w-0 cursor-pointer text-start outline-none">
        <span className={cn(card, 'aspect-square bg-stage', cardEdge(selected))}>
          {selected && <Edge />}
          <span className="absolute inset-x-3 bottom-12 top-3 flex items-center justify-center"><ProductImage src={productCover(product)} className="size-full object-contain mix-blend-multiply" /></span>
          {(recommended || isModular(product)) && (
            <span className="absolute start-2 top-2 inline-flex h-7 items-center gap-1 rounded-full bg-surface/90 px-2.5 text-micro font-bold text-brand-ink shadow-xs ring-1 ring-black/5">
              {isModular(product) ? <Blocks className="size-3" aria-hidden /> : <Star className="size-3" aria-hidden />}
              {isModular(product) ? 'ماژولار' : 'پیشنهاد ما'}
            </span>
          )}
          <span className={cn(strip, 'h-10 justify-between gap-2 bg-surface/75 px-3')}>
            <span className="flex min-w-0 items-center gap-1.5">
              {selected && <Check className="size-4 shrink-0" aria-hidden />}
              <span className="truncate text-label font-bold text-text-primary">{product.name}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1 text-micro font-normal text-text-secondary">
              {size && <Ruler className="size-3" aria-hidden />}
              {size || product.seats || ''}
            </span>
          </span>
        </span>
      </button>
      {onLook && <LookButton label={`جزئیات ${product.name}`} onLook={onLook} />}
    </div>
  )
}
