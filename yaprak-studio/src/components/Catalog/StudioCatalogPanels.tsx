import { useEffect, useMemo, useRef } from 'react'
import { ArrowLeft } from 'lucide-react'
import { FabricTile, SofaTile } from '@/components/Catalog/tiles'
import type { ProfileArg } from '@/components/Catalog/FabricsTab'
import type { BrowseTab } from '@/components/Catalog/useCatalogBrowse'
import { ProductImage } from '@/components/Common/ProductImage'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { fabricSwatchStyle, formatSize, productCover } from '@/lib/catalog'
import { groupByCollection } from '@/lib/catalogFilter'
import { pickFabrics, pickProducts } from '@/lib/recommend'
import { toFa } from '@/utils/format'
import type { Fabric, FabricCollection, Product } from '@/types/models'

/** What is chosen now, large and calm, so the person always knows where they are. */
function Summary({ image, title, meta }: { image: React.ReactNode; title: string; meta: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border-soft bg-surface-soft p-3" aria-live="polite">
      {image}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-caption text-text-muted">انتخاب فعلی</span>
        <span className="truncate text-body-lg font-bold">{title}</span>
        <span className="truncate text-caption text-text-secondary">{meta}</span>
      </span>
    </div>
  )
}

interface SofaProps {
  products: Product[] | null
  selectedId: string
  profile: ProfileArg
  onSelect: (id: string) => void
  onBrowse: (tab: BrowseTab) => void
  /** One swipeable row with "see all" at its end, for the choose-and-build screen. */
  row?: boolean
}

