import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { CalendarCheck, Download, FolderOpen, Headset, Layers, MessageCircle, Maximize2, Plus, Share2, SlidersHorizontal, Wand2, X } from 'lucide-react'
import { toast } from 'sonner'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { GenerationOverlay } from '@/components/Customer/GenerationOverlay'
import { ScenePanel } from '@/components/Customer/ScenePanel'
import { SpotPicker } from '@/components/Customer/SpotPicker'
import { CatalogBrowser } from '@/components/Catalog/CatalogBrowser'
import type { BrowseTab } from '@/components/Catalog/useCatalogBrowse'
import { BookingDialog } from '@/components/Customer/BookingDialog'
import { VisitCard } from '@/components/Customer/VisitCard'
import { OrderDetailsDialog } from '@/components/Customer/OrderDetailsDialog'
import { ProfileRefine } from '@/components/Customer/ProfileRefine'
import { CompareSlider } from '@/components/Common/CompareSlider'
import { Coach } from '@/components/Flow/Coach'
import { PhotoViewer } from '@/components/Common/PhotoViewer'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Card } from '@/components/ui/card'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { chatService } from '@/services/chat.service'
import { useChatDock } from '@/store/chatDock.store'
import { useCustomerStore } from '@/store/customer.store'
import { API_ENABLED } from '@/lib/api'
import { useGenerate } from '@/hooks/useGenerate'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { catalogService } from '@/services/catalog.service'
import { projectService } from '@/services/project.service'
import { hapticSuccess, hapticTick } from '@/lib/haptics'
import { gsap, prefersReducedMotion, useGSAP } from '@/lib/motion'
import { countRefined, REFINE_KEYS, useProjectStore } from '@/store/project.store'
import { fabricSwatchStyle, formatSize, productCover } from '@/lib/catalog'
import { pickFabrics, pickProducts } from '@/lib/recommend'
import { ProductImage } from '@/components/Common/ProductImage'
import { MAX_SCENE_PIECES, sceneOf, stepLabel } from '@/lib/scene'
import type { Fabric, FabricCollection, Product, ShopCategory } from '@/types/models'
import type { GenerationResult, ScenePiece, StepOptions } from '@/types/journey'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

