import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Download, FolderOpen, Headset, Layers, MessageCircle, Maximize2, Share2, SlidersHorizontal, Sparkles, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { GenerationOverlay } from '@/components/Customer/GenerationOverlay'
import { RefineDialog } from '@/components/Customer/RefineDialog'
import { BookingDialog } from '@/components/Customer/BookingDialog'
import { VisitCard } from '@/components/Customer/VisitCard'
import { Eyebrow } from '@/components/Start/Eyebrow'
import { OrderDetailsDialog } from '@/components/Customer/OrderDetailsDialog'
import { ProfileRefine } from '@/components/Customer/ProfileRefine'
import type { RefineDraft } from '@/components/Customer/RefineDialog'
import { CompareSlider } from '@/components/Common/CompareSlider'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { chatService } from '@/services/chat.service'
import { useChatDock } from '@/store/chatDock.store'
import { API_ENABLED } from '@/lib/api'
import { useGenerate } from '@/hooks/useGenerate'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { catalogService } from '@/services/catalog.service'
import { projectService } from '@/services/project.service'
import { gsap, prefersReducedMotion, useGSAP } from '@/lib/motion'
import { countRefined, REFINE_KEYS, useProjectStore } from '@/store/project.store'
import { fabricSwatchStyle, formatSize, productCover } from '@/lib/catalog'
import { pickFabrics, pickProducts } from '@/lib/recommend'
import { ProductImage } from '@/components/Common/ProductImage'
import type { Fabric, Product } from '@/types/models'
import type { GenerationResult } from '@/types/journey'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

type CompareWith = 'previous' | 'original'

const ASK = ['کدام پارچه برای من بهتر است؟', 'قیمت و زمان تحویل چقدر است؟', 'مبل در اتاق من جا می‌شود؟']

