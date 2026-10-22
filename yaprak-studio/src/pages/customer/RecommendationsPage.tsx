import { QuotaNote } from '@/components/Customer/QuotaNote'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Columns2, Heart, Ruler, SlidersHorizontal, Sofa, Sparkles, Users, Wand2 } from 'lucide-react'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { PageHeading } from '@/components/Layout/PageHeading'
import { ProfileRefine } from '@/components/Customer/ProfileRefine'
import { Button, Caption } from '@/components/Common'
import { ProductImage } from '@/components/Common/ProductImage'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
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
  const [bsel, setBsel] = useState<{ productId: string; fabricId: string } | null>(null)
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

  // opened by a link or a reload: start from the same place
  useEffect(() => {
    if (browse.tab && !bsel && products && fabrics && products.length > 0) {
      const prod = focus?.product ?? products[0]!
      setBsel({ productId: prod.id, fabricId: fabricFor(prod) ?? fabrics[0]?.id ?? '' })
    }
  })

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
  const compared = compare.map((id) => picks?.find((p) => p.product.id === id)).filter((p): p is NonNullable<typeof p> => Boolean(p))

  return (
    <CustomerShell step={3}>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_420px] xl:gap-8">
        <div className="flex min-w-0 flex-col gap-5">
          <PageHeading
            eyebrow="مرحله‌ی ۳ از ۴"
            title="سه مبل مناسب شما"
            description={`${kindName ? `${kindName}، ` : ''}برای ${ROOM_LABEL[profile.type]} با حال‌وهوای ${STYLE_LABEL[profile.stylePreference]}. زیر هر مبل نوشته‌ایم چرا انتخابش کردیم.`}
          />

          {kinds.length > 1 && (
            <div data-anim="block" className="-mx-4 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:overflow-visible sm:px-0">
              <ChoiceChips mode="single" label="نوع مبل" size="default" value={profile.categoryId ?? ''} onChange={(v) => patch({ categoryId: v || undefined })} options={[{ value: '', label: 'همه' }, ...kinds.map((c) => ({ value: c.id, label: c.name }))]} className="w-max flex-nowrap sm:w-full sm:flex-wrap" />
            </div>
          )}

          {kindFallback && (
            <p role="status" className="rounded-lg bg-warning/10 p-3 text-label text-text-secondary">فعلاً مدلی در «{kindName}» نداریم؛ این‌ها از بین بقیهٔ مدل‌ها برای شما انتخاب شده‌اند.</p>
          )}

          <button
            type="button"
            data-anim="block"
            onClick={() => setRefineOpen(true)}
            className="group flex cursor-pointer items-center gap-4 rounded-xl border border-border-soft bg-surface p-4 text-start transition-colors hover:border-brand-green/40 hover:bg-accent/40"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-brand-green"><SlidersHorizontal className="size-5" aria-hidden /></span>
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="text-body-lg font-bold">پیشنهادها را شخصی‌تر کنید</span>
              <span className="flex items-center gap-3">
                <span className="h-1 flex-1 rounded-full bg-border-soft" aria-hidden><span className="block h-1 rounded-full bg-brand-green-secondary transition-[width] duration-500" style={{ width: `${(refined / REFINE_KEYS.length) * 100}%` }} /></span>
                <span className="shrink-0 text-caption text-text-muted">{toFa(refined)} از {toFa(REFINE_KEYS.length)}</span>
              </span>
            </span>
            <ArrowLeft className="size-5 shrink-0 text-text-secondary transition-transform group-hover:-translate-x-0.5" aria-hidden />
          </button>

          <div ref={listRef} className="flex flex-col gap-4" aria-live="polite">
            {picks === null &&
              Array.from({ length: 3 }, (_, i) => (
                <Card key={i} className="grid gap-4 p-3 @xl:grid-cols-2">
                  <Skeleton className="h-52 rounded-lg" />
                  <div className="flex flex-col gap-3 p-2"><Skeleton className="h-6 w-1/3" /><Skeleton className="h-4 w-1/4" /><Skeleton className="h-12 w-full" /><Skeleton className="h-11 w-36" /></div>
                </Card>
              ))}

            {picks?.length === 0 && (
              <Card className="flex flex-col items-center gap-3 p-8 text-center">
                <p className="text-body-lg font-bold">فعلاً مبلی برای نمایش نداریم</p>
                <Button variant="secondary" onClick={() => navigate('/studio')}>رفتن به استودیو</Button>
              </Card>
            )}

            {picks?.map(({ product: p, reasons }, i) => {
              const fav = favorites.includes(p.id)
              const inCompare = compare.includes(p.id)
              const active = (focus?.product.id ?? '') === p.id
              return (
                <div key={p.id} data-rec-card className="@container">
                  <Card className={cn('grid grid-cols-1 gap-3 overflow-hidden p-3 transition-shadow @xl:grid-cols-2', active ? 'ring-2 ring-brand-green/40' : '')} onClick={() => setFocusId(p.id)}>
                    <div className="relative order-1 overflow-hidden rounded-lg @xl:order-2">
                      <div className="bg-[linear-gradient(135deg,#f4f0e6,#e6dfce)]">
                        <ProductImage src={productCover(p)} alt={`مبل ${p.name}`} className="aspect-[16/9] w-full object-contain p-3 mix-blend-multiply @xl:aspect-auto @xl:h-full @xl:min-h-56" />
                      </div>
                      <button
                        type="button"
                        aria-label={fav ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}
                        aria-pressed={fav}
                        onClick={(e) => { e.stopPropagation(); setFavorites(fav ? favorites.filter((f) => f !== p.id) : [...favorites, p.id]); popOnce(e.currentTarget) }}
                        className="absolute start-3 top-3 flex size-11 cursor-pointer items-center justify-center rounded-full bg-surface/90 shadow-xs"
                      >
                        <Heart className={cn('size-[18px]', fav && 'fill-error text-error')} aria-hidden />
                      </button>
                    </div>

                    <div className="order-2 flex min-w-0 flex-col justify-between gap-4 p-2 @xl:order-1">
                      <div className="flex flex-col gap-3">
                        {i === 0 && (
                          <Badge variant="secondary" className="sheen sheen-loop w-fit gap-1 text-brand-green">
                            <Sparkles data-icon="inline-start" aria-hidden /> بهترین انتخاب برای شما
                          </Badge>
                        )}
                        <div className="flex flex-col gap-1">
                          <h2 className="text-h2 font-bold">{p.name}</h2>
                          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-text-secondary">
                            <bdi dir="ltr" className="text-text-muted">{p.sku}</bdi>
                            {p.seats && <span className="inline-flex items-center gap-1"><Users className="size-3.5" aria-hidden /> {p.seats}</span>}
                            {formatSize(p) && <span className="inline-flex items-center gap-1"><Ruler className="size-3.5" aria-hidden /> {formatSize(p)} سانتی‌متر</span>}
                          </p>
                        </div>
                        <div className="flex flex-col gap-2 rounded-lg bg-surface-soft p-3">
                          <p className="text-caption font-bold text-brand-green">چرا این مبل؟</p>
                          <ul className="flex flex-col gap-1.5">
                            {(reasons.length ? reasons : ['از پرفروش‌ترین مدل‌های یاپراک است']).map((r, ri) => (
                              <li key={r} className={cn('items-start gap-2 text-label leading-relaxed text-text-secondary', ri >= 2 ? 'hidden sm:flex' : 'flex')}>
                                <Check className="mt-0.5 size-3.5 shrink-0 text-brand-green" aria-hidden /> {r}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                      {fabrics && (
                        <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                          <span className="text-caption text-text-muted">پارچه</span>
                          <div className="flex items-center gap-2" role="radiogroup" aria-label={`پارچه‌ی ${p.name}`}>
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
                                  className={cn('size-8 cursor-pointer rounded-full border-2 transition-[box-shadow,border-color]', on ? 'border-brand-green shadow-[0_0_0_2px_rgba(31,61,46,0.2)]' : 'border-border-soft')}
                                  style={fabricSwatchStyle(f)}
                                />
                              )
                            })}
                          </div>
                          <button type="button" aria-label="پارچه‌های بیشتر" title="پارچه‌های بیشتر" onClick={(e) => { e.stopPropagation(); openBrowser('fabrics', { productId: p.id }) }} className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-dashed border-border-default text-caption font-bold text-brand-green transition-colors hover:bg-accent">+{toFa(Math.max(0, (fabrics?.length ?? 0) - 4))}</button>
                          <span className="hidden truncate text-caption font-semibold text-text-secondary sm:inline">{fabrics.find((f) => f.id === fabricFor(p))?.name}</span>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant={i === 0 ? 'primary' : 'secondary'} className="grow @xl:grow-0" onClick={(e) => { e.stopPropagation(); choose(p, true) }}>
                          <Wand2 data-icon="inline-start" aria-hidden /> ببین در اتاق من
                        </Button>
                        <Button variant="ghost" className="text-text-secondary" onClick={(e) => { e.stopPropagation(); choose(p, false) }}>
                          پارچه و جزئیات
                        </Button>
                        <label className="ms-auto flex cursor-pointer items-center gap-2 text-caption text-text-secondary" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" checked={inCompare} onChange={() => toggleCompare(p.id)} className="size-4 accent-[var(--color-brand-green)]" />
                          مقایسه
                        </label>
                      </div>
                    </div>
                  </Card>
                </div>
              )
            })}
          </div>

          {products && fabrics && products.length > 0 && (
            <section data-anim="block" aria-label="همهٔ مدل‌ها و پارچه‌ها" className="flex flex-col gap-3">
              <h2 className="text-body-lg font-bold tracking-tight">بیشتر ببینید</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <button type="button" onClick={() => openBrowser('sofas')} className="lift group flex cursor-pointer items-center gap-4 rounded-2xl border border-border-soft bg-surface p-3 text-start outline-none transition-colors hover:border-brand-green/40 focus-visible:ring-2 focus-visible:ring-brand-green">
                  <span className="grid size-20 shrink-0 grid-cols-2 gap-1 overflow-hidden rounded-xl bg-[linear-gradient(135deg,#f4f0e6,#e6dfce)] p-1">
                    {products.slice(0, 4).map((x) => <ProductImage key={x.id} src={productCover(x)} className="size-full rounded-md object-contain mix-blend-multiply" />)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-body-lg font-bold">همهٔ مبل‌ها</span>
                    <span className="text-caption text-text-muted">{toFa(products.length)} مدل · جستجو و فیلتر</span>
                  </span>
                  <ArrowLeft className="size-5 shrink-0 text-text-secondary transition-transform group-hover:-translate-x-0.5" aria-hidden />
                </button>
                <button type="button" onClick={() => openBrowser('fabrics')} className="lift group flex cursor-pointer items-center gap-4 rounded-2xl border border-border-soft bg-surface p-3 text-start outline-none transition-colors hover:border-brand-green/40 focus-visible:ring-2 focus-visible:ring-brand-green">
                  <span className="grid size-20 shrink-0 grid-cols-2 gap-1 overflow-hidden rounded-xl p-0">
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

        <aside data-anim="aside" className="flex flex-col gap-4 xl:sticky xl:top-4 xl:self-start">
          <Card className="hidden flex-col gap-4 p-4 sm:p-5 xl:flex">
            <div className="flex items-start gap-4">
              <Button variant="secondary" size="icon" aria-label="بازگشت" onClick={() => navigate('/taste')} className="hidden shrink-0 rounded-full xl:flex">
                <ArrowRight aria-hidden />
              </Button>
              <div className="flex flex-col gap-1">
                <p className="text-label font-semibold text-brand-green">پارچهٔ پیشنهادی برای {focus?.product.name ?? 'مبل شما'}</p>
                <h2 className="text-h3 font-bold">چه پارچه‌ای بپوشانیم؟</h2>
                <p className="text-caption text-text-muted">چیده‌شده بر اساس: {usedSignals(profile).join('، ')}.</p>
              </div>
            </div>

            <div className="flex flex-col gap-1 rounded-lg border border-border-default p-3">
              {fabricPicks === null
                ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-16 w-full rounded-sm" />)
                : fabricPicks.map(({ fabric: f, reason }, i) => {
                    const current = chosenFabric[focus!.product.id] ?? fabricPicks[0].fabric.id
                    const on = f.id === current
                    return (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={on}
                        onClick={(e) => { setChosenFabric((c) => ({ ...c, [focus!.product.id]: f.id })); popOnce(e.currentTarget) }}
                        className={cn('flex w-full cursor-pointer items-center gap-3 rounded-sm border p-2 text-start transition-colors', on ? 'border-brand-green bg-accent' : 'border-transparent hover:bg-surface-soft')}
                      >
                        <span className="h-14 w-16 shrink-0 rounded-xs border border-border-soft" style={fabricSwatchStyle(f)} aria-hidden />
                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="flex items-center gap-2 truncate text-body font-bold">{f.name}{i === 0 && <Badge variant="secondary" className="text-[11px] text-brand-green">پیشنهاد اول</Badge>}</span>
                          <span className="text-caption leading-relaxed text-text-muted">{reason}</span>
                        </span>
                      </button>
                    )
                  })}
              <Button variant="secondary" className="mt-2 w-full" onClick={() => openBrowser('fabrics')}>
                همهٔ پارچه‌ها را ببینم
              </Button>
            </div>

            <Button variant="primary" size="lg" className="w-full" onClick={() => focus && choose(focus.product, true)} disabled={!focus}>
              <Wand2 aria-hidden /> ببین در اتاق من
            </Button>
            <QuotaNote />
          </Card>

          <div className="relative overflow-hidden rounded-xl">
            <img src="/images/sample-warm.jpg" alt="" className="absolute inset-0 size-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-l from-surface/20 via-surface/70 to-surface/95" />
            <form onSubmit={submitRequest} className="relative flex flex-col gap-3 p-4 sm:p-5">
              <h3 className="flex items-center gap-2 text-body-lg font-bold"><Sofa className="size-[18px]" aria-hidden /> مدل دیگری در ذهن دارید؟</h3>
              <Caption className="text-text-secondary">مبل دلخواهتان را توصیف کنید تا در استودیو امتحانش کنیم.</Caption>
              <div className="flex items-center gap-2 rounded-sm bg-surface ps-4 shadow-xs">
                <input
                  value={request}
                  onChange={(e) => setRequest(e.target.value)}
                  placeholder="مثلاً: مبل با پارچه‌ی مخمل طوسی"
                  aria-label="توصیف مبل دلخواه"
                  className="h-12 min-w-0 flex-1 bg-transparent text-body placeholder:text-text-muted"
                />
                <Button type="submit" variant="ghost" size="icon" aria-label="ارسال توصیف" className="text-brand-green">
                  <Sparkles aria-hidden />
                </Button>
              </div>
            </form>
          </div>
        </aside>
      </div>

      <ActionBar className="xl:hidden">
        <div className="flex w-full flex-col gap-1.5">
          <Button variant="primary" size="lg" className="w-full" onClick={() => focus && choose(focus.product, true)} disabled={!focus}>
            <Wand2 aria-hidden /> ببین {focus?.product.name ?? 'مبل'} در اتاق من
          </Button>
          <QuotaNote />
        </div>
      </ActionBar>

      {compare.length === 2 && (
        <div className="fixed inset-x-0 bottom-[calc(var(--action-bar-h,0px)+0.75rem)] z-40 flex justify-center px-4 xl:bottom-6">
          <Button size="lg" className="shadow-lg" onClick={() => setCompareOpen(true)}>
            <Columns2 aria-hidden /> مقایسهٔ این دو مبل
          </Button>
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
