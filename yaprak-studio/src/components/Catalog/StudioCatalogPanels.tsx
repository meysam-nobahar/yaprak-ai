import { useEffect, useMemo, useRef, useState } from 'react'
import { Layers, ListFilter, PackageSearch, Palette } from 'lucide-react'
import { FabricTile, SofaTile } from '@/components/Catalog/tiles'
import type { Origin } from '@/components/Catalog/tiles'
import { FilterSelect } from '@/components/Catalog/FilterSelect'
import { SearchField } from '@/components/Catalog/SearchField'
import { rankProducts } from '@/components/Catalog/SofasTab'
import type { ProfileArg } from '@/components/Catalog/FabricsTab'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { COLOR_FAMILIES, EMPTY_FABRIC_FILTER, familyCounts, filterFabrics, filterProducts, groupByCollection, isFabricFilterActive } from '@/lib/catalogFilter'
import type { FabricFilter } from '@/lib/catalogFilter'
import { pickableCategories, productsInCategory } from '@/lib/categories'
import { pickFabrics } from '@/lib/recommend'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'
import type { Fabric, FabricCollection, Product, ShopCategory } from '@/types/models'

/** The chosen one is brought into view when the list opens on it. */
function useScrollToSelected(selectedKey: string) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    const tile = el?.querySelector<HTMLElement>('[data-selected="true"]')
    if (el && tile) el.scrollTop += tile.getBoundingClientRect().top - el.getBoundingClientRect().top - 8
  }, [selectedKey])
  return box
}

function Nothing({ what, onClear }: { what: string; onClear: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl bg-surface-soft px-6 py-10 text-center">
      <PackageSearch className="size-7 text-text-muted" aria-hidden />
      <p className="text-label font-bold">{what} با این مشخصات پیدا نشد</p>
      <Button variant="outline" onClick={onClear}>پاک کردن جستجو</Button>
    </div>
  )
}

interface SofaProps {
  products: Product[] | null
  /** The shop's kinds of sofa, offered as chips under the search. */
  categories?: ShopCategory[]
  selectedId: string
  profile: ProfileArg
  onSelect: (id: string) => void
  /** The magnifier on a card: opens that sofa's large view. */
  onLook: (id: string, origin: Origin) => void
}

/**
 * Every sofa, in the panel itself: search, the kinds, and the whole list as a grid, best match first. A tap on one is the
 * choice. There is no second sheet to open.
 */
