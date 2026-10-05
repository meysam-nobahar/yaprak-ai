import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Grid2x2, Heart, Layers, Maximize2, Palette, Ruler, Sofa, Sparkles, Users } from 'lucide-react'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { PageHeading } from '@/components/Layout/PageHeading'
import { Button, Caption } from '@/components/Common'
import { Card } from '@/components/ui/card'
import { ChoiceChips } from '@/components/Customer/ChoiceChips'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { catalogService } from '@/services/catalog.service'
import { useProjectStore } from '@/store/project.store'
import { gsap, popOnce, prefersReducedMotion, useGSAP } from '@/lib/motion'
import type { Fabric, Product } from '@/types/models'
import type { StyleKey } from '@/types/journey'
import { toFa } from '@/utils/format'
import { ProductImage } from '@/components/Common/ProductImage'
import { fabricSwatchStyle, formatSize, productCover } from '@/lib/catalog'
import { cn } from '@/lib/utils'

type Filter = StyleKey | 'all'

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'همه' },
  { value: 'modern', label: 'مدرن' },
  { value: 'classic', label: 'کلاسیک' },
  { value: 'minimal', label: 'مینیمال' },
  { value: 'rustic', label: 'روستیک' },
]

const STYLE_LABEL: Record<string, string> = {
  minimal: 'مینیمال', modern: 'مدرن', classic: 'کلاسیک', scandinavian: 'اسکاندیناوی', japandi: 'ژاپندی', rustic: 'روستیک',
}
const COLOR_LABEL: Record<string, string> = { light: 'روشن', dark: 'تیره', neutral: 'خنثی', warm: 'گرم' }
const ROOM_LABEL: Record<string, string> = { 'living-room': 'اتاق نشیمن', bedroom: 'اتاق خواب', office: 'دفتر کار', 'dining-room': 'پذیرایی' }

