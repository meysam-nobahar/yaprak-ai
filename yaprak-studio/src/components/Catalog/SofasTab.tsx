import { useMemo } from 'react'
import type { MouseEvent, RefObject } from 'react'
import { PackageSearch } from 'lucide-react'
import { SofaTile, originOf } from '@/components/Catalog/tiles'
import type { Origin } from '@/components/Catalog/tiles'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { pickableCategories, productsInCategory } from '@/lib/categories'
import { filterProducts } from '@/lib/catalogFilter'
import { pickProducts } from '@/lib/recommend'
import type { ProductPick } from '@/lib/recommend'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'
import type { Product, ShopCategory } from '@/types/models'

export interface SofaFilter {
  query: string
  /** '' = every kind. */
  kindId: string
}

export const EMPTY_SOFA_FILTER: SofaFilter = { query: '', kindId: '' }

type ProfileArg = Parameters<typeof pickProducts>[0]

/** Every sofa, best match first, with the reasons for the ones that matter. Shared by the list and the large view. */
export function rankProducts(profile: ProfileArg, products: Product[]): ProductPick[] {
  return pickProducts(profile, products, products.length)
}

interface FiltersProps {
  products: Product[] | null
  categories: ShopCategory[]
  filter: SofaFilter
  onFilter: (f: SofaFilter) => void
}

export function SofasFilters({ products, categories, filter, onFilter }: FiltersProps) {
  const kinds = pickableCategories(categories)
  if (!products) return <Skeleton className="mx-4 h-11 rounded-full" />
  return (
    <div className="flex flex-col gap-3">
      {kinds.length > 1 && (
        <div className="flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none" role="radiogroup" aria-label="نوع مبل">
          {[{ id: '', name: 'همه', productCount: products.length }, ...kinds].map((k) => {
            const on = filter.kindId === k.id
            return (
              <button key={k.id || 'all'} type="button" role="radio" aria-checked={on} onClick={() => onFilter({ ...filter, kindId: k.id })} className={cn('inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-label font-semibold transition-colors', on ? 'border-brand-green bg-brand-green text-white' : 'border-border-soft bg-surface text-text-secondary hover:border-border-default')}>
                {k.name}
                <span className={cn('text-[11px] font-normal', on ? 'text-white/80' : 'text-text-muted')}>{toFa(k.productCount)}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

interface ListProps extends FiltersProps {
  ranked: ProductPick[]
  selectedId: string
  onOpen: (p: Product, origin: Origin) => void
  bodyRef: RefObject<HTMLDivElement | null>
}

export function SofasList({ products, categories, filter, onFilter, ranked, selectedId, onOpen, bodyRef }: ListProps) {
  const active = Boolean(filter.query.trim() || filter.kindId)
  const recommendedIds = useMemo(() => new Set(ranked.slice(0, 3).map((r) => r.product.id)), [ranked])
  const results = useMemo(() => {
    if (!products) return []
    const kindIds = filter.kindId ? new Set(productsInCategory(products, categories, filter.kindId).map((p) => p.id)) : undefined
    const hits = new Set(filterProducts(products, filter.query, kindIds).map((p) => p.id))
    return ranked.filter((r) => hits.has(r.product.id))
  }, [products, categories, filter, ranked])
  const open = (p: Product) => (e: MouseEvent<HTMLButtonElement>) => onOpen(p, originOf(e, bodyRef.current))
  const grid = 'grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4'

  if (!products) {
    return <div className={cn(grid, 'px-4')}>{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="aspect-[4/3] w-full rounded-2xl" />)}</div>
  }

  if (active) {
    return (
      <div className="flex flex-col gap-3 px-4">
        <p className="text-label text-text-secondary" aria-live="polite">{toFa(results.length)} مبل پیدا شد</p>
        {results.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-surface-soft px-6 py-12 text-center">
            <PackageSearch className="size-8 text-text-muted" aria-hidden />
            <p className="text-body-lg font-bold">مبلی با این مشخصات پیدا نشد</p>
            <Button variant="outline" onClick={() => onFilter(EMPTY_SOFA_FILTER)}>پاک کردن فیلترها</Button>
          </div>
        ) : (
          <div className={grid}>{results.map((r) => <SofaTile key={r.product.id} product={r.product} selected={r.product.id === selectedId} recommended={recommendedIds.has(r.product.id)} onOpen={open(r.product)} />)}</div>
        )}
      </div>
    )
  }

  const top = ranked.slice(0, 3)
  const rest = ranked.slice(3)
  return (
    <div className="flex flex-col gap-6 px-4">
      <section aria-label="پیشنهاد ما" className="flex flex-col gap-3">
        <h3 className="text-body-lg font-bold tracking-tight">پیشنهاد ما برای شما</h3>
        <div className={grid}>{top.map((r) => <SofaTile key={r.product.id} product={r.product} selected={r.product.id === selectedId} recommended onOpen={open(r.product)} />)}</div>
      </section>
      {rest.length > 0 && (
        <section aria-label="همهٔ مدل‌ها" className="flex flex-col gap-3">
          <h3 className="text-body-lg font-bold tracking-tight">همهٔ مدل‌ها <span className="text-label font-normal text-text-muted">· {toFa(rest.length)} مدل دیگر</span></h3>
          <div className={grid}>{rest.map((r) => <SofaTile key={r.product.id} product={r.product} selected={r.product.id === selectedId} onOpen={open(r.product)} />)}</div>
        </section>
      )}
    </div>
  )
}
