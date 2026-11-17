import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { FabricQuickLook, SofaQuickLook } from '@/components/Catalog/QuickLook'
import { FabricsFilters, FabricsList } from '@/components/Catalog/FabricsTab'
import type { ProfileArg } from '@/components/Catalog/FabricsTab'
import { SearchField } from '@/components/Catalog/SearchField'
import { EMPTY_SOFA_FILTER, rankProducts, SofasFilters, SofasList } from '@/components/Catalog/SofasTab'
import type { SofaFilter } from '@/components/Catalog/SofasTab'
import type { BrowseTab } from '@/components/Catalog/useCatalogBrowse'
import type { Origin } from '@/components/Catalog/tiles'
import { ProductImage } from '@/components/Common/ProductImage'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { fabricSwatchStyle, productCover } from '@/lib/catalog'
import { EMPTY_FABRIC_FILTER, similarFabrics } from '@/lib/catalogFilter'
import type { FabricFilter } from '@/lib/catalogFilter'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'
import type { Fabric, FabricCollection, Product, ShopCategory } from '@/types/models'

export interface CatalogBrowserProps {
  open: boolean
  tab: BrowseTab
  onTabChange: (t: BrowseTab) => void
  onClose: () => void
  products: Product[] | null
  fabrics: Fabric[] | null
  collections: FabricCollection[]
  categories: ShopCategory[]
  profile: ProfileArg
  productId: string
  fabricId: string
  onSelectProduct: (id: string) => void
  onSelectFabric: (id: string) => void
  /** The action the person came for, e.g. «ببین در اتاق من»; it sits in the bar at the bottom. */
  primaryLabel: string
  onPrimary: () => void
  /** The action would change nothing (e.g. the same cloth again): the button waits for a real choice. */
  primaryDisabled?: boolean
  /** Start on one collection (when it was chosen outside the sheet). */
  initialCollectionId?: string
  /** Show only this tab (a new cloth for a piece already chosen); the switch between the tabs is hidden. */
  only?: BrowseTab
}

type Look = { kind: 'sofa' | 'fabric'; id: string; origin: Origin } | null