export function RecommendationsPage() {
  const navigate = useNavigate()
  const profile = useProjectStore((s) => s.profile)
  const selectProduct = useProjectStore((s) => s.selectProduct)
  const selectFabric = useProjectStore((s) => s.selectFabric)
  const fabricId = useProjectStore((s) => s.fabricId)
  const setNotes = useProjectStore((s) => s.setNotes)

  const [filter, setFilter] = useState<Filter>('all')
  const [products, setProducts] = useState<Product[] | null>(null)
  const [palette, setPalette] = useState<Fabric[] | null>(null)
  const [swatches, setSwatches] = useState<Fabric[]>([])
  const [favorites, setFavorites] = useState<string[]>([])
  const [request, setRequest] = useState('')
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    setProducts(null)
    catalogService.getRecommendedProducts(filter).then((p) => live && setProducts(p))
    return () => { live = false }
  }, [filter])

  useEffect(() => {
    catalogService.getRecommendedFabrics().then(setPalette)
    catalogService.getFabrics().then((f) => setSwatches(f.slice(0, 4)))
  }, [])

  useGSAP(
    () => {
      if (!products || prefersReducedMotion()) return
      gsap.from('[data-rec-card]', { autoAlpha: 0, y: 16, duration: 0.45, stagger: 0.08, ease: 'power3.out', clearProps: 'opacity,visibility,transform' })
    },
    { scope: listRef, dependencies: [products] }
  )

  const goStudio = (productId?: string) => {
    if (productId) selectProduct(productId)
    navigate('/studio')
  }

  const submitRequest = (e: FormEvent) => {
    e.preventDefault()
    if (request.trim()) setNotes(request.trim())
    navigate('/studio')
  }

  const summary = [
    { icon: Maximize2, label: 'ابعاد اتاق', value: profile.dimensions.length > 0 && profile.dimensions.width > 0 ? `${toFa(profile.dimensions.length)} × ${toFa(profile.dimensions.width)} متر` : '—' },
    { icon: Grid2x2, label: 'سبک', value: STYLE_LABEL[profile.stylePreference] },
    { icon: Palette, label: 'رنگ غالب', value: profile.colorPreferences.map((c) => COLOR_LABEL[c]).join(' و ') || '—' },
    { icon: Layers, label: 'کاربری', value: profile.hasChild || profile.hasPet ? 'نشیمن خانوادگی' : 'نشیمن' },
  ]

  return (
    <CustomerShell step={3}>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_440px] xl:gap-8">
        <div className="flex min-w-0 flex-col gap-5">
          <PageHeading
            eyebrow="مرحله‌ی ۳ از ۴"
            title="سه مبل مناسب اتاق شما"
            description="بر اساس ابعاد، سبک و رنگ‌های اتاق شما انتخاب شده‌اند."
          />

          <div data-anim="block" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {summary.map((s) => (
              <Card key={s.label} className="flex-row items-center justify-between gap-3 p-3 sm:p-4">
                <div className="flex min-w-0 flex-col gap-1">
                  <Caption>{s.label}</Caption>
                  <p className="truncate text-label font-bold">{s.value}</p>
                </div>
                <s.icon className="size-5 shrink-0 text-warning" strokeWidth={1.6} aria-hidden />
              </Card>
            ))}
          </div>

          <div data-anim="block" className="-mx-4 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:overflow-visible sm:px-0">
            <ChoiceChips mode="single" label="فیلتر سبک" size="default" value={filter} onChange={setFilter} options={FILTERS} className="w-max flex-nowrap sm:w-full sm:flex-wrap" />
          </div>

          <div ref={listRef} className="flex flex-col gap-4" aria-live="polite">
            {products === null &&
              Array.from({ length: 3 }, (_, i) => (
                <Card key={i} className="grid gap-4 p-3 @xl:grid-cols-2">
                  <Skeleton className="h-52 rounded-lg" />
                  <div className="flex flex-col gap-3 p-2"><Skeleton className="h-6 w-1/3" /><Skeleton className="h-4 w-1/4" /><Skeleton className="h-12 w-full" /><Skeleton className="h-11 w-36" /></div>
                </Card>
              ))}

            {products?.length === 0 && (
              <Card className="flex flex-col items-center gap-3 p-8 text-center">
                <p className="text-body-lg font-bold">برای این سبک مبلی پیدا نشد</p>
                <Caption>فیلتر «همه» را بزنید تا همه‌ی پیشنهادها را ببینید.</Caption>
                <Button variant="secondary" onClick={() => setFilter('all')}>نمایش همه</Button>
              </Card>
            )}

            {products?.map((p, i) => {
              const fav = favorites.includes(p.id)
              return (
                <div key={p.id} data-rec-card className="@container">
                  <Card className="grid gap-3 overflow-hidden p-3 @xl:grid-cols-2 @3xl:grid-cols-[110px_minmax(0,1fr)_minmax(0,1.05fr)] @3xl:gap-4">
                    <div className="order-3 hidden gap-3 @3xl:order-none @3xl:flex @3xl:flex-col">
                      {p.images?.slice(1, 3).map((src) => (
                        <img key={src} src={src} alt="" className="h-20 w-full rounded-sm object-cover" loading="lazy" />
                      ))}
                      <div className="flex flex-col gap-2">
                        <Caption className="text-[11px]">رنگ‌های پیشنهادی</Caption>
                        <div className="flex gap-1">
                          {swatches.map((f) => (
                            <span key={f.id} title={f.name} className="size-5 rounded-full border border-border" style={fabricSwatchStyle(f)} />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="order-2 flex min-w-0 flex-col justify-between gap-4 p-2 @xl:order-none">
                      <div className="flex flex-col gap-2">
                        {i === 0 && (
                          <Badge variant="secondary" className="w-fit gap-1 text-brand-green">
                            <Sparkles data-icon="inline-start" aria-hidden /> محبوب شما
                          </Badge>
                        )}
                        <h2 className="text-h2 font-bold">{p.name}</h2>
                        <span className="text-label text-text-muted"><bdi dir="ltr">{p.sku}</bdi></span>
                        <p className="text-body text-text-secondary">{p.description}</p>
                        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-text-secondary">
                          <span className="inline-flex items-center gap-1"><Users className="size-3.5" aria-hidden /> {p.seats}</span>
                          {formatSize(p) && <span className="inline-flex items-center gap-1"><Ruler className="size-3.5" aria-hidden /> {formatSize(p)} سانتی‌متر</span>}
                        </p>
                      </div>
                      <Button variant={i === 0 ? 'primary' : 'secondary'} className="w-full @xl:w-fit" onClick={() => goStudio(p.id)}>
                        انتخاب این مبل <ArrowLeft aria-hidden />
                      </Button>
                    </div>

                    <div className="relative order-1 overflow-hidden rounded-lg @xl:order-none">
                      <ProductImage src={productCover(p)} alt={`مبل ${p.name}`} className="aspect-[16/10] w-full @xl:aspect-auto @xl:h-full @xl:min-h-56" />
                      <button
                        type="button"
                        aria-label={fav ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}
                        aria-pressed={fav}
                        onClick={(e) => { setFavorites(fav ? favorites.filter((f) => f !== p.id) : [...favorites, p.id]); popOnce(e.currentTarget) }}
                        className="absolute start-3 top-3 flex size-11 items-center justify-center rounded-full bg-surface/90 shadow-xs"
                      >
                        <Heart className={cn('size-[18px]', fav && 'fill-error text-error')} aria-hidden />
                      </button>
                    </div>
                  </Card>
                </div>
              )
            })}
          </div>
        </div>

        <aside data-anim="aside" className="flex flex-col gap-4 xl:sticky xl:top-4 xl:self-start">
          <Card className="flex flex-col gap-4 p-4 sm:p-5">
            <div className="flex items-start gap-4">
              <Button variant="secondary" size="icon" aria-label="بازگشت به پرسش‌نامه" onClick={() => navigate('/profile')} className="hidden shrink-0 rounded-full xl:flex">
                <ArrowRight aria-hidden />
              </Button>
              <div className="flex flex-col gap-1">
                <p className="text-label font-semibold text-brand-green">پیشنهادهای مخصوص شما</p>
                <h2 className="text-h3 font-bold">برای {ROOM_LABEL[profile.type]}</h2>
                <p className="text-caption text-text-muted">رنگ‌ها بر اساس نور و سبک فضای شما چیده شده‌اند.</p>
              </div>
            </div>

            <div className="flex flex-col gap-1 rounded-lg border border-border-default p-3">
              <h3 className="mb-1 text-body-lg font-bold">پالت رنگی پیشنهادی</h3>
              {palette === null
                ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-16 w-full rounded-sm" />)
                : palette.map((f) => {
                    const active = f.id === fabricId
                    return (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={active}
                        onClick={(e) => { selectFabric(f.id); popOnce(e.currentTarget) }}
                        className={cn('flex w-full items-center gap-3 rounded-sm border p-2 text-start transition-colors', active ? 'border-brand-green bg-accent' : 'border-transparent hover:bg-surface-soft')}
                      >
                        <img src={f.texture} alt="" className="h-14 w-16 shrink-0 rounded-xs object-cover" loading="lazy" />
                        <span className="grid shrink-0 grid-cols-2 gap-1" aria-hidden>
                          {f.palette?.map((c) => <span key={c} className="size-3.5 rounded-full" style={{ backgroundColor: c }} />)}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="truncate text-body font-bold">{f.name}</span>
                          <span className="truncate text-caption text-text-muted">{f.tagline}</span>
                        </span>
                        <bdi dir="ltr" className="shrink-0 text-caption text-text-muted">{f.code}</bdi>
                      </button>
                    )
                  })}
              <Button variant="secondary" className="mt-2 w-full" onClick={() => navigate('/studio')}>
                <Grid2x2 data-icon="inline-start" aria-hidden /> مشاهده‌ی همه‌ی رنگ‌ها
              </Button>
            </div>

            <ActionBar>
              <Button variant="primary" size="lg" className="w-full" onClick={() => goStudio()}>
                ادامه به استودیو <ArrowLeft aria-hidden />
              </Button>
            </ActionBar>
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
    </CustomerShell>
  )
}
