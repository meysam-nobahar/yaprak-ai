import { QuotaNote } from '@/components/Customer/QuotaNote'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, Columns2, Heart, Maximize2, Ruler, SlidersHorizontal, Sofa, Sparkles, Users, Wand2 } from 'lucide-react'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { PageHeading } from '@/components/Layout/PageHeading'
import { ProfileRefine } from '@/components/Customer/ProfileRefine'
import { Button } from '@/components/Common'
import { ProductImage } from '@/components/Common/ProductImage'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { catalogService } from '@/services/catalog.service'
import { countRefined, REFINE_KEYS, useProjectStore } from '@/store/project.store'
import { fabricSwatchStyle, formatSize, productCover } from '@/lib/catalog'
import { pickFabrics, pickProducts, usedSignals } from '@/lib/recommend'
import { gsap, popOnce, prefersReducedMotion, useGSAP } from '@/lib/motion'
import type { Fabric, FabricCollection, Product, ShopCategory } from '@/types/models'
import { pickableCategories, productsInCategory } from '@/lib/categories'
import { ChoiceChips } from '@/components/Customer/ChoiceChips'
import { CatalogBrowser } from '@/components/Catalog/CatalogBrowser'
import { useCatalogBrowse } from '@/components/Catalog/useCatalogBrowse'
import type { BrowseTab } from '@/components/Catalog/useCatalogBrowse'
import { fabricThumb } from '@/lib/catalog'
import { FIT_LABEL, sofaFit } from '@/lib/roomFit'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

const STYLE_LABEL: Record<string, string> = {
  minimal: 'مینیمال', modern: 'مدرن', classic: 'کلاسیک', scandinavian: 'اسکاندیناوی', japandi: 'ژاپندی', rustic: 'روستیک',
}
const ROOM_LABEL: Record<string, string> = { 'living-room': 'اتاق نشیمن', bedroom: 'اتاق خواب', office: 'دفتر کار', 'dining-room': 'پذیرایی' }