type CompareWith = 'previous' | 'original'
/** The catalog sheet: a piece to add, a new cloth for piece n, or another sofa and cloth for a new picture. */
type Picker = { mode: 'add' } | { mode: 'fabric'; piece: number } | { mode: 'swap' } | null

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
  const [saving, setSaving] = useState(false)
  const guestToken = useCustomerStore((s) => s.token)
  const [consulting, setConsulting] = useState(false)
  const [consulted, setConsulted] = useState(false)
  const [orderOpen, setOrderOpen] = useState(false)
  const [bookingOpen, setBookingOpen] = useState(false)
  // the next step towards buying, offered once on a phone after the first picture
  const [nextHidden, setNextHidden] = useState(() => { try { return localStorage.getItem('yaprak-next-card') === '1' } catch { return false } })
  const hideNext = () => { setNextHidden(true); try { localStorage.setItem('yaprak-next-card', '1') } catch { /* private mode */ } }
  const [personalizeOpen, setPersonalizeOpen] = useState(false)
  const [measured, setMeasured] = useState(16 / 10)
  const [categories, setCategories] = useState<ShopCategory[]>([])
  const [collections, setCollections] = useState<FabricCollection[]>([])
  const [picker, setPicker] = useState<Picker>(null)
  const [pickerTab, setPickerTab] = useState<BrowseTab>('sofas')
  const [draft, setDraft] = useState({ productId: '', fabricId: '' })
  /** The product the running step is about, for the waiting screen. */
  const [stepProductId, setStepProductId] = useState<string | null>(null)
  /** The piece chosen to add, waiting for the customer to tap where it goes. */
  const [placing, setPlacing] = useState<{ productId: string; fabricId: string } | null>(null)
  const stage = useRef<HTMLDivElement>(null)

  useEffect(() => {
    catalogService.getProducts().then(setProducts)
    catalogService.getFabrics().then(setFabrics)
    catalogService.getCategories().then(setCategories).catch(() => undefined)
    catalogService.getCollections().then(setCollections).catch(() => undefined)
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
  // the picture is about its main piece (the first one placed), whichever piece the last step changed
  const scene = current ? sceneOf(current) : []
  const main = scene[0]
  const product = products?.find((p) => p.id === main?.productId) ?? productOf(current)
  const fabric = (main?.fabricId ? fabrics?.find((f) => f.id === main.fabricId) : undefined) ?? fabricOf(current)
  const pieceName = (p: ScenePiece) => products?.find((x) => x.id === p.productId)?.name ?? p.productName ?? 'مبل'
  const pieceFabric = (p: ScenePiece) => (p.fabricId ? fabrics?.find((f) => f.id === p.fabricId)?.name ?? p.fabricName : undefined)

  // What "before" means: the version we came from (after an edit) or the customer's own photo.
  const hasPrevious = Boolean(previous)
  const effectiveWith: CompareWith = compareWith === 'previous' && !hasPrevious ? 'original' : compareWith
  const beforeUrl = effectiveWith === 'previous' && previous ? previous.imageUrl : originalUrl
  const beforeLabel = effectiveWith === 'previous' && previous ? `نسخهٔ ${toFa(previous.versionNumber)}` : 'عکس اصلی'
  const afterLabel = current ? `نسخهٔ ${toFa(current.versionNumber)}` : 'بعد'

  const { run, building, progress } = useGenerate((result) => {
    hapticSuccess()
    setActive(result.versionNumber)
    // After an edit the useful picture is "what changed": new version against the one before it.
    setCompareWith('previous')
    // the first picture is shown whole; after an edit the useful view is what changed
    setCompareOn(result.versionNumber > 1)
    toast.success(`نسخهٔ ${toFa(result.versionNumber)} آماده شد`, { duration: 2500 })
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

  const refine = async (draft: { productId: string; fabricId: string; notes: string }) => {
    const { selectProduct, selectFabric, setNotes } = useProjectStore.getState()
    selectProduct(draft.productId)
    selectFabric(draft.fabricId)
    setNotes(draft.notes)
    setStepProductId(draft.productId)
    // a new sofa starts a new picture from the room photo
    await run({ ...draft, action: 'place', keepExisting: useProjectStore.getState().keepExisting })
  }

  // a step builds on a version the server knows; one saved before steps existed is changed by building it again
  const canStep = Boolean(current?.jobId)
  const step = (opts: StepOptions & { productId?: string; fabricId?: string }) => {
    if (!current?.jobId || !scene[0]) return
    setStepProductId(opts.productId ?? scene[0].productId)
    void run({ productId: scene[0].productId, fabricId: scene[0].fabricId ?? '', notes: '', parentJobId: current.jobId, baseScene: scene, ...opts })
  }
  const openAdd = () => {
    setDraft({ productId: '', fabricId: scene[0]?.fabricId ?? '' })
    setPickerTab('sofas')
    setPicker({ mode: 'add' })
  }
  const openSwap = () => {
    setDraft({ productId: current?.productId ?? '', fabricId: current?.fabricId ?? '' })
    setPickerTab('sofas')
    setPicker({ mode: 'swap' })
  }
  const openFabric = (piece: number) => {
    setDraft({ productId: scene[piece].productId, fabricId: scene[piece].fabricId ?? '' })
    setPickerTab('fabrics')
    setPicker({ mode: 'fabric', piece })
  }
  // a piece that cannot be made in the cloth already chosen moves to the first one it can
  const pickProduct = (productId: string) => {
    const p = products?.find((x) => x.id === productId)
    const fits = !p || p.compatibleFabrics.length === 0 || p.compatibleFabrics.includes(draft.fabricId)
    setDraft({ productId, fabricId: fits ? draft.fabricId : p.compatibleFabrics[0] ?? '' })
  }
  const confirmPicker = () => {
    const chosen = picker
    setPicker(null)
    if (!chosen || !draft.productId || !draft.fabricId) return
    if (chosen.mode === 'swap') {
      // nothing changed: nothing to build, and no free picture spent
      if (draft.productId !== current?.productId || draft.fabricId !== current?.fabricId) void refine({ ...draft, notes: current?.notes ?? '' })
    } else if (chosen.mode === 'add') setPlacing({ productId: draft.productId, fabricId: draft.fabricId })
    else step({ action: 'fabric', piece: chosen.piece, productId: scene[chosen.piece].productId, fabricId: draft.fabricId })
  }

  const save = async () => {
    setSaving(true)
    await projectService.saveProject(useProjectStore.getState().title)
    setSaving(false)
    toast.success('در پروژه‌های شما ذخیره شد')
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
    toast.success('درخواست مشاوره ثبت شد', { description: !useCustomerStore.getState().token ? 'کارشناس یاپراک با شمارهٔ شما تماس می‌گیرد.' : API_ENABLED ? 'پاسخ کارشناس را در گفتگو می‌بینید.' : 'مشاور یاپراک به‌زودی با شما تماس می‌گیرد.' })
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
    const whatsapp = () => window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}`, '_blank', 'noopener')
    try {
      await navigator.clipboard.writeText(link)
      toast.success('پیوند تصویر کپی شد', { action: { label: 'واتس‌اپ', onClick: whatsapp } })
    } catch {
      whatsapp()
    }
  }

  const profile = useProjectStore((s) => s.profile)
  // other sofas that suit this customer, one tap from a new version
  const alternatives = !products || !fabrics || !main ? [] : pickProducts(profile, products, 4).filter((a) => a.product.id !== main.productId).slice(0, 3).map((a) => ({ ...a, fabricId: pickFabrics(profile, fabrics, a.product.compatibleFabrics)[0]?.fabric.id }))

  // the same four actions: round icons under the picture on a phone, a tidy list beside it on a large screen
  const tile = 'h-auto rounded-2xl border-transparent bg-transparent p-0 text-caption font-semibold shadow-none hover:bg-transparent lg:justify-start lg:gap-2 lg:border-border lg:bg-card lg:px-3 lg:py-2.5 lg:text-label lg:hover:bg-accent max-lg:flex-col max-lg:gap-1.5'
  const round = (icon: ReactNode) => <span className="flex items-center justify-center max-lg:size-12 max-lg:rounded-full max-lg:bg-surface max-lg:shadow-raised">{icon}</span>
  const actionTiles = current && (
    <>
      <Button variant="ghost" className={tile} onClick={save} disabled={saving}>{round(<FolderOpen aria-hidden />)} {saving ? 'ذخیره…' : 'ذخیره'}</Button>
      <Button variant="ghost" className={tile} onClick={share}>{round(<Share2 aria-hidden />)} اشتراک</Button>
      <Button variant="ghost" className={tile} asChild><a href={current.imageUrl} download={`yaprak-v${current.versionNumber}.jpg`}>{round(<Download aria-hidden />)} دانلود</a></Button>
      <Button variant="ghost" className={tile} onClick={() => setOrderOpen(true)} disabled={consulting || consulted}>{round(<Headset aria-hidden />)} {consulted ? 'درخواست ثبت شد' : 'مشاوره'}</Button>
    </>
  )

  if (!current) return <Navigate to="/studio" replace />

  const showCompare = compareOn
  // the saved size gives the frame its final shape at once; older versions without it fall back to measuring
  // a phone keeps the picture tall enough to be the main thing on screen; the whole of a wide picture is one tap away
  const ratio = Math.min(2.2, Math.max(0.6, current.width && current.height ? current.width / current.height : measured))
  const frameStyle = { aspectRatio: String(ratio) }

  return (
    <CustomerShell step={3} variant="flow">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-10">
        <div className="min-w-0">
          {/* on a phone the picture stays where it is while everything else slides up over it */}
          <div ref={stage} key={current.versionNumber} className="room-stage sticky top-0 z-0 overflow-hidden bg-ink lg:relative lg:top-auto lg:rounded-2xl lg:shadow-media lg:ring-1 lg:ring-border-soft">
            {showCompare ? (
              <CompareSlider data-reveal="img" before={beforeUrl} after={current.imageUrl} beforeLabel={beforeLabel} afterLabel={afterLabel} afterAlt="نتیجهٔ ساخته‌شده" fit="contain" labelClassName="top-[calc(4rem+env(safe-area-inset-top))] lg:top-3" className="max-h-[66dvh] short:max-h-[88dvh] lg:max-h-[72dvh]" style={frameStyle} />
            ) : (
              <img data-reveal="img" src={current.imageUrl} alt={`${product?.name ?? 'مبل'} در اتاق شما`} onClick={() => setFullscreen(true)} className="max-h-[66dvh] w-full cursor-zoom-in object-contain short:max-h-[88dvh] lg:max-h-[72dvh]" style={frameStyle} />
            )}
            <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/30 to-transparent lg:hidden" />

            <div className="absolute inset-x-3 bottom-8 flex items-center justify-between gap-2 lg:bottom-3">
              <button type="button" data-coach="result-compare" aria-pressed={showCompare} onClick={() => { hapticTick(); setCompareOn(!showCompare) }} className="glass press flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-label font-bold text-text-primary aria-pressed:bg-brand-green aria-pressed:text-white">
                <Layers className="size-4" aria-hidden /> قبل و بعد
              </button>
              <button type="button" aria-label="نمایش تمام‌صفحه" onClick={() => setFullscreen(true)} className="glass press flex size-11 cursor-pointer items-center justify-center rounded-full text-text-primary">
                <Maximize2 className="size-[18px]" aria-hidden />
              </button>
            </div>
          </div>

          <div className="relative z-10 -mt-5 flex flex-col gap-6 room-sheet rounded-t-[1.75rem] px-4 pb-6 pt-5 shadow-[0_-12px_32px_rgba(0,0,0,0.12)] sm:px-8 lg:mt-6 lg:rounded-none lg:bg-transparent lg:backdrop-blur-none lg:px-0 lg:pb-0 lg:pt-0 lg:shadow-none">
            {showCompare && (
              <div className="rise-in flex flex-wrap items-center gap-3">
                <span className="text-caption text-text-muted">مقایسه با</span>
                <ToggleGroup type="single" value={effectiveWith} onValueChange={(v) => v && setCompareWith(v as CompareWith)} variant="outline" size="sm" spacing={0} aria-label="مبنای مقایسه">
                  <ToggleGroupItem value="previous" disabled={!hasPrevious} className="px-4">نسخهٔ قبلی</ToggleGroupItem>
                  <ToggleGroupItem value="original" className="px-4">عکس اصلی</ToggleGroupItem>
                </ToggleGroup>
              </div>
            )}

            <header data-anim="head" className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <h1 className="text-h1">
                  {scene.length > 1 ? (
                    <>{pieceName(scene[0])} <span className="font-semibold text-text-secondary">{scene.length === 2 ? `و ${pieceName(scene[1])}` : `، ${pieceName(scene[1])} و ${toFa(scene.length - 2)} قطعهٔ دیگر`}</span></>
                  ) : (
                    <>{main ? pieceName(main) : productName(current)} <span className="font-semibold text-text-secondary">با پارچهٔ {(main && pieceFabric(main)) ?? fabricName(current)}</span></>
                  )}
                </h1>
                {/* the line fills in when the catalog arrives; its height is kept so nothing below jumps */}
                <p className="min-h-[1.6em] text-caption text-text-muted">
                  {/* what the customer can use (seats and size, the fabric code they can ask for in the showroom), not the internal SKU */}
                  {product && [product.seats, formatSize(product, 'wd') && `${formatSize(product, 'wd')} سانتی‌متر`].filter(Boolean).join(' · ')}
                  {fabric && <>{product && (product.seats || formatSize(product, 'wd')) ? ' · ' : ''}کد پارچه {toFa(fabric.code)}</>}
                </p>
                <p className="text-caption text-text-muted">تصویر شبیه‌سازی است؛ رنگ و بافت واقعی پارچه را در شوروم ببینید.</p>
              </div>
              {ordered.length > 1 && <span className="mt-1 inline-flex h-8 shrink-0 items-center rounded-full bg-black/[0.05] px-3 text-caption font-bold">نسخهٔ {toFa(current.versionNumber)} از {toFa(ordered.length)}</span>}
            </header>

            {/* the actions people look for, right under the title */}
            <div data-anim="block" data-coach="result-actions" className="grid grid-cols-4 gap-2 lg:hidden">
              {actionTiles}
            </div>

            {!nextHidden && !consulted && (
              <section data-anim="block" aria-label="قدم بعدی" className="rise-in flex flex-col gap-3 rounded-2xl bg-surface p-4 shadow-raised lg:hidden">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <h2 className="text-body-lg font-bold">این چیدمان را پسندیدید؟</h2>
                    <p className="text-caption text-text-muted">کارشناس یاپراک کمک می‌کند تصمیم بگیرید.</p>
                  </div>
                  <button type="button" onClick={hideNext} aria-label="بستن" className="press flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-text-muted hover:bg-black/[0.05]"><X className="size-4" aria-hidden /></button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="lg" className="flex-1" onClick={() => setOrderOpen(true)}><Headset aria-hidden /> هماهنگی با کارشناس</Button>
                  {API_ENABLED && <Button size="lg" variant="outline" className="flex-1" onClick={() => setBookingOpen(true)}><CalendarCheck aria-hidden /> رزرو بازدید از شوروم</Button>}
                </div>
              </section>
            )}

            {canStep && (
              <ScenePanel pieces={scene} products={products} fabrics={fabrics} busy={building} onFabric={openFabric} onRemove={(piece) => step({ action: 'remove', piece, productId: scene[piece].productId })} onEdit={(instruction) => step({ action: 'edit', instruction })} />
            )}

            {ordered.length > 1 && (
              <section data-anim="block" aria-label="نسخه‌ها" className="flex flex-col gap-3">
                <h2 className="text-body-lg font-bold sm:text-h3">نسخه‌ها</h2>
                <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 scrollbar-none sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0" role="group">
                  {[...ordered].reverse().map((r) => {
                    const on = r.versionNumber === current.versionNumber
                    return (
                      <button
                        key={r.versionNumber}
                        type="button"
                        aria-pressed={on}
                        onClick={() => { hapticTick(); setActive(r.versionNumber) }}
                        className={cn('press w-32 shrink-0 cursor-pointer overflow-hidden rounded-2xl bg-surface p-1 text-start', on ? 'shadow-[0_0_0_2px_var(--color-brand-green)]' : 'shadow-[0_0_0_1px_var(--color-border-soft)] hover:shadow-[0_0_0_1px_var(--color-border-default)]')}
                      >
                        <img src={r.imageUrl} alt="" className="h-20 w-full rounded-xl object-cover" loading="lazy" />
                        <span className="flex flex-col px-1.5 py-1.5 leading-snug">
                          <span className="text-caption font-bold">نسخهٔ {toFa(r.versionNumber)}</span>
                          <span className="truncate text-caption text-text-muted">{stepLabel(r, { product: productName(r), fabric: fabricName(r) })}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </section>
            )}

            {/* while the catalog loads, a placeholder of the same size keeps the page from jumping */}
            {(!products || !fabrics) && (
              <div aria-hidden className="flex flex-col gap-3">
                <Skeleton className="h-7 w-56 rounded-full" />
                <div className="-mx-4 flex gap-3 overflow-hidden px-4 lg:mx-0 lg:px-0">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-[230px] w-56 shrink-0 rounded-2xl" />)}</div>
              </div>
            )}
            {alternatives.length > 0 && (
              <section data-anim="block" aria-label="مبل‌های دیگر مناسب شما" className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <h2 className="text-body-lg font-bold sm:text-h3">مبل‌های دیگری که به شما می‌آید</h2>
                  <button type="button" onClick={() => setPersonalizeOpen(true)} className="press flex min-h-11 cursor-pointer items-center gap-2 text-caption font-semibold text-brand-green">
                    <SlidersHorizontal className="size-3.5" aria-hidden /> پیشنهاد دقیق‌تر <span className="text-text-muted">{toFa(REFINE_KEYS.length - countRefined(profile))} پرسش کوتاه</span>
                  </button>
                </div>
                <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 scrollbar-none sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
                  {alternatives.map(({ product: a, reasons, fabricId }) => (
                    <div key={a.id} className="flex w-56 shrink-0 flex-col overflow-hidden rounded-2xl bg-surface p-1.5 shadow-raised">
                      <span className="bg-stage block overflow-hidden rounded-xl"><ProductImage src={productCover(a)} alt={`مبل ${a.name}`} className="h-28 w-full object-contain p-3 mix-blend-multiply" /></span>
                      <div className="flex flex-1 flex-col gap-2.5 p-2.5">
                        <div className="flex flex-col gap-0.5">
                          <p className="text-body font-bold">{a.name}</p>
                          <p className="line-clamp-2 text-caption leading-relaxed text-text-muted">{reasons.length > 0 ? 'هم‌سبک انتخاب شما' : 'از انتخاب‌های گالری یاپراک'}</p>
                        </div>
                        <Button variant="secondary" size="sm" className="mt-auto" disabled={building || !fabricId} onClick={() => fabricId && refine({ productId: a.id, fabricId, notes: current.notes })}>
                          <Wand2 data-icon="inline-start" aria-hidden /> دیدن در اتاق من
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <div className="lg:hidden"><VisitCard sofaName={product?.name} onBook={API_ENABLED ? () => setBookingOpen(true) : undefined} /></div>
          </div>
        </div>

        <aside data-anim="aside" className="hidden flex-col gap-4 lg:flex lg:sticky lg:top-24 lg:self-start">
          <Card className="flex flex-col gap-5 rounded-2xl border-border-soft p-5">
            <div className="flex items-center gap-3">
              <span className="size-12 shrink-0 rounded-xl shadow-[0_0_0_1px_var(--color-border-soft)]" style={fabric ? fabricSwatchStyle(fabric) : { backgroundColor: current.fabricHex }} aria-hidden />
              <div className="flex min-w-0 flex-col">
                <h2 className="truncate text-body-lg font-bold">{main ? pieceName(main) : productName(current)}{scene.length > 1 && <span className="font-semibold text-text-secondary">{scene.length === 2 ? ` و ${pieceName(scene[1])}` : `، ${pieceName(scene[1])} و ${toFa(scene.length - 2)} قطعهٔ دیگر`}</span>}</h2>
                <p className="truncate text-label text-text-secondary">پارچهٔ {(main && pieceFabric(main)) ?? fabricName(current)}</p>
              </div>
            </div>
            {canStep && scene.length < MAX_SCENE_PIECES && <Button data-coach="result-add" size="lg" onClick={openAdd} disabled={building}><Plus aria-hidden /> افزودن به اتاق</Button>}
            <Button size="lg" variant={canStep ? 'outline' : 'default'} onClick={openSwap} disabled={building}><SlidersHorizontal aria-hidden /> {canStep ? 'مبل دیگری را ببینم' : 'مبل یا پارچهٔ دیگر'}</Button>
            <div data-coach="result-actions" className="grid grid-cols-2 gap-2">{actionTiles}</div>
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
          {canStep && scene.length < MAX_SCENE_PIECES ? (
            <div className="flex w-full gap-2">
              <Button data-coach="result-add" size="lg" className="flex-1" onClick={openAdd} disabled={building}><Plus aria-hidden /> افزودن به اتاق</Button>
              <Button size="lg" variant="outline" className="shrink-0 px-5" onClick={openSwap} disabled={building} aria-label="مبل دیگری را ببینم">مبل دیگر</Button>
            </div>
          ) : (
            <Button size="lg" onClick={openSwap} disabled={building}>
              <SlidersHorizontal aria-hidden /> مبل یا پارچهٔ دیگر
            </Button>
          )}
        </ActionBar>
      )}

      <Coach
        id="result"
        delay={1800}
        enabled={!building}
        steps={[
          { target: 'result-compare', title: 'قبل و بعد را ببینید', text: 'این دکمه را بزنید، بعد خط وسط تصویر را با انگشت بکشید.', gesture: 'tap', interactive: true, done: compareOn },
          { target: 'result-actions', title: 'نگه دارید و بفرستید', text: 'تصویر را ذخیره کنید، برای خانواده بفرستید یا از کارشناس یاپراک مشاوره بگیرید.' },
          { target: 'result-add', title: 'خانه‌تان را کامل کنید', text: 'مبل دیگری را اضافه کنید و جایش را روی عکس نشان بدهید.', gesture: 'tap', interactive: true, advanceOnClick: true },
        ]}
      />
      <BookingDialog open={bookingOpen} onOpenChange={setBookingOpen} />
      <OrderDetailsDialog guest={!guestToken} open={orderOpen} onOpenChange={setOrderOpen} busy={consulting} sofa={scene.length > 1 ? scene.map(pieceName).join('، ') : product?.name} fabric={scene.length > 1 ? scene.map((p) => pieceFabric(p)).filter(Boolean).join('، ') : fabric?.name} onSubmit={(brief) => void requestConsult(brief)} />
      <ProfileRefine open={personalizeOpen} onOpenChange={setPersonalizeOpen} />
      <GenerationOverlay open={building} progress={progress} roomUrl={current.imageUrl} product={products?.find((p) => p.id === (stepProductId ?? useProjectStore.getState().productId))} fabric={fabrics?.find((f) => f.id === (picker ? draft.fabricId : useProjectStore.getState().fabricId))} label={`نسخهٔ ${toFa(versionCount + 1)}`} />
      {placing && (
        <SpotPicker
          open
          imageUrl={current.imageUrl}
          pieceName={products?.find((p) => p.id === placing.productId)?.name ?? 'مبل'}
          pieceImage={(() => { const p = products?.find((x) => x.id === placing.productId); return p ? productCover(p) : undefined })()}
          onClose={() => setPlacing(null)}
          onConfirm={(spot) => {
            const chosen = placing
            setPlacing(null)
            step({ action: 'add', productId: chosen.productId, fabricId: chosen.fabricId, spot })
          }}
        />
      )}
      {picker && (
        <CatalogBrowser
          open
          tab={picker.mode === 'fabric' ? 'fabrics' : pickerTab}
          onTabChange={setPickerTab}
          onClose={() => setPicker(null)}
          only={picker.mode === 'fabric' ? 'fabrics' : undefined}
          products={products}
          fabrics={fabrics}
          collections={collections}
          categories={categories}
          profile={profile}
          productId={draft.productId}
          fabricId={draft.fabricId}
          onSelectProduct={pickProduct}
          onSelectFabric={(fabricId) => setDraft((d) => ({ ...d, fabricId }))}
          primaryDisabled={picker.mode === 'fabric' && draft.fabricId === scene[picker.piece]?.fabricId}
          primaryLabel={picker.mode === 'add' ? 'بعدی: جایش روی عکس' : picker.mode === 'fabric' ? (draft.fabricId === scene[picker.piece]?.fabricId ? 'پارچهٔ دیگری انتخاب کنید' : 'تغییر پارچه') : draft.productId !== current.productId || draft.fabricId !== current.fabricId ? 'ساخت تصویر تازه' : 'بستن'}
          onPrimary={confirmPicker}
        />
      )}

      <PhotoViewer open={fullscreen} onClose={() => setFullscreen(false)} src={current.imageUrl} alt={`${product?.name ?? 'مبل'} در اتاق شما`} title="نمای بزرگ نتیجه" />
    </CustomerShell>
  )
}