/** A swipeable row: the suggestions, the chosen one kept in it, and a last tile that opens the whole catalog. */
function Row({ children, more, onMore }: { children: React.ReactNode; more: string; onMore: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  // the chosen one is brought into view once, when the row first appears
  useEffect(() => {
    // sideways only: the page itself must not move
    const y = window.scrollY
    box.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
    window.scrollTo({ top: y })
  }, [])
  return (
    <div ref={box} className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 scrollbar-none lg:-mx-5 lg:px-5">
      {children}
      <button type="button" onClick={onMore} className="flex w-24 shrink-0 cursor-pointer snap-start flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-default bg-surface-soft p-3 text-center text-caption font-semibold text-text-secondary transition-colors hover:border-brand-green/50 hover:text-brand-green">
        <ArrowLeft className="size-5" aria-hidden />
        {more}
      </button>
    </div>
  )
}

export function StudioSofaPanel({ products, selectedId, profile, onSelect, onBrowse, row }: SofaProps) {
  const selected = products?.find((p) => p.id === selectedId)
  const top = useMemo(() => (products ? pickProducts(profile, products, 4) : []), [products, profile])
  if (!products) return <div className="flex flex-col gap-4"><Skeleton className="h-24 rounded-2xl" /><Skeleton className="h-40 rounded-2xl" /></div>

  if (row) {
    // a stable order (tapping does not reshuffle); a sofa picked from the full catalog joins at the front
    const list = selected && !top.some((r) => r.product.id === selected.id) ? [selected, ...top.map((r) => r.product)] : top.map((r) => r.product)
    return (
      <Row more={`همهٔ مبل‌ها (${toFa(products.length)})`} onMore={() => onBrowse('sofas')}>
        {list.map((p) => (
          <div key={p.id} data-selected={p.id === selectedId} className="w-40 shrink-0 snap-start sm:w-44">
            <SofaTile product={p} selected={p.id === selectedId} onOpen={() => onSelect(p.id)} />
          </div>
        ))}
      </Row>
    )
  }

  return (
    <section className="flex flex-col gap-5" aria-label="انتخاب مبل">
      {selected && (
        <Summary
          image={<span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-stage"><ProductImage src={productCover(selected)} className="size-full object-contain p-1 mix-blend-multiply" /></span>}
          title={selected.name}
          meta={[selected.seats, formatSize(selected, 'wd') && `${formatSize(selected, 'wd')} سانتی‌متر`].filter(Boolean).join(' · ') || selected.collection}
        />
      )}
      <div className="flex flex-col gap-3">
        <h3 className="text-label font-bold">پیشنهاد ما برای شما</h3>
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          {top.map((r) => <SofaTile key={r.product.id} product={r.product} selected={r.product.id === selectedId} recommended onOpen={() => onSelect(r.product.id)} />)}
        </div>
      </div>
      <Button type="button" variant="outline" size="lg" className="w-full" onClick={() => onBrowse('sofas')}>
        مشاهدهٔ همهٔ مبل‌ها ({toFa(products.length)}) <ArrowLeft data-icon="inline-end" aria-hidden />
      </Button>
    </section>
  )
}

interface FabricProps {
  fabrics: Fabric[] | null
  /** The cloths this sofa can be made in. */
  pool: Fabric[]
  collections: FabricCollection[]
  selectedId: string
  profile: ProfileArg
  onSelect: (id: string) => void
  onBrowse: (tab: BrowseTab, collectionId?: string) => void
  row?: boolean
}

export function StudioFabricPanel({ fabrics, pool, collections, selectedId, profile, onSelect, onBrowse, row }: FabricProps) {
  const selected = fabrics?.find((f) => f.id === selectedId)
  const top = useMemo(() => (fabrics ? pickFabrics(profile, pool).slice(0, 6).map((p) => p.fabric) : []), [fabrics, pool, profile])
  const groups = useMemo(() => groupByCollection(pool, collections), [pool, collections])
  if (!fabrics) return <div className="flex flex-col gap-4"><Skeleton className="h-24 rounded-2xl" /><Skeleton className="h-40 rounded-2xl" /></div>

  if (row) {
    const list = selected && !top.some((f) => f.id === selected.id) ? [selected, ...top] : top
    return (
      <Row more={`همهٔ پارچه‌ها (${toFa(pool.length)})`} onMore={() => onBrowse('fabrics')}>
        {list.map((f) => (
          <div key={f.id} data-selected={f.id === selectedId} className="w-24 shrink-0 snap-start">
            <FabricTile fabric={f} selected={f.id === selectedId} onOpen={() => onSelect(f.id)} />
          </div>
        ))}
      </Row>
    )
  }

  return (
    <section className="flex flex-col gap-5" aria-label="انتخاب پارچه">
      {selected && (
        <Summary
          image={<span className="size-16 shrink-0 rounded-xl border border-border-soft" style={fabricSwatchStyle(selected)} aria-hidden />}
          title={selected.name}
          meta={`کد ${selected.code}${collections.find((c) => c.id === selected.collectionId) ? ` · کلکسیون ${collections.find((c) => c.id === selected.collectionId)?.name}` : ''}`}
        />
      )}

      <div className="flex flex-col gap-3">
        <h3 className="text-label font-bold">پیشنهاد ما</h3>
        <div className="grid grid-cols-3 gap-x-3 gap-y-4">
          {top.map((f) => <FabricTile key={f.id} fabric={f} selected={f.id === selectedId} onOpen={() => onSelect(f.id)} />)}
        </div>
      </div>

      {groups.length > 1 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-label font-bold">کلکسیون‌ها</h3>
          <div className="flex flex-wrap gap-2">
            {groups.map((g) => (
              <button key={g.collection.id} type="button" onClick={() => onBrowse('fabrics', g.collection.id)} className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border-soft bg-surface px-3.5 text-label font-semibold text-text-secondary transition-colors hover:border-brand-green/50 hover:text-text-primary">
                {g.collection.name}
                <span className="text-[12px] font-normal text-text-muted">{toFa(g.fabrics.length)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <Button type="button" variant="outline" size="lg" className="w-full" onClick={() => onBrowse('fabrics')}>
        مشاهدهٔ همهٔ پارچه‌ها ({toFa(pool.length)}) <ArrowLeft data-icon="inline-end" aria-hidden />
      </Button>
    </section>
  )
}
