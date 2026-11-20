import { useCallback, useEffect, useRef, useState } from 'react'
import type { MutableRefObject, PointerEvent, ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, Palette, Ruler, Users, ZoomIn } from 'lucide-react'
import { toFa } from '@/utils/format'
import { ProductImage } from '@/components/Common/ProductImage'
import { Button } from '@/components/ui/button'
import { colorFamily, COLOR_FAMILIES } from '@/lib/catalogFilter'
import { fabricThumb, formatSize, productCover } from '@/lib/catalog'
import { prefersReducedMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'
import type { Fabric, FabricCollection, Product } from '@/types/models'
import type { Origin } from '@/components/Catalog/tiles'

/**
 * The large view of one item. It grows out of the tile that was pressed and shrinks back into it; because it is a plain
 * CSS transition it can be reversed at any moment from wherever it is. With reduced motion it only fades.
 */
function Frame({ origin, title, onClose, closeRef, children, footer }: { origin: Origin; title: string; onClose: () => void; closeRef: MutableRefObject<(() => void) | null>; children: ReactNode; footer: ReactNode }) {
  const [shown, setShown] = useState(false)
  const reduced = prefersReducedMotion()
  const closing = useRef<number | undefined>(undefined)

  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(id)
  }, [])

  const close = useCallback(() => {
    setShown(false)
    window.clearTimeout(closing.current)
    closing.current = window.setTimeout(onClose, reduced ? 120 : 280)
  }, [onClose, reduced])

  useEffect(() => {
    closeRef.current = close
  }, [close, closeRef])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [close])

  useEffect(() => () => window.clearTimeout(closing.current), [])

  return (
    <div
      role="region"
      aria-label={title}
      data-vaul-no-drag
      className="absolute inset-0 z-30 flex flex-col bg-surface"
      style={{
        transformOrigin: `${origin.x}px ${origin.y}px`,
        transform: reduced || shown ? 'none' : 'scale(0.82)',
        opacity: shown ? 1 : 0,
        transition: reduced ? 'opacity 120ms ease-out' : 'transform 380ms cubic-bezier(0.32, 0.72, 0, 1), opacity 220ms ease-out',
      }}
    >
      <header className="glass flex h-14 shrink-0 items-center gap-2 border-x-0 border-t-0 px-3">
        <Button type="button" variant="ghost" size="icon" aria-label="بازگشت به فهرست" onClick={close} className="rounded-full">
          <ChevronRight aria-hidden />
        </Button>
        <h3 className="min-w-0 flex-1 truncate text-body-lg font-bold">{title}</h3>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      <div className="glass shrink-0 border-x-0 border-b-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>
    </div>
  )
}