export function ResultPage() {
  const { photo, results, versionCount } = useProjectStore()
  const isDesktop = useIsDesktop()

  const ordered = useMemo(() => [...results].sort((a, b) => a.versionNumber - b.versionNumber), [results])
  const latest = ordered.at(-1)

  const [products, setProducts] = useState<Product[] | null>(null)
  const [fabrics, setFabrics] = useState<Fabric[] | null>(null)
  const [active, setActive] = useState<number>(latest?.versionNumber ?? 1)
  const [compareOn, setCompareOn] = useState(false)
  const [compareWith, setCompareWith] = useState<CompareWith>('previous')
  const [fullscreen, setFullscreen] = useState(false)
  const [refineOpen, setRefineOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [consulting, setConsulting] = useState(false)
  const [consulted, setConsulted] = useState(false)
  const [orderOpen, setOrderOpen] = useState(false)
  const [bookingOpen, setBookingOpen] = useState(false)
  const [personalizeOpen, setPersonalizeOpen] = useState(false)
  const [measured, setMeasured] = useState(16 / 10)
  const stage = useRef<HTMLDivElement>(null)

  useEffect(() => {
    catalogService.getProducts().then(setProducts)
    catalogService.getFabrics().then(setFabrics)
  }, [])

  const current = ordered.find((r) => r.versionNumber === active) ?? latest
  const index = current ? ordered.indexOf(current) : -1
  const previous = index > 0 ? ordered[index - 1] : undefined
  const originalUrl = current?.beforeUrl ?? photo?.uploadUrl ?? photo?.url ?? '/images/room-original.jpg'

  const productOf = (r?: GenerationResult) => products?.find((p) => p.id === r?.productId)
  const fabricOf = (r?: GenerationResult) => fabrics?.find((f) => f.id === r?.fabricId)
  // The name saved with the version wins; the catalog fills in when an older saved version has none; never a bare dash.
  const productName = (r?: GenerationResult) => r?.productName ?? productOf(r)?.name ?? (products ? 'مبل' : '…')
  const fabricName = (r?: GenerationResult) => r?.fabricName ?? fabricOf(r)?.name ?? (fabrics ? 'پارچه' : '…')
  const product = productOf(current)
  const fabric = fabricOf(current)

  // What "before" means: the version we came from (after an edit) or the customer's own photo.
  const hasPrevious = Boolean(previous)
  const effectiveWith: CompareWith = compareWith === 'previous' && !hasPrevious ? 'original' : compareWith
  const beforeUrl = effectiveWith === 'previous' && previous ? previous.imageUrl : originalUrl
  const beforeLabel = effectiveWith === 'previous' && previous ? `نسخهٔ ${toFa(previous.versionNumber)}` : 'عکس اصلی'
  const afterLabel = current ? `نسخهٔ ${toFa(current.versionNumber)}` : 'بعد'

  const { run, building, progress } = useGenerate((result) => {
    setActive(result.versionNumber)
    // After an edit the useful picture is "what changed": new version against the one before it.
    setCompareWith('previous')
    setCompareOn(true)
    toast.success(`نسخهٔ ${toFa(result.versionNumber)} آماده شد`, { description: 'با کلید «قبل و بعد» می‌توانید با نسخهٔ قبلی مقایسه کنید.' })
  })

  // Match the frame to the picture so nothing is cropped on either side of the comparison.
  useEffect(() => {
    if (!current) return
    const img = new Image()
    img.onload = () => img.naturalWidth && img.naturalHeight && setMeasured(img.naturalWidth / img.naturalHeight)
    img.src = current.imageUrl
  }, [current])

  // The result is revealed with a wipe when the picture changes, then labels land.
  useGSAP(
    () => {
      if (prefersReducedMotion() || !stage.current?.querySelector('[data-reveal="img"]')) return
      const img = stage.current.querySelector<HTMLElement>('[data-reveal="img"]')
      // a page opened in a background tab never gets animation frames: skip the wipe there, and always uncover after 1.6 s
      if (document.visibilityState !== 'visible') return
      gsap.fromTo(img, { clipPath: 'inset(0 50% 0 50%)', scale: 1.06 }, { clipPath: 'inset(0 0% 0 0%)', scale: 1, duration: 1.3, ease: 'expo.inOut', clearProps: 'clipPath,transform', delay: 0.1 })
      const failsafe = window.setTimeout(() => { gsap.killTweensOf(img); gsap.set(img, { clearProps: 'clipPath' }) }, 1600)
      return () => window.clearTimeout(failsafe)
    },
    { scope: stage, dependencies: [current?.versionNumber] }
  )

  const base: RefineDraft = { productId: current?.productId ?? '', fabricId: current?.fabricId ?? '', notes: current?.notes ?? '' }

  const refine = async (draft: RefineDraft) => {
    setRefineOpen(false)
    const { selectProduct, selectFabric, setNotes } = useProjectStore.getState()
    selectProduct(draft.productId)
    selectFabric(draft.fabricId)
    setNotes(draft.notes)
    await run(draft)
  }

  const save = async () => {
    setSaving(true)
    await projectService.saveProject(useProjectStore.getState().title)
    setSaving(false)
    toast.success('در پروژه‌ها ذخیره شد')
  }

  const requestConsult = async (brief?: string) => {
    setConsulting(true)
    // with a server this opens a real ticket the team sees in its inbox; the answer arrives in the chat
    try {
      if (API_ENABLED) await chatService.requestHuman(brief)
      else await projectService.requestConsultation(useProjectStore.getState().title)
    } catch (e) {
      setConsulting(false)
      return void toast.error('درخواست ثبت نشد', { description: e instanceof Error ? e.message : undefined })
    }
    setConsulting(false)
    setOrderOpen(false)
    setConsulted(true)
    toast.success('درخواست مشاوره ثبت شد', { description: API_ENABLED ? 'پاسخ کارشناس را در گفتگو می‌بینید.' : 'مشاور یاپراک به‌زودی با شما تماس می‌گیرد.' })
    if (API_ENABLED) useChatDock.getState().setOpen(true)
  }

  /** Sends the picture to a partner or friend: the phone's share sheet when it can carry the image, WhatsApp otherwise. */
  const share = async () => {
    if (!current) return
    const text = `نظرت دربارهٔ ${product?.name ? `مبل ${product.name}` : 'این مبل'} در اتاق ما چیه؟ (پیش‌نمایش یاپراک)`
    try {
      const blob = await (await fetch(current.imageUrl)).blob()
      const file = new File([blob], `yaprak-v${current.versionNumber}.jpg`, { type: blob.type || 'image/jpeg' })
      if (navigator.canShare?.({ files: [file] })) return void (await navigator.share({ files: [file], text }))
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return
    }
    const link = new URL(current.imageUrl, window.location.href).href
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}
${link}`)}`, '_blank', 'noopener')
  }

  const profile = useProjectStore((s) => s.profile)
  // other sofas that suit this customer, one tap from a new version
  const alternatives = useMemo(() => {
    if (!products || !fabrics || !current) return []
    return pickProducts(profile, products, 4).filter((a) => a.product.id !== current.productId).slice(0, 3).map((a) => ({ ...a, fabricId: pickFabrics(profile, fabrics, a.product.compatibleFabrics)[0]?.fabric.id }))
  }, [products, fabrics, current, profile])

  const tile = 'flex h-auto min-h-16 flex-col gap-1.5 rounded-2xl px-2 py-3 text-caption font-semibold lg:min-h-0 lg:flex-row lg:justify-start lg:gap-2 lg:px-3 lg:py-2.5 lg:text-label'
  const actionTiles = current && (
    <>
      <Button variant="outline" className={tile} onClick={save} disabled={saving}><FolderOpen aria-hidden /> {saving ? 'ذخیره…' : 'ذخیره'}</Button>
      <Button variant="outline" className={tile} onClick={share}><Share2 aria-hidden /> ارسال</Button>
      <Button variant="outline" className={tile} asChild><a href={current.imageUrl} download={`yaprak-v${current.versionNumber}.jpg`}><Download aria-hidden /> دانلود</a></Button>
      <Button variant="outline" className={tile} onClick={() => setOrderOpen(true)} disabled={consulting || consulted}><Headset aria-hidden /> {consulted ? 'ثبت شد' : 'مشاور'}</Button>
    </>
  )

  if (!current) return <Navigate to="/studio" replace />

  const showCompare = compareOn
  // the saved size gives the frame its final shape at once; older versions without it fall back to measuring
  const ratio = Math.min(2.2, Math.max(0.8, current.width && current.height ? current.width / current.height : measured))
  const frameStyle = { aspectRatio: String(ratio) }

  return (
    <CustomerShell step={4}>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-10">
        <div className="flex min-w-0 flex-col gap-6">
          <header data-anim="head" className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Eyebrow icon={Sparkles}>پیش‌نمایش اتاق شما</Eyebrow>
              <h1 className="text-[26px] font-bold leading-[1.45] sm:text-[32px]">
                {productName(current)} <span className="font-medium text-text-secondary">با پارچهٔ {fabricName(current)}</span>
              </h1>
              {/* the line fills in when the catalog arrives; its height is kept so nothing below jumps */}
              <p className="min-h-[1.6em] text-caption text-text-muted">
                {/* what the customer can use (seats and size, the fabric code they can ask for in the showroom), not the internal SKU */}
                {product && [product.seats, formatSize(product, 'wd') && `${formatSize(product, 'wd')} سانتی‌متر`].filter(Boolean).join(' · ')}
                {fabric && <>{product && (product.seats || formatSize(product, 'wd')) ? ' · ' : ''}کد پارچه <bdi dir="ltr">{fabric.code}</bdi></>}
              </p>
            </div>
            {ordered.length > 1 && <span className="inline-flex h-10 items-center rounded-full border border-border-soft bg-surface px-4 text-label font-bold">نسخهٔ {toFa(current.versionNumber)} از {toFa(ordered.length)}</span>}
          </header>

          <div ref={stage} key={current.versionNumber} className="relative overflow-hidden rounded-[28px] bg-[#1b1a16] shadow-[0_50px_90px_-50px_rgba(25,28,24,0.7)] ring-1 ring-border-soft">
            {showCompare ? (
              <CompareSlider data-reveal="img" before={beforeUrl} after={current.imageUrl} beforeLabel={beforeLabel} afterLabel={afterLabel} afterAlt="نتیجه‌ی ساخته‌شده" className="max-h-[72dvh]" style={frameStyle} />
            ) : (
              <img data-reveal="img" src={current.imageUrl} alt={`${product?.name ?? 'مبل'} در اتاق شما`} className="w-full max-h-[72dvh] object-cover" style={frameStyle} />
            )}

            <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
              <label htmlFor="compare-toggle" className="glass flex min-h-11 cursor-pointer items-center gap-3 rounded-full py-1.5 pe-3 ps-4">
                <span className="flex items-center gap-2 text-label font-bold">
                  <Layers className="size-4" aria-hidden /> قبل و بعد
                </span>
                <Switch id="compare-toggle" size="sm" checked={showCompare} onCheckedChange={setCompareOn} aria-label="نمایش قبل و بعد" />
              </label>
              <button type="button" aria-label="نمایش تمام‌صفحه" onClick={() => setFullscreen(true)} className="glass flex size-11 items-center justify-center rounded-full text-text-primary transition-colors hover:bg-surface">
                <Maximize2 className="size-[18px]" aria-hidden />
              </button>
            </div>
          </div>

          {showCompare && (
            <div className="flex flex-wrap items-center gap-3 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1">
              <span className="text-caption text-text-muted">مقایسه با</span>
              <ToggleGroup type="single" value={effectiveWith} onValueChange={(v) => v && setCompareWith(v as CompareWith)} variant="outline" size="sm" spacing={0} aria-label="مبنای مقایسه">
                <ToggleGroupItem value="previous" disabled={!hasPrevious} className="px-4">نسخهٔ قبلی</ToggleGroupItem>
                <ToggleGroupItem value="original" className="px-4">عکس اصلی</ToggleGroupItem>
              </ToggleGroup>
            </div>
          )}

          {ordered.length > 1 && (<section data-anim="block" aria-label="نسخه‌ها" className="flex flex-col gap-3">
            <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 scrollbar-none lg:mx-0 lg:px-0" role="group">
              {[...ordered].reverse().map((r) => {
                const on = r.versionNumber === current.versionNumber
                return (
                  <button
                    key={r.versionNumber}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setActive(r.versionNumber)}
                    className={cn('group w-36 shrink-0 overflow-hidden rounded-2xl bg-surface p-1 text-start transition-shadow', on ? 'shadow-[0_0_0_2px_var(--color-brand-green)]' : 'shadow-[0_0_0_1px_var(--color-border-soft)] hover:shadow-[0_0_0_1px_var(--color-border-default)]')}
                  >
                    <img src={r.imageUrl} alt="" className="h-20 w-full rounded-xl object-cover" loading="lazy" />
                    <span className="flex flex-col px-2 py-2 leading-snug">
                      <span className="text-caption font-bold">نسخهٔ {toFa(r.versionNumber)}</span>
                      <span className="truncate text-caption text-text-muted">{productName(r)} · {fabricName(r)}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>)}

          {/* while the catalog loads, a placeholder of the same size keeps the page from jumping */}
          {(!products || !fabrics) && (
            <div aria-hidden className="flex flex-col gap-3">
              <Skeleton className="h-7 w-56 rounded-full" />
              <div className="-mx-4 flex gap-3 overflow-hidden px-4 lg:mx-0 lg:px-0">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-[262px] w-64 shrink-0 rounded-[24px]" />)}</div>
            </div>
          )}
          {alternatives.length > 0 && (
            <section data-anim="block" aria-label="مبل‌های دیگر مناسب شما" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <h2 className="text-body-lg font-bold sm:text-h3">مبل‌های دیگری که به شما می‌آید</h2>
                <button type="button" onClick={() => setPersonalizeOpen(true)} className="flex min-h-11 cursor-pointer items-center gap-2 text-caption font-semibold text-brand-green hover:underline">
                  <SlidersHorizontal className="size-3.5" aria-hidden /> دقیق‌ترش کنید <span className="text-text-muted">{toFa(countRefined(profile))} از {toFa(REFINE_KEYS.length)}</span>
                </button>
              </div>
              <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 scrollbar-none lg:mx-0 lg:px-0">
                {alternatives.map(({ product: a, reasons, fabricId }) => (
                  <div key={a.id} className="flex w-64 shrink-0 flex-col overflow-hidden rounded-[24px] border border-border-soft bg-surface p-1.5">
                    <span className="bg-stage block overflow-hidden rounded-[18px]"><ProductImage src={productCover(a)} alt={`مبل ${a.name}`} className="h-32 w-full object-contain p-3 mix-blend-multiply" /></span>
                    <div className="flex flex-1 flex-col gap-3 p-3">
                      <div className="flex flex-col gap-1">
                        <p className="text-body font-bold">{a.name}</p>
                        <p className="text-caption leading-relaxed text-text-muted">{reasons[0] ?? 'از پرفروش‌های یاپراک'}</p>
                      </div>
                      <Button variant="secondary" className="mt-auto" disabled={building || !fabricId} onClick={() => fabricId && refine({ productId: a.id, fabricId, notes: current.notes })}>
                        <Wand2 data-icon="inline-start" aria-hidden /> امتحانش کن
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* the actions people look for, right under the picture: icon tiles on phones, a panel beside it on desktop */}
          <div data-anim="block" className="grid grid-cols-4 gap-2 lg:hidden">
            {actionTiles}
          </div>
          <div className="lg:hidden"><VisitCard sofaName={product?.name} onBook={API_ENABLED ? () => setBookingOpen(true) : undefined} /></div>
        </div>

        <aside data-anim="aside" className="hidden flex-col gap-4 lg:flex lg:sticky lg:top-24 lg:self-start">
          <Card className="flex flex-col gap-5 rounded-[28px] border-border-soft p-5">
            <div className="flex items-center gap-3">
              <span className="size-12 shrink-0 rounded-xl shadow-[0_0_0_1px_var(--color-border-soft)]" style={fabric ? fabricSwatchStyle(fabric) : { backgroundColor: current.fabricHex }} aria-hidden />
              <div className="flex min-w-0 flex-col">
                <h2 className="truncate text-body-lg font-bold">{productName(current)}</h2>
                <p className="truncate text-label text-text-secondary">پارچهٔ {fabricName(current)}</p>
              </div>
            </div>
            <Button size="lg" onClick={() => setRefineOpen(true)} disabled={building}><SlidersHorizontal aria-hidden /> ویرایش پیش‌نمایش</Button>
            <div className="grid grid-cols-2 gap-2">{actionTiles}</div>
            <div className="flex flex-col gap-3 border-t border-border-soft pt-4">
              <p className="flex items-center gap-2 text-label font-bold"><MessageCircle className="size-4 text-brand-green" aria-hidden /> از دستیار بپرسید</p>
              <div className="flex flex-wrap gap-2">
                {ASK.map((q) => (
                  <button key={q} type="button" onClick={() => useChatDock.getState().openWith(q)} className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-border-soft bg-surface px-3.5 text-caption font-semibold transition-colors hover:border-brand-green/40 hover:bg-leaf-soft">{q}</button>
                ))}
              </div>
              <Button variant="outline" onClick={() => useChatDock.getState().setOpen(true)}><MessageCircle data-icon="inline-start" aria-hidden /> باز کردن گفتگو</Button>
            </div>
          </Card>
          <VisitCard sofaName={product?.name} onBook={API_ENABLED ? () => setBookingOpen(true) : undefined} />
        </aside>
      </div>

      {!isDesktop && (
        <ActionBar>
          <Button size="lg" onClick={() => setRefineOpen(true)} disabled={building}>
            <SlidersHorizontal aria-hidden /> ویرایش پیش‌نمایش
          </Button>
        </ActionBar>
      )}

      <BookingDialog open={bookingOpen} onOpenChange={setBookingOpen} />
      <OrderDetailsDialog open={orderOpen} onOpenChange={setOrderOpen} busy={consulting} sofa={product?.name} fabric={fabric?.name} onSubmit={(brief) => void requestConsult(brief)} />
      <ProfileRefine open={personalizeOpen} onOpenChange={setPersonalizeOpen} />
      <RefineDialog open={refineOpen} onOpenChange={setRefineOpen} products={products} fabrics={fabrics} base={base} nextVersion={versionCount + 1} onSubmit={refine} />
      <GenerationOverlay open={building} progress={progress} roomUrl={originalUrl} product={products?.find((p) => p.id === useProjectStore.getState().productId)} fabric={fabrics?.find((f) => f.id === useProjectStore.getState().fabricId)} label={`نسخهٔ ${toFa(versionCount + 1)}`} />

      <Dialog open={fullscreen} onOpenChange={setFullscreen}>
        <DialogContent className="max-w-[min(96vw,1100px)] gap-0 overflow-hidden p-0 sm:max-w-[min(96vw,1100px)]" dir="rtl">
          <DialogTitle className="sr-only">نمای بزرگ نتیجه</DialogTitle>
          <DialogDescription className="sr-only">تصویر نتیجه در اندازه‌ی بزرگ</DialogDescription>
          <img src={current.imageUrl} alt="" className="max-h-[85dvh] w-full object-contain" />
        </DialogContent>
      </Dialog>
    </CustomerShell>
  )
}