export function RecommendationsPage() {
  const navigate = useNavigate()
  const profile = useProjectStore((s) => s.profile)
  const setNotes = useProjectStore((s) => s.setNotes)
  const patch = useProjectStore((s) => s.patchProfile)

  const [products, setProducts] = useState<Product[] | null>(null)
  const [fabrics, setFabrics] = useState<Fabric[] | null>(null)
  const [categories, setCategories] = useState<ShopCategory[]>([])
  const [favorites, setFavorites] = useState<string[]>([])
  const [focusId, setFocusId] = useState<string | null>(null)
  const [chosenFabric, setChosenFabric] = useState<Record<string, string>>({})
  const [compare, setCompare] = useState<string[]>([])
  const [compareOpen, setCompareOpen] = useState(false)
  const [refineOpen, setRefineOpen] = useState(false)
  const [request, setRequest] = useState('')
  const [collections, setCollections] = useState<FabricCollection[]>([])
  const [picked, setPicked] = useState<{ productId: string; fabricId: string } | null>(null)
  const [browseCollection, setBrowseCollection] = useState<string | undefined>()
  const browse = useCatalogBrowse()
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    catalogService.getProducts().then(setProducts).catch(() => setProducts([]))
    catalogService.getFabrics().then(setFabrics).catch(() => setFabrics([]))
    catalogService.getCategories().then(setCategories).catch(() => setCategories([]))
    catalogService.getCollections().then(setCollections).catch(() => setCollections([]))
  }, [])

  // recomputed on every answer, so the sheet of extra questions visibly changes this list
  // the kind of furniture the customer asked for; if nothing of that kind is on sale, everything is offered (and they are told)
  const inKind = useMemo(() => (products ? productsInCategory(products, categories, profile.categoryId) : null), [products, categories, profile.categoryId])
  const kindFallback = Boolean(profile.categoryId) && categories.some((c) => c.id === profile.categoryId) && inKind?.length === 0
  const pool = kindFallback ? products : inKind
  const kinds = useMemo(() => pickableCategories(categories), [categories])
  const kindName = categories.find((c) => c.id === profile.categoryId)?.name
  const picks = useMemo(() => (pool ? pickProducts(profile, pool, 3) : null), [pool, profile])
  const focus = picks?.find((p) => p.product.id === focusId) ?? picks?.[0]
  const fabricPicks = useMemo(
    () => (fabrics && focus ? pickFabrics(profile, fabrics, focus.product.compatibleFabrics).slice(0, 3) : null),
    [fabrics, focus, profile]
  )

  const fabricFor = (p: Product): string | undefined => {
    const own = chosenFabric[p.id]
    if (own) return own
    return fabrics ? pickFabrics(profile, fabrics, p.compatibleFabrics)[0]?.fabric.id : undefined
  }

  /** Opens the whole catalog, starting from this sofa (or the one in focus) and the cloth it would get. */
  const openBrowser = (tab: BrowseTab, opts?: { productId?: string; collectionId?: string }) => {
    const pid = opts?.productId ?? focus?.product.id ?? products?.[0]?.id ?? ''
    const prod = products?.find((x) => x.id === pid)
    setBsel({ productId: pid, fabricId: (prod && fabricFor(prod)) ?? fabrics?.[0]?.id ?? '' })
    setBrowseCollection(opts?.collectionId)
    browse.open(tab)
  }

  // opened by a link or a reload, the sheet starts from the sofa in focus and the cloth it would get
  const fallbackProduct = browse.tab && products && fabrics && products.length > 0 ? (focus?.product ?? products[0]!) : undefined
  const bsel = picked ?? (fallbackProduct ? { productId: fallbackProduct.id, fabricId: fabricFor(fallbackProduct) ?? fabrics?.[0]?.id ?? '' } : null)
  const setBsel = (next: typeof picked | ((s: typeof picked) => typeof picked)) => setPicked((prev) => (typeof next === 'function' ? next(prev ?? bsel) : next))

  const pickInBrowser = {
    product: (id: string) =>
      setBsel((s) => {
        const prod = products?.find((x) => x.id === id)
        const allowed = prod?.compatibleFabrics ?? []
        const keep = s && (allowed.length === 0 || allowed.includes(s.fabricId)) ? s.fabricId : (prod && fabricFor(prod)) ?? s?.fabricId ?? ''
        return { productId: id, fabricId: keep }
      }),
    fabric: (id: string) => {
      setBsel((s) => (s ? { ...s, fabricId: id } : s))
      if (bsel && picks?.some((x) => x.product.id === bsel.productId)) setChosenFabric((c) => ({ ...c, [bsel.productId]: id }))
    },
    build: () => {
      if (!bsel) return
      const { selectProduct, selectFabric } = useProjectStore.getState()
      selectProduct(bsel.productId)
      selectFabric(bsel.fabricId)
      navigate('/studio', { state: { autoBuild: true } })
    },
  }

  useGSAP(
    () => {
      if (!picks || prefersReducedMotion() || !listRef.current?.querySelector('[data-rec-card]')) return
      gsap.from('[data-rec-card]', { autoAlpha: 0, y: 16, duration: 0.45, stagger: 0.08, ease: 'power3.out', clearProps: 'opacity,visibility,transform' })
    },
    { scope: listRef, dependencies: [picks === null] }
  )

  /** `build` goes straight to the first preview; otherwise the studio opens for choosing fabric and notes. */
  const choose = (p: Product, build: boolean) => {
    const { selectProduct, selectFabric } = useProjectStore.getState()
    selectProduct(p.id)
    const f = fabricFor(p)
    if (f) selectFabric(f)
    navigate('/studio', { state: build ? { autoBuild: true } : undefined })
  }

  const submitRequest = (e: FormEvent) => {
    e.preventDefault()
    if (request.trim()) setNotes(request.trim())
    navigate('/studio')
  }

  const refined = countRefined(profile)
  const toggleCompare = (id: string) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 2 ? [c[1], id] : [...c, id]))
  const sized = profile.dimensions.length > 0 && profile.dimensions.width > 0
  const headline = [kindName, STYLE_LABEL[profile.stylePreference], ROOM_LABEL[profile.type], sized ? `اتاق ${toFa(profile.dimensions.length)}×${toFa(profile.dimensions.width)} متر` : null].filter(Boolean).join(' · ')
  const compared = compare.map((id) => picks?.find((p) => p.product.id === id)).filter((p): p is NonNullable<typeof p> => Boolean(p))

  return (
    <CustomerShell step={3}>
      <div className="grid grid-cols-1 gap-10 xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-12">
        <div className="flex min-w-0 flex-col gap-8">
          <PageHeading eyebrow="انتخاب مبل" icon={Sofa} title="سه مبل که به اتاق شما می‌آید" description={headline} />

          <div data-anim="block" className="flex flex-wrap items-center gap-3">
            {kinds.length > 1 && (
              <div className="-mx-4 min-w-0 flex-1 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:px-0">
                <ChoiceChips mode="single" label="نوع مبل" size="default" value={profile.categoryId ?? ''} onChange={(v) => patch({ categoryId: v || undefined })} options={[{ value: '', label: 'همه' }, ...kinds.map((c) => ({ value: c.id, label: c.name }))]} className="w-max flex-nowrap" />
              </div>
            )}
            <button type="button" onClick={() => setRefineOpen(true)} className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-border-soft bg-surface px-4 text-label font-semibold transition-colors hover:border-brand-green/40 hover:bg-leaf-soft">
              <SlidersHorizontal className="size-4 text-brand-green" aria-hidden />
              دقیق‌ترش کنید
              <span className="rounded-full bg-surface-soft px-2 py-0.5 text-caption text-text-muted">{toFa(refined)} از {toFa(REFINE_KEYS.length)}</span>
            </button>
          </div>

          {kindFallback && (
            <p role="status" className="rounded-2xl bg-warning/10 p-4 text-label text-text-secondary">فعلاً مدلی در «{kindName}» نداریم؛ این‌ها از بین بقیهٔ مدل‌ها برای شما انتخاب شده‌اند.</p>
          )}

          <div ref={listRef} className="flex flex-col gap-6" aria-live="polite">
            {picks === null &&
              Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="grid gap-4 rounded-[28px] border border-border-soft bg-surface p-3 md:grid-cols-[1.1fr_1fr]">
                  <Skeleton className="aspect-[4/3] rounded-[22px]" />
                  <div className="flex flex-col gap-3 p-3"><Skeleton className="h-7 w-1/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-16 w-full" /><Skeleton className="h-12 w-40" /></div>
                </div>
              ))}

            {picks?.length === 0 && (
              <div className="flex flex-col items-center gap-3 rounded-[28px] border border-border-soft bg-surface p-10 text-center">
                <p className="text-body-lg font-bold">فعلاً مبلی برای نمایش نداریم</p>
                <Button variant="secondary" onClick={() => navigate('/studio')}>رفتن به استودیو</Button>
              </div>
            )}

            {picks?.map(({ product: p, reasons }, i) => {
              const fav = favorites.includes(p.id)
              const inCompare = compare.includes(p.id)
              const active = (focus?.product.id ?? '') === p.id
              const fit = sofaFit(p, profile.dimensions)
              return (
                <article
                  key={p.id}
                  data-rec-card
                  onClick={() => setFocusId(p.id)}
                  className={cn('@container group/card rounded-[28px] border bg-surface p-2.5 transition-[box-shadow,border-color] duration-300', active ? 'border-brand-green/40 shadow-[0_30px_60px_-36px_rgba(87,97,64,0.55)]' : 'border-border-soft hover:shadow-[0_24px_50px_-36px_rgba(25,28,24,0.4)]')}
                >
                  <div className="grid grid-cols-1 gap-2 @2xl:grid-cols-[1.15fr_1fr]">
                    <div className="bg-stage relative overflow-hidden rounded-[22px]">
                      <ProductImage src={productCover(p)} alt={`مبل ${p.name}`} className="aspect-[16/10] w-full object-contain p-6 mix-blend-multiply transition-transform duration-700 ease-out group-hover/card:scale-[1.04] @2xl:aspect-auto @2xl:h-full @2xl:min-h-72" />
                      <span aria-hidden className="absolute start-5 top-4 text-[13px] font-bold tabular-nums tracking-[0.2em] text-champagne">{toFa(String(i + 1).padStart(2, '0'))}</span>
                      <button
                        type="button"
                        aria-label={fav ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}
                        aria-pressed={fav}
                        onClick={(e) => { e.stopPropagation(); setFavorites(fav ? favorites.filter((f) => f !== p.id) : [...favorites, p.id]); popOnce(e.currentTarget) }}
                        className="absolute end-3 top-3 flex size-11 cursor-pointer items-center justify-center rounded-full bg-surface/90 shadow-xs backdrop-blur-sm transition-colors hover:bg-surface"
                      >
                        <Heart className={cn('size-[18px]', fav && 'fill-error text-error')} aria-hidden />
                      </button>
                    </div>

                    <div className="flex min-w-0 flex-col justify-between gap-5 p-3 sm:p-5">
                      <div className="flex flex-col gap-4">
                        {i === 0 && (
                          <span className="shine inline-flex w-fit items-center gap-1.5 rounded-full border border-champagne/50 bg-[#FBF6EC] px-3 py-1 text-caption font-bold text-[#8a6d3f]">
                            <Sparkles className="size-3.5" aria-hidden /> بهترین انتخاب برای شما
                          </span>
                        )}
                        <div className="flex flex-col gap-2">
                          <h2 className="text-[26px] font-bold leading-[1.4] sm:text-[30px]">{p.name}</h2>
                          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-text-secondary">
                            {p.seats && <span className="inline-flex items-center gap-1.5"><Users className="size-3.5" aria-hidden /> {p.seats}</span>}
                            {formatSize(p) && <span className="inline-flex items-center gap-1.5"><Ruler className="size-3.5" aria-hidden /> {formatSize(p)} سانتی‌متر</span>}
                            <bdi dir="ltr" className="text-text-muted">{p.sku}</bdi>
                          </p>
                        </div>
                        {fit && (
                          <p className={cn('flex w-fit items-center gap-2 rounded-full px-3 py-1.5 text-caption font-semibold', fit === 'good' ? 'bg-leaf-soft text-brand-green' : fit === 'snug' ? 'bg-[#FBF6EC] text-[#8a6d3f]' : 'bg-warning/10 text-warning')}>
                            <Maximize2 className="size-3.5" aria-hidden /> {FIT_LABEL[fit]}
                          </p>
                        )}
                        <ul className="flex flex-wrap gap-2" aria-label="چرا این مبل">
                          {(reasons.length ? reasons : ['از پرفروش‌ترین مدل‌های یاپراک است']).slice(0, 3).map((r) => (
                            <li key={r} className="inline-flex items-center gap-1.5 rounded-full border border-border-soft bg-surface-soft px-3 py-1.5 text-caption font-semibold text-text-secondary">
                              <Check className="size-3.5 text-brand-green" aria-hidden /> {r}
                            </li>
                          ))}
                        </ul>
                      </div>

                      {fabrics && (
                        <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-2" role="radiogroup" aria-label={`پارچهٔ ${p.name}`}>
                            {pickFabrics(profile, fabrics, p.compatibleFabrics).slice(0, 4).map(({ fabric: f }) => {
                              const on = fabricFor(p) === f.id
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  role="radio"
                                  aria-checked={on}
                                  aria-label={f.name}
                                  title={f.name}
                                  onClick={(e) => { setChosenFabric((c) => ({ ...c, [p.id]: f.id })); popOnce(e.currentTarget) }}
                                  className={cn('relative after:absolute after:-inset-1 size-9 cursor-pointer rounded-full transition-shadow', on ? 'shadow-[0_0_0_2px_var(--color-surface),0_0_0_4px_var(--color-brand-green)]' : 'shadow-[0_0_0_1px_var(--color-border-default)]')}
                                  style={fabricSwatchStyle(f)}
                                />
                              )
                            })}
                          </div>
                          <button type="button" aria-label="پارچه‌های بیشتر" title="پارچه‌های بیشتر" onClick={(e) => { e.stopPropagation(); openBrowser('fabrics', { productId: p.id }) }} className="flex h-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-dashed border-border-default px-3 text-caption font-bold text-brand-green transition-colors hover:bg-leaf-soft">+{toFa(Math.max(0, (fabrics?.length ?? 0) - 4))}</button>
                          <span className="hidden min-w-0 truncate text-caption font-semibold text-text-secondary sm:inline">{fabrics.find((f) => f.id === fabricFor(p))?.name}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant={i === 0 ? 'primary' : 'secondary'} size="lg" className="grow @2xl:grow-0" onClick={(e) => { e.stopPropagation(); choose(p, true) }}>
                          <Wand2 data-icon="inline-start" aria-hidden /> ببین در اتاق من
                        </Button>
                        <Button variant="ghost" size="lg" className="text-text-secondary" onClick={(e) => { e.stopPropagation(); choose(p, false) }}>
                          پارچه و جزئیات
                        </Button>
                        <button
                          type="button"
                          aria-pressed={inCompare}
                          onClick={(e) => { e.stopPropagation(); toggleCompare(p.id) }}
                          className={cn('ms-auto inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-caption font-semibold transition-colors', inCompare ? 'border-brand-green bg-leaf-soft text-brand-green' : 'border-border-soft text-text-secondary hover:border-border-default')}
                        >
                          <Columns2 className="size-3.5" aria-hidden /> {inCompare ? 'در مقایسه' : 'مقایسه'}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>

          {products && fabrics && products.length > 0 && (
            <section data-anim="block" aria-label="همهٔ مدل‌ها و پارچه‌ها" className="flex flex-col gap-4">
              <h2 className="text-h3 font-bold">بیشتر ببینید</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <button type="button" onClick={() => openBrowser('sofas')} className="group flex cursor-pointer items-center gap-4 rounded-[24px] border border-border-soft bg-surface p-3 text-start outline-none transition-[border-color,box-shadow] hover:border-brand-green/40 hover:shadow-[0_20px_40px_-30px_rgba(25,28,24,0.4)] focus-visible:ring-2 focus-visible:ring-brand-green">
                  <span className="bg-stage grid size-20 shrink-0 grid-cols-2 gap-1 overflow-hidden rounded-2xl p-1">
                    {products.slice(0, 4).map((x) => <ProductImage key={x.id} src={productCover(x)} className="size-full rounded-md object-contain mix-blend-multiply" />)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-body-lg font-bold">همهٔ مبل‌ها</span>
                    <span className="text-caption text-text-muted">{toFa(products.length)} مدل · جستجو و فیلتر</span>
                  </span>
                  <ArrowLeft className="size-5 shrink-0 text-text-secondary transition-transform group-hover:-translate-x-0.5" aria-hidden />
                </button>
                <button type="button" onClick={() => openBrowser('fabrics')} className="group flex cursor-pointer items-center gap-4 rounded-[24px] border border-border-soft bg-surface p-3 text-start outline-none transition-[border-color,box-shadow] hover:border-brand-green/40 hover:shadow-[0_20px_40px_-30px_rgba(25,28,24,0.4)] focus-visible:ring-2 focus-visible:ring-brand-green">
                  <span className="grid size-20 shrink-0 grid-cols-2 gap-1 overflow-hidden rounded-2xl">
                    {fabrics.slice(0, 4).map((x) => <span key={x.id} className="block size-full rounded-md bg-cover bg-center" style={{ backgroundColor: x.hex, backgroundImage: fabricThumb(x) ? `url(${fabricThumb(x)})` : undefined }} />)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-body-lg font-bold">همهٔ پارچه‌ها</span>
                    <span className="text-caption text-text-muted">{toFa(fabrics.length)} پارچه{collections.length > 0 ? ` در ${toFa(collections.length)} کلکسیون` : ''}</span>
                  </span>
                  <ArrowLeft className="size-5 shrink-0 text-text-secondary transition-transform group-hover:-translate-x-0.5" aria-hidden />
                </button>
              </div>
            </section>
          )}
        </div>

        <aside data-anim="aside" className="flex flex-col gap-4 xl:sticky xl:top-24 xl:self-start">
          <div className="hidden flex-col gap-5 rounded-[28px] border border-border-soft bg-surface p-5 xl:flex">
            <div className="flex flex-col gap-1">
              <p className="text-label font-semibold text-[#8a6d3f]">پارچه برای {focus?.product.name ?? 'مبل شما'}</p>
              <h2 className="text-h3 font-bold">چه پارچه‌ای بپوشانیم؟</h2>
              <p className="text-caption text-text-muted">بر اساس {usedSignals(profile).join('، ')}</p>
            </div>

            <div className="flex flex-col gap-1.5">
              {fabricPicks === null
                ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-[72px] w-full rounded-2xl" />)
                : fabricPicks.map(({ fabric: f, reason }, i) => {
                    const current = chosenFabric[focus!.product.id] ?? fabricPicks[0].fabric.id
                    const on = f.id === current
                    return (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={on}
                        onClick={(e) => { setChosenFabric((c) => ({ ...c, [focus!.product.id]: f.id })); popOnce(e.currentTarget) }}
                        className={cn('flex w-full cursor-pointer items-center gap-3 rounded-2xl border p-2 text-start transition-colors', on ? 'border-brand-green/50 bg-leaf-soft' : 'border-transparent hover:bg-surface-soft')}
                      >
                        <span className="size-14 shrink-0 rounded-xl shadow-[0_0_0_1px_var(--color-border-soft)]" style={fabricSwatchStyle(f)} aria-hidden />
                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="flex items-center gap-2 truncate text-body font-bold">{f.name}{i === 0 && <span className="rounded-full bg-[#FBF6EC] px-2 py-0.5 text-[11px] font-bold text-[#8a6d3f]">پیشنهاد اول</span>}</span>
                          <span className="text-caption leading-relaxed text-text-muted">{reason}</span>
                        </span>
                        {on && <Check className="size-4 shrink-0 text-brand-green" aria-hidden />}
                      </button>
                    )
                  })}
            </div>
            <Button variant="secondary" className="w-full" onClick={() => openBrowser('fabrics')}>همهٔ پارچه‌ها</Button>

            <div className="flex flex-col gap-2 border-t border-border-soft pt-5">
              <Button variant="primary" size="lg" className="w-full" onClick={() => focus && choose(focus.product, true)} disabled={!focus}>
                <Wand2 aria-hidden /> ببین {focus?.product.name ?? 'مبل'} در اتاق من
              </Button>
              <QuotaNote />
            </div>
          </div>

          <div className="relative isolate overflow-hidden rounded-[28px]">
            <img src="/images/start/mood-lounger.webp" alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover" />
            <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/45 to-black/20" />
            <form onSubmit={submitRequest} className="flex flex-col gap-3 p-5 text-white">
              <h3 className="flex items-center gap-2 text-body-lg font-bold"><Sofa className="size-[18px]" aria-hidden /> مدل دیگری در ذهن دارید؟</h3>
              <p className="text-caption text-white/80">توصیفش کنید تا در استودیو امتحانش کنیم.</p>
              <div className="flex items-center gap-2 rounded-full bg-surface/95 ps-4 text-text-primary shadow-xs">
                <input
                  value={request}
                  onChange={(e) => setRequest(e.target.value)}
                  placeholder="مثلاً: مبل مخمل طوسی"
                  aria-label="توصیف مبل دلخواه"
                  className="h-12 min-w-0 flex-1 bg-transparent text-body placeholder:text-text-muted"
                />
                <Button type="submit" variant="ghost" size="icon" aria-label="ارسال توصیف" className="me-1 rounded-full text-brand-green">
                  <Sparkles aria-hidden />
                </Button>
              </div>
            </form>
          </div>
        </aside>
      </div>

      <ActionBar className="xl:hidden">
        <Button variant="primary" size="lg" className="w-full" onClick={() => focus && choose(focus.product, true)} disabled={!focus}>
          <Wand2 aria-hidden /> ببین {focus?.product.name ?? 'مبل'} در اتاق من
        </Button>
        <QuotaNote />
      </ActionBar>

      {compare.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(var(--action-bar-h,0px)+1rem)] z-40 mx-auto w-fit px-4 xl:bottom-6">
          <div className="glass flex items-center gap-3 rounded-full py-2 pe-2 ps-3 shadow-[0_24px_50px_-24px_rgba(25,28,24,0.5)]">
            <span className="flex -space-x-3 rtl:space-x-reverse">
              {compared.map(({ product: p }) => (
                <span key={p.id} className="bg-stage flex size-10 items-center justify-center overflow-hidden rounded-full ring-2 ring-surface"><ProductImage src={productCover(p)} className="size-full object-contain p-0.5 mix-blend-multiply" /></span>
              ))}
            </span>
            <span className="text-label font-semibold">{compare.length === 2 ? 'دو مبل آمادهٔ مقایسه' : 'یک مبل دیگر انتخاب کنید'}</span>
            <Button size="sm" className="rounded-full" disabled={compare.length < 2} onClick={() => setCompareOpen(true)}>
              <Columns2 aria-hidden /> مقایسه
            </Button>
            <button type="button" aria-label="پاک کردن مقایسه" onClick={() => setCompare([])} className="flex size-8 cursor-pointer items-center justify-center rounded-full text-text-muted hover:bg-surface-soft">×</button>
          </div>
        </div>
      )}

      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent dir="rtl" className="max-w-[min(96vw,820px)] gap-5 sm:max-w-[min(96vw,820px)]">
          <DialogTitle className="text-h3">مقایسهٔ دو مبل</DialogTitle>
          <DialogDescription className="sr-only">ویژگی‌های دو مبل انتخاب‌شده کنار هم</DialogDescription>
          <div className="grid grid-cols-2 gap-4">
            {compared.map(({ product: p, reasons }) => (
              <div key={p.id} className="flex flex-col gap-3">
                <ProductImage src={productCover(p)} alt={`مبل ${p.name}`} className="aspect-[4/3] w-full rounded-lg" />
                <h3 className="text-h3 font-bold">{p.name}</h3>
                <dl className="flex flex-col gap-2 text-label">
                  <div className="flex justify-between gap-3 border-b border-border-soft pb-2"><dt className="text-text-muted">ظرفیت</dt><dd className="font-semibold">{p.seats || '—'}</dd></div>
                  <div className="flex justify-between gap-3 border-b border-border-soft pb-2"><dt className="text-text-muted">اندازه</dt><dd className="font-semibold">{formatSize(p) ? `${formatSize(p)} سانتی‌متر` : '—'}</dd></div>
                  <div className="flex justify-between gap-3 border-b border-border-soft pb-2"><dt className="text-text-muted">مجموعه</dt><dd className="font-semibold">{p.collection}</dd></div>
                  <div className="flex flex-col gap-1"><dt className="text-text-muted">مناسب شما چون</dt>{(reasons.length ? reasons : ['از پرفروش‌های یاپراک است']).map((r) => <dd key={r} className="leading-relaxed text-text-secondary">• {r}</dd>)}</div>
                </dl>
                <Button variant="secondary" onClick={() => { setCompareOpen(false); choose(p, true) }}>
                  <Wand2 data-icon="inline-start" aria-hidden /> ببین در اتاق من
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {browse.tab && bsel && (
        <CatalogBrowser
          open
          tab={browse.tab}
          onTabChange={browse.setTab}
          onClose={browse.close}
          products={products}
          fabrics={fabrics}
          collections={collections}
          categories={categories}
          profile={profile}
          productId={bsel.productId}
          fabricId={bsel.fabricId}
          onSelectProduct={pickInBrowser.product}
          onSelectFabric={pickInBrowser.fabric}
          primaryLabel="ببین در اتاق من"
          onPrimary={pickInBrowser.build}
          initialCollectionId={browseCollection}
        />
      )}

      <ProfileRefine open={refineOpen} onOpenChange={setRefineOpen} />
    </CustomerShell>
  )
}