/** A picture that can be enlarged with a tap and moved around once enlarged. */
function ZoomImage({ src, alt }: { src: string; alt: string }) {
  const [zoom, setZoom] = useState({ on: false, x: 0, y: 0 })
  const drag = useRef<{ px: number; py: number; moved: boolean } | null>(null)
  // while a finger holds the picture it follows 1:1 (no easing); the easing comes back on release
  const [dragging, setDragging] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const SCALE = 2.4

  const clamp = (v: number, size: number) => Math.max(-(size * (SCALE - 1)) / 2, Math.min((size * (SCALE - 1)) / 2, v))
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!zoom.on) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { px: e.clientX - zoom.x, py: e.clientY - zoom.y, moved: false }
    setDragging(true)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    const r = box.current?.getBoundingClientRect()
    if (!d || !r) return
    d.moved = true
    setZoom({ on: true, x: clamp(e.clientX - d.px, r.width), y: clamp(e.clientY - d.py, r.height) })
  }
  const onUp = () => {
    setDragging(false)
    window.setTimeout(() => { drag.current = null }, 0)
  }
  const toggle = (e: React.MouseEvent<HTMLDivElement>) => {
    if (drag.current?.moved) return
    if (zoom.on) return setZoom({ on: false, x: 0, y: 0 })
    const r = e.currentTarget.getBoundingClientRect()
    // grow around the point that was tapped
    setZoom({ on: true, x: clamp(((r.width / 2 - (e.clientX - r.left)) * (SCALE - 1)), r.width), y: clamp(((r.height / 2 - (e.clientY - r.top)) * (SCALE - 1)), r.height) })
  }

  return (
    <div
      ref={box}
      onClick={toggle}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      className={cn('relative mx-auto aspect-square w-full max-w-[560px] touch-none select-none overflow-hidden bg-surface-soft', zoom.on ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in')}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="size-full object-cover will-change-transform"
        style={{ transform: zoom.on ? `translate(${zoom.x}px, ${zoom.y}px) scale(${SCALE})` : 'none', transition: dragging ? 'none' : 'transform 320ms cubic-bezier(0.32, 0.72, 0, 1)' }}
      />
      {!zoom.on && <span className="pointer-events-none absolute bottom-3 end-3 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5 text-caption font-semibold text-white backdrop-blur-sm"><ZoomIn className="size-3.5" aria-hidden /> برای دیدن بافت لمس کنید</span>}
    </div>
  )
}

interface FabricLookProps {
  fabric: Fabric
  collection?: FabricCollection
  similar: Fabric[]
  selected: boolean
  forName?: string
  origin: Origin
  onClose: () => void
  onChoose: () => void
  onOpenSimilar: (f: Fabric) => void
}

export function FabricQuickLook({ fabric, collection, similar, selected, forName, origin, onClose, onChoose, onOpenSimilar }: FabricLookProps) {
  const [view, setView] = useState<'texture' | 'room'>('texture')
  const render = fabric.gallery?.[0]
  const tex = fabric.textures?.[0] ?? fabric.texture
  const family = COLOR_FAMILIES.find((c) => c.id === colorFamily(fabric.hex))
  const closeRef = useRef<(() => void) | null>(null)
  const choose = () => {
    onChoose()
    closeRef.current?.()
  }

  useEffect(() => setView('texture'), [fabric.id])

  return (
    <Frame
      origin={origin}
      title={fabric.name}
      onClose={onClose}
      closeRef={closeRef}
      footer={
        <Button size="lg" className="w-full" variant={selected ? 'secondary' : 'default'} onClick={choose}>
          <Check data-icon="inline-start" aria-hidden /> {selected ? 'این پارچه انتخاب شده است' : forName ? `انتخاب برای ${forName}` : 'انتخاب این پارچه'}
        </Button>
      }
    >
      <div className="md:grid md:h-full md:grid-cols-2 md:overflow-hidden">
        <div className="md:order-2 md:overflow-y-auto md:bg-stage">
      {render && (
        <div className="flex justify-center px-4 pt-3">
          <div role="radiogroup" aria-label="نوع تصویر" className="inline-flex rounded-full bg-surface-soft p-1">
            {([['texture', 'بافت از نزدیک'], ['room', 'روی مبل']] as const).map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => setView(v)} className={cn('min-h-9 cursor-pointer rounded-full px-4 text-label font-semibold transition-colors', view === v ? 'bg-surface text-text-primary shadow-xs' : 'text-text-secondary')}>{l}</button>
            ))}
          </div>
        </div>
      )}
      <div className="px-0 pt-3 sm:px-4">
        {view === 'texture' || !render ? tex && <ZoomImage src={tex} alt={`بافت ${fabric.name}`} /> : <img src={render} alt={`${fabric.name} روی مبل`} className="mx-auto aspect-square w-full max-w-[560px] bg-surface-soft object-contain" />}
      </div>
        </div>
        <div className="md:order-1 md:overflow-y-auto">
      <div className="flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-1.5">
          <h4 className="text-h3 font-bold">{fabric.name}</h4>
          <div className="flex flex-wrap items-center gap-2 text-caption text-text-secondary">
            <span>کد <span className="font-semibold">{toFa(fabric.code)}</span></span>
            {collection && <span className="rounded-full bg-surface-soft px-2.5 py-1">کلکسیون {collection.name}</span>}
            {family && <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-soft px-2.5 py-1"><span className="size-3 rounded-full border border-black/10" style={{ backgroundColor: family.swatch }} aria-hidden />{family.label}</span>}
          </div>
        </div>
        {similar.length > 0 && (
          <section className="flex flex-col gap-2" aria-label="پارچه‌های مشابه">
            <h5 className="text-label font-bold">پارچه‌های مشابه</h5>
            <div className="-mx-4 -my-2 flex gap-3 overflow-x-auto px-4 py-2 scrollbar-none">
              {similar.map((f) => (
                <button key={f.id} type="button" onClick={() => onOpenSimilar(f)} aria-label={f.name} className="group flex w-[72px] shrink-0 cursor-pointer flex-col gap-1 text-start">
                  <span className="block size-[72px] overflow-hidden rounded-xl border border-border-soft bg-surface-soft transition-transform duration-150 group-active:scale-95" style={{ backgroundColor: f.hex }}>
                    {fabricThumb(f) && <img src={fabricThumb(f)} alt="" loading="lazy" className="size-full object-cover" />}
                  </span>
                  <span className="truncate text-caption font-semibold">{f.name}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
        </div>
      </div>
    </Frame>
  )
}

/** The piece's photos on their stage; with more than one, a counter and arrows step through them (and a swipe). */
function Gallery({ product, className }: { product: Product; className?: string }) {
  const photos = [...new Set([productCover(product), ...(product.images ?? [])].filter(Boolean) as string[])]
  const [i, setI] = useState(0)
  const start = useRef<number | null>(null)
  const n = photos.length
  const go = (d: number) => setI((k) => (k + d + n) % n)
  const nav = 'absolute top-1/2 flex size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-surface/90 text-text-primary shadow-floating backdrop-blur transition-transform active:scale-95'
  return (
    <div
      className={cn('bg-stage relative', className)}
      onPointerDown={(e) => { start.current = e.clientX }}
      onPointerUp={(e) => {
        if (start.current === null || n < 2) return
        const dx = e.clientX - start.current
        start.current = null
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
      }}
    >
      <ProductImage src={photos[i]} alt={`مبل ${product.name}`} className="mx-auto aspect-[4/3] w-full max-w-[720px] object-contain p-6 pb-10 mix-blend-multiply" />
      {n > 1 && (
        <>
          <button type="button" onClick={() => go(-1)} aria-label="عکس قبلی" className={`${nav} start-3`}><ChevronRight className="size-5" aria-hidden /></button>
          <button type="button" onClick={() => go(1)} aria-label="عکس بعدی" className={`${nav} end-3`}><ChevronLeft className="size-5" aria-hidden /></button>
          <span className="absolute inset-x-0 bottom-9 mx-auto w-fit rounded-full bg-surface/90 px-3 py-1 text-caption font-bold tabular-nums shadow-floating" aria-live="polite">{toFa(i + 1)} / {toFa(n)}</span>
        </>
      )}
    </div>
  )
}

interface SofaLookProps {
  product: Product
  reasons: string[]
  selected: boolean
  origin: Origin
  onClose: () => void
  onChoose: () => void
  /** Choose and go on to the cloths; left out where the screen has no such next step. */
  onChooseAndFabrics?: () => void
}

export function SofaQuickLook({ product, reasons, selected, origin, onClose, onChoose, onChooseAndFabrics }: SofaLookProps) {
  const size = formatSize(product)
  const closeRef = useRef<(() => void) | null>(null)
  const done = (fn: () => void) => () => {
    fn()
    closeRef.current?.()
  }
  return (
    <Frame
      origin={origin}
      title={product.name}
      onClose={onClose}
      closeRef={closeRef}
      footer={
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button size="lg" className="w-full shrink-0 sm:w-auto sm:flex-1" variant={selected ? 'secondary' : 'default'} onClick={done(onChoose)}>
            <Check data-icon="inline-start" aria-hidden /> {selected ? 'این مبل انتخاب شده است' : 'انتخاب این مبل'}
          </Button>
          {onChooseAndFabrics && <Button size="lg" variant="outline" className="w-full shrink-0 sm:w-auto sm:flex-1" onClick={done(onChooseAndFabrics)}>انتخاب و دیدن پارچه‌ها</Button>}
        </div>
      }
    >
      <div className="md:grid md:h-full md:grid-cols-2 md:overflow-hidden">
      <Gallery product={product} className="md:order-2 md:flex md:h-full md:items-center" />
      {/* the details on a sheet that rises over the picture; beside it on a wide screen */}
      <div className="relative -mt-6 flex flex-col gap-5 rounded-t-2xl bg-surface p-5 shadow-[0_-12px_32px_-20px_rgba(28,37,27,0.35)] md:order-1 md:mt-0 md:overflow-y-auto md:rounded-none md:p-8 md:shadow-none">
        <div className="flex flex-col gap-1.5">
          <span className="text-caption font-semibold text-brass-ink">{product.collection}</span>
          <h4 className="text-h2 font-bold">{product.name}</h4>
          {product.description && <p className="text-body leading-relaxed text-text-secondary">{product.description}</p>}
        </div>
        <ul className="grid grid-cols-3 gap-2">
          {[
            { icon: Users, label: 'ظرفیت', value: product.seats || '—' },
            { icon: Ruler, label: 'ابعاد', value: size ? `${size} سانت` : 'به سفارش' },
            { icon: Palette, label: 'پارچه', value: product.compatibleFabrics.length ? `${toFa(product.compatibleFabrics.length)} انتخاب` : 'همهٔ پارچه‌ها' },
          ].map((f) => (
            <li key={f.label} className="flex flex-col items-center gap-1.5 rounded-2xl border border-border-soft bg-surface px-2 py-3 text-center shadow-raised">
              <span className="flex size-9 items-center justify-center rounded-full bg-leaf-soft text-brand-green"><f.icon className="size-[18px]" strokeWidth={1.75} aria-hidden /></span>
              <span className="text-caption text-text-muted">{f.label}</span>
              <span className="text-label font-bold leading-snug">{f.value}</span>
            </li>
          ))}
        </ul>
        {reasons.length > 0 && (
          <div className="flex flex-col gap-2 rounded-xl bg-surface-soft p-3">
            <p className="text-caption font-bold text-brand-green">چرا مناسب شماست؟</p>
            <ul className="flex flex-col gap-1.5">
              {reasons.map((r) => (
                <li key={r} className="flex items-start gap-2 text-label leading-relaxed text-text-secondary"><Check className="mt-0.5 size-3.5 shrink-0 text-brand-green" aria-hidden /> {r}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      </div>
    </Frame>
  )
}