export function StudioSofaPanel({ products, categories = [], selectedId, profile, onSelect, onLook }: SofaProps) {
  const [query, setQuery] = useState('')
  const [kindId, setKindId] = useState('')
  const kinds = pickableCategories(categories)
  const ranked = useMemo(() => (products ? rankProducts(profile, products) : []), [products, profile])
  const active = Boolean(query.trim() || kindId)
  const results = useMemo(() => {
    if (!products) return []
    const kindIds = kindId ? new Set(productsInCategory(products, categories, kindId).map((p) => p.id)) : undefined
    const hits = new Set(filterProducts(products, query, kindIds).map((p) => p.id))
    return ranked.filter((r) => hits.has(r.product.id))
  }, [products, categories, kindId, query, ranked])
  const recommended = useMemo(() => new Set(ranked.slice(0, 2).map((r) => r.product.id)), [ranked])
  const box = useScrollToSelected(selectedId)

  if (!products) return <div className="grid grid-cols-2 gap-3"><Skeleton className="aspect-[4/3] rounded-2xl" /><Skeleton className="aspect-[4/3] rounded-2xl" /></div>

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      {/* one row: search, and the kinds as a menu, so many kinds never push the list down */}
      <div className="flex shrink-0 items-center gap-2">
        <div className="min-w-0 flex-1"><SearchField value={query} onChange={setQuery} placeholder="جستجوی مبل" label="جستجوی مبل" /></div>
        {kinds.length > 1 && <FilterSelect icon={ListFilter} label="نوع مبل" allLabel="همهٔ مبل‌ها" value={kindId} onChange={setKindId} options={kinds.map((k) => ({ id: k.id, name: k.name, count: k.productCount }))} />}
      </div>
      <div ref={box} className="-mx-1.5 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5 pb-3 pt-1 scrollbar-none">
        {results.length === 0 ? (
          <Nothing what="مبلی" onClear={() => { setQuery(''); setKindId('') }} />
        ) : (
          <div className="grid grid-cols-2 content-start gap-x-3 gap-y-4" aria-live="polite" aria-label={active ? `${toFa(results.length)} مبل پیدا شد` : undefined}>
            {results.map((r) => (
              <div key={r.product.id} data-selected={r.product.id === selectedId}>
                <SofaTile product={r.product} selected={r.product.id === selectedId} recommended={!active && recommended.has(r.product.id)} onOpen={() => onSelect(r.product.id)} onLook={() => onLook(r.product.id, { x: 0, y: 0 })} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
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
  /** The magnifier on a card: opens that cloth's large view. */
  onLook: (id: string, origin: Origin) => void
}

/** Every cloth the sofa comes in, in the panel itself: search by name or code, collection, colour, then the grid. */
export function StudioFabricPanel({ fabrics, pool, collections, selectedId, profile, onSelect, onLook }: FabricProps) {
  const [filter, setFilter] = useState<FabricFilter>(EMPTY_FABRIC_FILTER)
  const ranked = useMemo(() => (fabrics ? pickFabrics(profile, pool).map((p) => p.fabric) : []), [fabrics, pool, profile])
  const results = useMemo(() => {
    const hits = new Set(filterFabrics(pool, collections, filter).map((f) => f.id))
    return ranked.filter((f) => hits.has(f.id))
  }, [pool, collections, filter, ranked])
  // counts follow the other filter, so a chip never promises cloths the other one has already removed
  const inCollections = useMemo(() => groupByCollection(filterFabrics(pool, collections, { ...filter, collectionId: '' }), collections), [pool, collections, filter])
  const families = useMemo(() => familyCounts(filterFabrics(pool, collections, { ...filter, family: '' })), [pool, collections, filter])
  const box = useScrollToSelected(selectedId)

  if (!fabrics) return <div className="grid grid-cols-3 gap-3"><Skeleton className="aspect-square rounded-2xl" /><Skeleton className="aspect-square rounded-2xl" /><Skeleton className="aspect-square rounded-2xl" /></div>

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      {/* search and the collections (a menu), then only colours: round dots with no words, one tap to see that colour */}
      <div className="flex shrink-0 items-center gap-2">
        <div className="min-w-0 flex-1"><SearchField value={filter.query} onChange={(query) => setFilter({ ...filter, query })} placeholder="نام یا کد پارچه" label="جستجوی پارچه" /></div>
        {collections.length > 1 && (
          <FilterSelect icon={Layers} label="کلکسیون" allLabel="همهٔ کلکسیون‌ها" value={filter.collectionId} onChange={(collectionId) => setFilter({ ...filter, collectionId })} options={inCollections.map((g) => ({ id: g.collection.id, name: g.collection.name, count: g.fabrics.length }))} />
        )}
      </div>
      <div className="-mx-4 flex shrink-0 -my-2 items-center gap-1.5 overflow-x-auto px-4 py-2 scrollbar-none lg:mx-0 lg:px-0" role="radiogroup" aria-label="رنگ">
        {[{ id: '', label: 'همهٔ رنگ‌ها', swatch: '' }, ...COLOR_FAMILIES.filter((c) => families[c.id] > 0)].map((c) => {
          const on = filter.family === c.id
          return (
            <button key={c.id || 'all'} type="button" role="radio" aria-checked={on} aria-label={c.label} title={c.label} onClick={() => setFilter({ ...filter, family: c.id as FabricFilter['family'] })} className="press flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand-green">
              <span className={cn('flex size-7 items-center justify-center rounded-full border border-black/10 transition-shadow', on && 'ring-2 ring-brand-green ring-offset-2 ring-offset-white', !c.swatch && 'bg-black/[0.05] text-text-secondary')} style={c.swatch ? { backgroundColor: c.swatch } : undefined}>
                {!c.swatch && <Palette className="size-4" aria-hidden />}
              </span>
            </button>
          )
        })}
      </div>
      <div ref={box} className="-mx-1.5 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5 pb-3 pt-1 scrollbar-none">
        {results.length === 0 ? (
          <Nothing what="پارچه‌ای" onClear={() => setFilter(EMPTY_FABRIC_FILTER)} />
        ) : (
          <div className="grid grid-cols-3 content-start gap-x-3 gap-y-4" aria-live="polite" aria-label={isFabricFilterActive(filter) ? `${toFa(results.length)} پارچه پیدا شد` : undefined}>
            {results.map((f) => (
              <div key={f.id} data-selected={f.id === selectedId}>
                <FabricTile fabric={f} selected={f.id === selectedId} onOpen={() => onSelect(f.id)} onLook={() => onLook(f.id, { x: 0, y: 0 })} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
