import { useMemo } from 'react'
import type { MouseEvent } from 'react'
import { Layers, PackageSearch } from 'lucide-react'
import { FabricTile, originOf } from '@/components/Catalog/tiles'
import type { Origin } from '@/components/Catalog/tiles'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { COLOR_FAMILIES, EMPTY_FABRIC_FILTER, familyCounts, filterFabrics, groupByCollection, isFabricFilterActive } from '@/lib/catalogFilter'
import type { FabricFilter } from '@/lib/catalogFilter'
import { pickFabrics } from '@/lib/recommend'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'
import type { Fabric, FabricCollection } from '@/types/models'

export type ProfileArg = Parameters<typeof pickFabrics>[0]

interface Shared {
  fabrics: Fabric[] | null
  collections: FabricCollection[]
  /** The cloths this sofa can be made in (everything when the sofa has no restriction). */
  pool: Fabric[]
  filter: FabricFilter
  onFilter: (f: FabricFilter) => void
}

const thumbOf = (url?: string) => (url ? url.replace(/^(\/images\/fabrics\/[^/]+)\/1\.jpg$/, '$1/thumb.jpg') : undefined)

/** Search, collections and colours: everything that narrows the list, kept above it. */
export function FabricsFilters({ fabrics, collections, pool, filter, onFilter }: Shared) {
  // counts follow the other filters, so a collection never promises cloths a colour has already removed
  const withoutCollection = useMemo(() => filterFabrics(pool, collections, { ...filter, collectionId: '' }), [pool, collections, filter])
  const inCollection = useMemo(() => groupByCollection(withoutCollection, collections), [withoutCollection, collections])
  const colourPool = useMemo(() => filterFabrics(pool, collections, { ...filter, family: '' }), [pool, collections, filter])
  const families = useMemo(() => familyCounts(colourPool), [colourPool])

  if (!fabrics) return <Skeleton className="mx-4 h-24 rounded-xl" />

  return (
    <div className="flex flex-col gap-3">

      <div className="-mx-0 flex gap-3 overflow-x-auto px-4 pb-1 scrollbar-none" role="radiogroup" aria-label="کلکسیون">
        {([{ id: '', name: 'همه', count: withoutCollection.length, cover: undefined as string | undefined }, ...inCollection.map((g) => ({ id: g.collection.id, name: g.collection.name, count: g.fabrics.length, cover: g.collection.cover }))]).map((c) => {
          const on = filter.collectionId === c.id
          return (
            <button key={c.id || 'all'} type="button" role="radio" aria-checked={on} onClick={() => onFilter({ ...filter, collectionId: c.id })} className="group flex w-16 shrink-0 cursor-pointer flex-col items-center gap-1.5 text-center outline-none">
              <span className={cn('flex size-14 items-center justify-center overflow-hidden rounded-full border-2 bg-surface-soft shadow-xs transition-[transform,border-color,box-shadow] duration-150 group-active:scale-95 group-focus-visible:ring-2 group-focus-visible:ring-brand-green', on ? 'border-brand-green shadow-[0_0_0_3px_rgba(31,61,46,0.14)]' : 'border-transparent')}>
                {c.cover ? <img src={thumbOf(c.cover)} alt="" loading="lazy" className="size-full object-cover" /> : <Layers className="size-5 text-text-secondary" aria-hidden />}
              </span>
              <span className={cn('w-full truncate text-[11.5px] leading-tight', on ? 'font-bold' : 'font-semibold text-text-secondary')}>{c.name}</span>
              <span className="-mt-1 text-[11.5px] text-text-muted">{toFa(c.count)}</span>
            </button>
          )
        })}
      </div>

      <div className="flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none" role="radiogroup" aria-label="رنگ">
        {[{ id: '', label: 'همهٔ رنگ‌ها', swatch: '' }, ...COLOR_FAMILIES.filter((c) => families[c.id] > 0)].map((c) => {
          const on = filter.family === c.id
          return (
            <button key={c.id || 'all'} type="button" role="radio" aria-checked={on} onClick={() => onFilter({ ...filter, family: c.id as FabricFilter['family'] })} className={cn('inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-label font-semibold transition-colors', on ? 'border-brand-green bg-brand-green text-white' : 'border-border-soft bg-surface text-text-secondary hover:border-border-default')}>
              {c.swatch && <span className="size-4 rounded-full border border-black/10" style={{ backgroundColor: c.swatch }} aria-hidden />}
              {c.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

interface ListProps extends Shared {
  profile: ProfileArg
  selectedId: string
  forName?: string
  onOpen: (f: Fabric, origin: Origin) => void
  bodyRef: React.RefObject<HTMLDivElement | null>
}

/** The cloths themselves: first what we suggest, then one block per collection; flat when something is being searched. */
export function FabricsList({ fabrics, collections, pool, filter, onFilter, profile, selectedId, forName, onOpen, bodyRef }: ListProps) {
  const active = isFabricFilterActive(filter)
  const results = useMemo(() => filterFabrics(pool, collections, filter), [pool, collections, filter])
  const picks = useMemo(() => (fabrics ? pickFabrics(profile, pool).slice(0, 6).map((p) => p.fabric) : []), [fabrics, pool, profile])
  const groups = useMemo(() => groupByCollection(pool, collections), [pool, collections])
  const open = (f: Fabric) => (e: MouseEvent<HTMLButtonElement>) => onOpen(f, originOf(e, bodyRef.current))

  if (!fabrics) {
    return (
      <div className="grid grid-cols-3 gap-3 px-4 sm:grid-cols-4 lg:grid-cols-5">
        {Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="aspect-square w-full rounded-2xl" />)}
      </div>
    )
  }

  const grid = 'grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 lg:grid-cols-5'

  if (active) {
    return (
      <div className="flex flex-col gap-3 px-4">
        <p className="text-label text-text-secondary" aria-live="polite">{toFa(results.length)} پارچه پیدا شد</p>
        {results.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-surface-soft px-6 py-12 text-center">
            <PackageSearch className="size-8 text-text-muted" aria-hidden />
            <p className="text-body-lg font-bold">پارچه‌ای با این مشخصات پیدا نشد</p>
            <p className="text-label text-text-secondary">املای دیگری امتحان کنید یا فیلترها را بردارید.</p>
            <Button variant="outline" onClick={() => onFilter(EMPTY_FABRIC_FILTER)}>پاک کردن فیلترها</Button>
          </div>
        ) : (
          <div className={grid}>{results.map((f) => <FabricTile key={f.id} fabric={f} selected={f.id === selectedId} onOpen={open(f)} />)}</div>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 px-4">
      {picks.length > 0 && (
        <section aria-label="پیشنهاد ما" className="flex flex-col gap-3">
          <h3 className="text-body-lg font-bold tracking-tight">پیشنهاد ما{forName ? ` برای ${forName}` : ''}</h3>
          <div className={grid}>{picks.map((f) => <FabricTile key={f.id} fabric={f} selected={f.id === selectedId} onOpen={open(f)} />)}</div>
        </section>
      )}
      {groups.map((g) => (
        <section key={g.collection.id} aria-label={`کلکسیون ${g.collection.name}`} className="flex flex-col gap-3 [contain-intrinsic-size:auto_420px] [content-visibility:auto]">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-body-lg font-bold tracking-tight">{g.collection.name} <span className="text-label font-normal text-text-muted">· {toFa(g.fabrics.length)} رنگ</span></h3>
            <button type="button" onClick={() => onFilter({ ...EMPTY_FABRIC_FILTER, collectionId: g.collection.id })} className="inline-flex min-h-10 cursor-pointer items-center text-label font-semibold text-brand-green">فقط این کلکسیون</button>
          </div>
          <div className={grid}>{g.fabrics.map((f) => <FabricTile key={f.id} fabric={f} selected={f.id === selectedId} onOpen={open(f)} />)}</div>
        </section>
      ))}
    </div>
  )
}