function Body(props: CatalogBrowserProps) {
  const { tab, onTabChange, onClose, products, fabrics, collections, categories, profile, productId, fabricId, onSelectProduct, onSelectFabric, primaryLabel, onPrimary } = props
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const [fabricFilter, setFabricFilter] = useState<FabricFilter>({ ...EMPTY_FABRIC_FILTER, collectionId: props.initialCollectionId ?? '' })
  const [sofaFilter, setSofaFilter] = useState<SofaFilter>(EMPTY_SOFA_FILTER)
  const [look, setLook] = useState<Look>(null)

  const product = products?.find((p) => p.id === productId)
  const fabric = fabrics?.find((f) => f.id === fabricId)
  const ranked = useMemo(() => (products ? rankProducts(profile, products) : []), [products, profile])

  // only the cloths this sofa is made in; a sofa without a list can wear any of them
  const pool = useMemo(() => {
    const all = fabrics ?? []
    const allowed = product?.compatibleFabrics ?? []
    const fit = allowed.length > 0 ? all.filter((f) => allowed.includes(f.id)) : all
    return fit.length > 0 ? fit : all
  }, [fabrics, product])

  // a new search or filter starts from the top of the list
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0
  }, [tab, fabricFilter, sofaFilter])

  const lookedFabric = look?.kind === 'fabric' ? fabrics?.find((f) => f.id === look.id) : undefined
  const lookedPick = look?.kind === 'sofa' ? ranked.find((r) => r.product.id === look.id) : undefined

  const segment = (t: BrowseTab, label: string, count: number | undefined) => (
    <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => onTabChange(t)} className={cn('flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-label font-bold transition-[background-color,color,box-shadow] duration-200', tab === t ? 'bg-surface text-text-primary shadow-xs' : 'text-text-secondary')}>
      {label}
      {count !== undefined && <span className="text-caption font-normal text-text-muted">{toFa(count)}</span>}
    </button>
  )

  return (
    <div ref={root} className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <header className="glass relative z-10 flex shrink-0 flex-col gap-3 rounded-none border-x-0 border-t-0 px-4 pb-3 pt-3 shadow-none">
        <div className="flex items-center gap-2">
          {props.only ? (
            <p className="flex-1 truncate px-2 text-label font-bold">{props.only === 'fabrics' ? `پارچهٔ تازه برای ${product?.name ?? 'مبل'}` : 'یک قطعه انتخاب کنید'}</p>
          ) : (
            <div role="tablist" aria-label="مبل یا پارچه" className="flex flex-1 gap-1 rounded-full bg-black/5 p-1">
              {segment('sofas', 'مبل‌ها', products?.length)}
              {segment('fabrics', 'پارچه‌ها', fabrics?.length)}
            </div>
          )}
          <Button type="button" variant="ghost" size="icon" aria-label="بستن کاتالوگ" onClick={onClose} className="shrink-0 rounded-full">
            <X aria-hidden />
          </Button>
        </div>
        {tab === 'sofas' ? (
          <SearchField value={sofaFilter.query} onChange={(query) => setSofaFilter({ ...sofaFilter, query })} placeholder="جستجوی نام مبل" label="جستجوی مبل" />
        ) : (
          <SearchField value={fabricFilter.query} onChange={(query) => setFabricFilter({ ...fabricFilter, query })} placeholder="جستجوی نام یا کد، مثلاً مدلین یا ۸۵۴۱" label="جستجوی پارچه" />
        )}
      </header>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6 pt-3" role="tabpanel">
        <div className="flex flex-col gap-4">
          {tab === 'sofas' ? (
            <>
              <SofasFilters products={products} categories={categories} filter={sofaFilter} onFilter={setSofaFilter} />
              <SofasList products={products} categories={categories} filter={sofaFilter} onFilter={setSofaFilter} ranked={ranked} selectedId={productId} bodyRef={root} onOpen={(p, origin) => setLook({ kind: 'sofa', id: p.id, origin })} />
            </>
          ) : (
            <>
              <FabricsFilters fabrics={fabrics} collections={collections} pool={pool} filter={fabricFilter} onFilter={setFabricFilter} />
              <FabricsList fabrics={fabrics} collections={collections} pool={pool} filter={fabricFilter} onFilter={setFabricFilter} profile={profile} selectedId={fabricId} forName={product?.name} bodyRef={root} onOpen={(f, origin) => setLook({ kind: 'fabric', id: f.id, origin })} />
            </>
          )}
        </div>
      </div>

      <div className="glass relative z-10 flex shrink-0 items-center gap-3 rounded-none border-x-0 border-b-0 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-none">
        <div className="flex min-w-0 flex-1 items-center gap-3" aria-live="polite">
          <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-stage">
            {product ? <ProductImage src={productCover(product)} className="size-full object-contain p-0.5 mix-blend-multiply" /> : null}
          </span>
          <span className="size-11 shrink-0 rounded-xl border border-border-soft" style={fabric ? fabricSwatchStyle(fabric) : undefined} aria-hidden />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-label font-bold">{product?.name ?? 'مبل را انتخاب کنید'}</span>
            <span className="truncate text-caption text-text-muted">{fabric?.name ?? 'پارچه را انتخاب کنید'}</span>
          </span>
        </div>
        <Button type="button" size="lg" onClick={onPrimary} disabled={!product || !fabric || props.primaryDisabled} className="shrink-0">
          {primaryLabel}
        </Button>
      </div>

      {look?.kind === 'fabric' && lookedFabric && (
        <FabricQuickLook
          fabric={lookedFabric}
          collection={collections.find((c) => c.id === lookedFabric.collectionId)}
          similar={similarFabrics(lookedFabric, pool, 8)}
          selected={lookedFabric.id === fabricId}
          forName={product?.name}
          origin={look.origin}
          onClose={() => setLook(null)}
          onChoose={() => onSelectFabric(lookedFabric.id)}
          onOpenSimilar={(f) => setLook({ kind: 'fabric', id: f.id, origin: look.origin })}
        />
      )}
      {look?.kind === 'sofa' && lookedPick && (
        <SofaQuickLook
          product={lookedPick.product}
          reasons={lookedPick.reasons}
          selected={lookedPick.product.id === productId}
          origin={look.origin}
          onClose={() => setLook(null)}
          onChoose={() => onSelectProduct(lookedPick.product.id)}
          onChooseAndFabrics={() => {
            onSelectProduct(lookedPick.product.id)
            onTabChange('fabrics')
          }}
        />
      )}
    </div>
  )
}

/**
 * The whole catalog in one sheet: a drawer from the bottom on a phone (drag it down to close, it follows the finger and
 * can be caught mid-way), a wide panel from the side on a large screen. The page behind it keeps its place.
 */
export function CatalogBrowser(props: CatalogBrowserProps) {
  const desktop = useIsDesktop()
  const { open, onClose } = props

  if (desktop) {
    return (
      <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && onClose()}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
          <DialogPrimitive.Content
            dir="rtl"
            aria-describedby={undefined}
            className="fixed inset-y-0 right-0 z-50 flex w-[min(980px,92vw)] flex-col overflow-hidden rounded-s-3xl bg-surface shadow-2xl outline-none data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:animate-in data-[state=open]:slide-in-from-right motion-reduce:animate-none"
          >
            <DialogPrimitive.Title className="sr-only">کاتالوگ مبل و پارچه</DialogPrimitive.Title>
            <Body {...props} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    )
  }

  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()} shouldScaleBackground={false}>
      <DrawerContent dir="rtl" className="data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:h-[94dvh] data-[vaul-drawer-direction=bottom]:max-h-[94dvh] data-[vaul-drawer-direction=bottom]:rounded-t-3xl">
        <DrawerTitle className="sr-only">کاتالوگ مبل و پارچه</DrawerTitle>
        <DrawerDescription className="sr-only">همهٔ مبل‌ها و پارچه‌ها را ببینید، جستجو و فیلتر کنید و انتخاب کنید.</DrawerDescription>
        <Body {...props} />
      </DrawerContent>
    </Drawer>
  )
}
