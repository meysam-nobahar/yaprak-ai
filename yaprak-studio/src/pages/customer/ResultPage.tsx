import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { CalendarCheck, Download, FolderOpen, Headset, Layers, MessageCircle, Maximize2, Share2, SlidersHorizontal, Sparkles, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { GenerationOverlay } from '@/components/Customer/GenerationOverlay'
import { RefineDialog } from '@/components/Customer/RefineDialog'
import { BookingDialog } from '@/components/Customer/BookingDialog'
import { OrderDetailsDialog } from '@/components/Customer/OrderDetailsDialog'
import { ProfileRefine } from '@/components/Customer/ProfileRefine'
import type { RefineDraft } from '@/components/Customer/RefineDialog'
import { CompareSlider } from '@/components/Common/CompareSlider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
import { productCover } from '@/lib/catalog'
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
  const [ratio, setRatio] = useState(16 / 10)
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
  const beforeLabel = effectiveWith === 'previous' && previous ? `نسخه‌ی ${toFa(previous.versionNumber)}` : 'عکس اصلی'
  const afterLabel = current ? `نسخه‌ی ${toFa(current.versionNumber)}` : 'بعد'

  const { run, building, progress } = useGenerate((result) => {
    setActive(result.versionNumber)
    // After an edit the useful picture is "what changed": new version against the one before it.
    setCompareWith('previous')
    setCompareOn(true)
    toast.success(`نسخه‌ی ${toFa(result.versionNumber)} آماده شد`, { description: 'با کلید «قبل و بعد» می‌توانید با نسخه‌ی قبلی مقایسه کنید.' })
  })

  // Match the frame to the picture so nothing is cropped on either side of the comparison.
  useEffect(() => {
    if (!current) return
    const img = new Image()
    img.onload = () => img.naturalWidth && img.naturalHeight && setRatio(Math.min(2.2, Math.max(0.8, img.naturalWidth / img.naturalHeight)))
    img.src = current.imageUrl
  }, [current])

  // The result is revealed with a wipe when the picture changes, then labels land.
  useGSAP(
    () => {
      if (prefersReducedMotion() || !stage.current?.querySelector('[data-reveal="img"]')) return
      const img = stage.current.querySelector<HTMLElement>('[data-reveal="img"]')
      // a page opened in a background tab never gets animation frames: skip the wipe there, and always uncover after 1.6 s
      if (document.visibilityState !== 'visible') return
      gsap.fromTo(img, { clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0%)', duration: 1, ease: 'power4.inOut', clearProps: 'clipPath', delay: 0.1 })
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

  const tile = 'flex h-auto min-h-16 flex-col gap-1.5 rounded-xl px-2 py-3 text-[11px] font-semibold xl:min-h-0 xl:flex-row xl:justify-start xl:gap-2 xl:px-3 xl:py-2.5 xl:text-label'
  const actionTiles = current && (
    <>
      <Button variant="outline" className={tile} onClick={save} disabled={saving}><FolderOpen aria-hidden /> {saving ? 'ذخیره…' : 'ذخیره'}</Button>
      <Button variant="outline" className={tile} onClick={share}><Share2 aria-hidden /> ارسال</Button>
      <Button variant="outline" className={tile} asChild><a href={current.imageUrl} download={`yaprak-v${current.versionNumber}.jpg`}><Download aria-hidden /> دانلود</a></Button>
      <Button variant="outline" className={tile} onClick={() => setOrderOpen(true)} disabled={consulting || consulted}><Headset aria-hidden /> {consulted ? 'ثبت شد' : 'مشاور'}</Button>
      {API_ENABLED && <Button variant="outline" className={tile} onClick={() => setBookingOpen(true)}><CalendarCheck aria-hidden /> رزرو وقت</Button>}
    </>
  )

  if (!current) return <Navigate to="/studio" replace />

  const showCompare = compareOn
  const frameStyle = { aspectRatio: String(ratio) }

  return (
    <CustomerShell step={4}>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-8">
        <div className="flex min-w-0 flex-col gap-5">
          <header data-anim="head" className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="flex items-center gap-2 text-caption font-semibold text-brand-green-secondary">
                <Sparkles className="size-3.5" aria-hidden /> پیش‌نمایش اتاق شما
              </span>
              <h1 className="text-h2 font-bold">
                {productName(current)} <span className="font-medium text-text-secondary">با پارچه‌ی {fabricName(current)}</span>
              </h1>
              <p className="text-caption text-text-muted">
                {product && <bdi dir="ltr">{product.sku}</bdi>}
                {fabric && <> · پارچه <bdi dir="ltr">{fabric.code}</bdi></>}
                {' · '}ساخته‌شده در {toFa(current.processingSeconds)} ثانیه
              </p>
            </div>
            <Badge variant="secondary" className="h-9 px-4 text-label font-bold">نسخه‌ی {toFa(current.versionNumber)} از {toFa(ordered.length)}</Badge>
          </header>

          <div ref={stage} key={current.versionNumber} className="sheen relative overflow-hidden rounded-2xl bg-surface-soft shadow-md ring-1 ring-border-soft">
            {showCompare ? (
              <CompareSlider data-reveal="img" before={beforeUrl} after={current.imageUrl} beforeLabel={beforeLabel} afterLabel={afterLabel} afterAlt="نتیجه‌ی ساخته‌شده" className="max-h-[72dvh]" style={frameStyle} />
            ) : (
              <img data-reveal="img" src={current.imageUrl} alt={`${product?.name ?? 'مبل'} در اتاق شما`} className="w-full max-h-[72dvh] object-cover" style={frameStyle} />
            )}

            <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
              <div className="glass flex items-center gap-3 rounded-full py-1.5 pe-3 ps-4">
                <label htmlFor="compare-toggle" className="flex cursor-pointer items-center gap-2 text-label font-bold">
                  <Layers className="size-4" aria-hidden /> قبل و بعد
                </label>
                <Switch id="compare-toggle" size="sm" checked={showCompare} onCheckedChange={setCompareOn} aria-label="نمایش قبل و بعد" />
              </div>
              <button type="button" aria-label="نمایش تمام‌صفحه" onClick={() => setFullscreen(true)} className="flex size-11 items-center justify-center rounded-full bg-text-primary/70 text-white backdrop-blur transition-colors hover:bg-text-primary/85">
                <Maximize2 className="size-[18px]" aria-hidden />
              </button>
            </div>
          </div>

          {showCompare && (
            <div className="flex flex-wrap items-center gap-3 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1">
              <span className="text-caption text-text-muted">مقایسه با</span>
              <ToggleGroup type="single" value={effectiveWith} onValueChange={(v) => v && setCompareWith(v as CompareWith)} variant="outline" size="sm" spacing={0} aria-label="مبنای مقایسه">
                <ToggleGroupItem value="previous" disabled={!hasPrevious} className="px-4">نسخه‌ی قبلی</ToggleGroupItem>
                <ToggleGroupItem value="original" className="px-4">عکس اصلی</ToggleGroupItem>
              </ToggleGroup>
            </div>
          )}

          <section data-anim="block" aria-label="نسخه‌ها" className="flex flex-col gap-3">
            <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 scrollbar-none xl:mx-0 xl:px-0" role="group">
              {[...ordered].reverse().map((r) => {
                const on = r.versionNumber === current.versionNumber
                return (
                  <button
                    key={r.versionNumber}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setActive(r.versionNumber)}
                    className={cn('group w-32 shrink-0 overflow-hidden rounded-xl border-2 bg-surface text-start transition-all', on ? 'border-brand-green shadow-sm' : 'border-border-soft hover:border-border-default')}
                  >
                    <img src={r.imageUrl} alt="" className="h-20 w-full object-cover" loading="lazy" />
                    <span className="flex flex-col px-3 py-2 leading-tight">
                      <span className="text-caption font-bold">نسخه‌ی {toFa(r.versionNumber)}</span>
                      <span className="truncate text-[11px] text-text-muted">{productName(r)} · {fabricName(r)}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {alternatives.length > 0 && (
            <section data-anim="block" aria-label="مبل‌های دیگر مناسب شما" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-body-lg font-bold">مبل‌های دیگری که به شما می‌آید</h2>
                <button type="button" onClick={() => setPersonalizeOpen(true)} className="flex cursor-pointer items-center gap-2 text-caption font-semibold text-brand-green hover:underline">
                  <SlidersHorizontal className="size-3.5" aria-hidden /> شخصی‌ترش کن ({toFa(countRefined(profile))} از {toFa(REFINE_KEYS.length)})
                </button>
              </div>
              <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 scrollbar-none xl:mx-0 xl:px-0">
                {alternatives.map(({ product: a, reasons, fabricId }) => (
                  <div key={a.id} className="flex w-60 shrink-0 flex-col overflow-hidden rounded-xl border border-border-soft bg-surface">
                    <ProductImage src={productCover(a)} alt={`مبل ${a.name}`} className="h-32 w-full" />
                    <div className="flex flex-1 flex-col gap-3 p-3">
                      <div className="flex flex-col gap-1">
                        <p className="text-body font-bold">{a.name}</p>
                        <p className="text-caption leading-relaxed text-text-muted">{reasons[0] ?? 'از پرفروش‌های یاپراک'}</p>
                      </div>
                      <Button size="sm" variant="secondary" className="mt-auto" disabled={building || !fabricId} onClick={() => fabricId && refine({ productId: a.id, fabricId, notes: current.notes })}>
                        <Wand2 data-icon="inline-start" aria-hidden /> امتحانش کن
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* the actions people look for, right under the picture: icon tiles on phones, a panel beside it on desktop */}
          <div data-anim="block" className={`grid gap-2 xl:hidden ${API_ENABLED ? 'grid-cols-5' : 'grid-cols-4'}`}>
            {actionTiles}
          </div>
        </div>

        <aside data-anim="aside" className="hidden xl:block">
          <Card className="sticky top-4 flex flex-col gap-5 rounded-2xl p-5">
            <div className="flex items-center gap-3">
              <span className="size-12 shrink-0 rounded-lg border border-border-soft" style={{ backgroundColor: current.fabricHex ?? fabric?.hex }} aria-hidden />
              <div className="flex min-w-0 flex-col">
                <h2 className="truncate text-body-lg font-bold">{productName(current)}</h2>
                <p className="truncate text-label text-text-secondary">پارچه‌ی {fabricName(current)}</p>
              </div>
            </div>
            <Button size="lg" onClick={() => setRefineOpen(true)} disabled={building}><SlidersHorizontal aria-hidden /> ویرایش پیش‌نمایش</Button>
            <div className="grid grid-cols-2 gap-2">{actionTiles}</div>
            <div className="flex flex-col gap-3 border-t border-border-soft pt-4">
              <p className="flex items-center gap-2 text-label font-bold"><MessageCircle className="size-4 text-brand-green" aria-hidden /> از دستیار بپرسید</p>
              <div className="flex flex-wrap gap-2">
                {ASK.map((q) => (
                  <button key={q} type="button" onClick={() => useChatDock.getState().openWith(q)} className="cursor-pointer rounded-full border border-border bg-surface px-3 py-2 text-caption font-semibold transition-colors hover:bg-accent">{q}</button>
                ))}
              </div>
              <Button variant="outline" onClick={() => useChatDock.getState().setOpen(true)}><MessageCircle data-icon="inline-start" aria-hidden /> باز کردن گفتگو</Button>
            </div>
          </Card>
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
      <GenerationOverlay open={building} progress={progress} roomUrl={originalUrl} product={products?.find((p) => p.id === useProjectStore.getState().productId)} fabric={fabrics?.find((f) => f.id === useProjectStore.getState().fabricId)} label={`نسخه‌ی ${toFa(versionCount + 1)}`} />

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
