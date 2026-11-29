import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, TouchEvent, UIEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { Armchair, ArrowRight, Blocks, Bookmark, Check, ChevronDown, ChevronLeft, Eraser, FlipHorizontal2, ImagePlus, Maximize2, MapPin, Palette, Ruler, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { PhotoViewer } from '@/components/Common/PhotoViewer'
import { ProductImage } from '@/components/Common/ProductImage'
import { Coach } from '@/components/Flow/Coach'
import { FitBox } from '@/components/Flow/FitBox'
import { RoomPhotoButton } from '@/components/Flow/RoomPhotoButton'
import { SpotLayer } from '@/components/Flow/SpotLayer'
import type { Spot } from '@/components/Flow/SpotLayer'
import { turnDirectionLabel } from '@/lib/spot'
import { productCover } from '@/lib/catalog'
import { similarFabrics } from '@/lib/catalogFilter'
import { toast } from 'sonner'
import { GenerationOverlay } from '@/components/Customer/GenerationOverlay'
import { useFreeQuota } from '@/hooks/useFreeQuota'
import { useGenerate } from '@/hooks/useGenerate'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { NotesField } from '@/components/Customer/StudioPanels'
import { StudioFabricPanel, StudioSofaPanel } from '@/components/Catalog/StudioCatalogPanels'
import { ArrangementPicker } from '@/components/Catalog/ArrangementPicker'
import { ArrangementPlan } from '@/components/Catalog/ArrangementPlan'
import { FabricQuickLook, SofaQuickLook } from '@/components/Catalog/QuickLook'
import { isModular, pickArrangement } from '@/lib/modular'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { RoomSizer } from '@/components/Customer/RoomSizer'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { catalogService } from '@/services/catalog.service'
import { projectService } from '@/services/project.service'
import { currentProject } from '@/lib/projects'
import { useProjectStore } from '@/store/project.store'
import { toFa } from '@/utils/format'
import { useFlowNavigate } from '@/lib/flowNav'
import { hapticSuccess, hapticTick } from '@/lib/haptics'
import { cn } from '@/lib/utils'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import type { Fabric, FabricCollection, Product, ShopCategory } from '@/types/models'

/** The choices, one screen each. A sofa that comes in arrangements asks for one; the others skip that step. */
type Step = 'sofa' | 'layout' | 'fabric' | 'place'

const STEP_ICON: Record<Step, LucideIcon> = { sofa: Armchair, layout: Blocks, fabric: Palette, place: MapPin }
const STEP_NAME: Record<Step, string> = { sofa: 'مبل', layout: 'چیدمان', fabric: 'پارچه', place: 'جا' }

/** The small tile with an icon that starts each row of options. */
const RowIcon = ({ icon: Icon }: { icon: LucideIcon }) => (
  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-black/[0.05] text-text-secondary" aria-hidden><Icon className="size-[18px]" /></span>
)

/** A quiet button under the photo: an icon and one word, hairline border, pill like every button. */
const photoAction = 'press inline-flex h-10 min-w-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-1 text-caption font-semibold text-text-primary transition-colors hover:bg-accent disabled:opacity-50'

/** Which large view is open, and for what. */
type Look = { kind: 'sofa' | 'fabric'; id: string } | null

/**
 * Choose and build, one question at a time. Each screen asks one thing, a tap on an answer is the choice and also the
 * way forward, and nothing is chosen for the customer. The room stays in view in a card of its own; the last screen
 * puts the sofa down in it and holds the one button that builds the picture. On a phone the photo folds away while a
 * list is scrolled (the list gets the whole screen) and comes back when the list is back at its top.
 */
export function StudioPage() {
  const go = useFlowNavigate()
  const { photo, productId, fabricId, notes, keepExisting, mirror, arrangementId } = useProjectStore()
  const { selectProduct, selectFabric, setNotes, setKeepExisting, setMirror, setArrangement } = useProjectStore.getState()
  const isDesktop = useIsDesktop()

  const [products, setProducts] = useState<Product[] | null>(null)
  const [fabrics, setFabrics] = useState<Fabric[] | null>(null)
  const [categories, setCategories] = useState<ShopCategory[]>([])
  const [collections, setCollections] = useState<FabricCollection[]>([])
  const [zoom, setZoom] = useState(false)
  const [sizing, setSizing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [look, setLook] = useState<Look>(null)
  // someone who comes back with both chosen lands on the last screen, one who chose a sofa on the home page on the cloth; everyone else starts with the sofa
  const [step, setStep] = useState<Step>(() => (productId && fabricId ? 'place' : productId ? 'fabric' : 'sofa'))
  const [more, setMore] = useState(false)
  /** Phone only: the photo has folded away so the list can use the whole screen. */
  const [folded, setFolded] = useState(false)
  /** Width over height of the customer's photo: the box that shows it has exactly this shape. */
  const [ratio, setRatio] = useState(4 / 3)
  /** Where the customer put the sofa (optional; without it the designer places it), scoped to the current photo. */
  const [spotState, setSpotState] = useState<{ url?: string; spot: Spot } | undefined>()
  const spot = spotState && spotState.url === photo?.url ? spotState.spot : undefined
  const setSpot = (next: Spot | undefined) => setSpotState(next ? { url: photo?.url, spot: next } : undefined)
  const room = useRef<HTMLImageElement>(null)
  /** Where each list in the sheet was last scrolled to, and how tall it was then. */
  const scrolled = useRef(new WeakMap<Element, { top: number; height: number }>())
  /** A pull down that has started on the folded sheet. */
  const pull = useRef<{ y: number; scroller: HTMLElement | null } | null>(null)

  useEffect(() => {
    catalogService.getProducts().then(setProducts)
    catalogService.getFabrics().then(setFabrics)
    catalogService.getCategories().then(setCategories).catch(() => undefined)
    catalogService.getCollections().then(setCollections).catch(() => undefined)
  }, [])

  // a new question always starts with the photo in view
  useEffect(() => {
    setFolded(false)
    pull.current = null
  }, [step])

  const product = products?.find((p) => p.id === productId)
  // a modular sofa is built as one of its arrangements, chosen on a screen of its own
  const modular = isModular(product)
  const arrangement = pickArrangement(product, arrangementId)
  const steps: Step[] = modular ? ['sofa', 'layout', 'fabric', 'place'] : ['sofa', 'fabric', 'place']
  const index = Math.max(0, steps.indexOf(step))
  const fabric = fabrics?.find((f) => f.id === fabricId)

  const visibleFabrics = useMemo(
    () => (fabrics ?? []).filter((f) => !product || product.compatibleFabrics.length === 0 || product.compatibleFabrics.includes(f.id)),
    [fabrics, product]
  )

  // a cloth the chosen sofa cannot be made in is let go, never swapped for another one behind the customer's back
  useEffect(() => {
    if (fabrics && product && fabricId && !visibleFabrics.some((f) => f.id === fabricId)) useProjectStore.getState().selectFabric('')
  }, [fabrics, product, visibleFabrics, fabricId])

  // a sofa picked on the home page, that comes in arrangements, still has to be arranged
  const arranged = useRef(false)
  useEffect(() => {
    if (arranged.current || !product) return
    arranged.current = true
    if ((step === 'fabric' || step === 'place') && isModular(product) && !arrangementId) setStep('layout')
  }, [product, step, arrangementId])

  // saved answers that no longer exist (a sofa taken off the shop) send the person back to that question
  useEffect(() => {
    if (!products || !fabrics || step !== 'place') return
    if (!product) setStep('sofa')
    else if (!fabric) setStep('fabric')
  }, [products, fabrics, step, product, fabric])

  const { run, building, progress } = useGenerate(() => { hapticSuccess(); go('/result') })
  const freeQuota = useFreeQuota()
  // the chaise is offered on either side only for a sofa whose photos show which side it is on
  const shownSide = product?.chaiseSide ? (mirror ? (product.chaiseSide === 'left' ? 'right' : 'left') : product.chaiseSide) : undefined
  const build = () => run({ productId, fabricId, notes, action: 'place', mirror: (modular || Boolean(shownSide)) && mirror, arrangementId: arrangement?.id, keepExisting, spot })

  const save = async () => {
    hapticTick()
    setSaving(true)
    const project = await projectService.saveProject(currentProject({ products, fabrics }))
    useProjectStore.setState({ title: project.title })
    setSaving(false)
    toast.success('در پروژه‌های شما ذخیره شد', { description: project.title })
  }

  const roomImage = photo?.url ?? '/images/room-studio.jpg'
  const profile = useProjectStore((s) => s.profile)
  // what we noticed in the photo (too dark, too small), said once in the panel
  const photoHint = useProjectStore((s) => s.photoCheck?.hints[0])
  /** A tap on an answer is the choice and the way forward. */
  const pickSofa = (id: string) => {
    hapticTick()
    selectProduct(id)
    setStep(isModular(products?.find((p) => p.id === id)) ? 'layout' : 'fabric')
  }
  const pickArrangementId = (id: string) => { hapticTick(); setArrangement(id); setStep('fabric') }
  const pickFabric = (id: string) => { hapticTick(); selectFabric(id); setStep('place') }
  const roomCm = Math.max(profile.dimensions.length, profile.dimensions.width) * 100 || undefined
  const back = () => { hapticTick(); setStep(steps[Math.max(0, index - 1)]) }

  /**
   * Scrolling a list down folds the photo away; the photo comes back only once the list is scrolled all the way back to
   * its top. Each scroller is followed on its own (a row of chips scrolled sideways never counts), and a scroll the
   * customer did not make, the browser pulling the list back in while the panel grows or shrinks, is ignored: reacting
   * to it made a short screen fold and unfold over and over.
   */
  const onSheetScroll = (e: UIEvent<HTMLElement>) => {
    if (isDesktop) return
    const el = e.target as HTMLElement
    const top = el.scrollTop
    const height = el.clientHeight
    const last = scrolled.current.get(el) ?? { top: 0, height }
    scrolled.current.set(el, { top, height })
    if (last.height !== height) return
    const delta = top - last.top
    if (delta > 0 && top > 24) setFolded(true)
    else if (delta < 0 && top <= 0) setFolded(false)
  }

  /** With the photo folded and the list at its top, pulling down brings the photo back (also when the list is too short to scroll). */
  const onSheetTouchStart = (e: TouchEvent<HTMLElement>) => {
    if (isDesktop || !folded) return
    let node = e.target as HTMLElement | null
    let scroller: HTMLElement | null = null
    while (node && node !== e.currentTarget) {
      const y = getComputedStyle(node).overflowY
      if ((y === 'auto' || y === 'scroll') && node.scrollHeight > node.clientHeight + 1) { scroller = node; break }
      node = node.parentElement
    }
    pull.current = { y: e.touches[0].clientY, scroller }
  }
  const onSheetTouchMove = (e: TouchEvent<HTMLElement>) => {
    const p = pull.current
    if (!p) return
    const y = e.touches[0].clientY
    if (p.scroller && p.scroller.scrollTop > 0) { p.y = y; return }
    if (y - p.y > 56) { pull.current = null; setFolded(false) }
  }
  const onSheetTouchEnd = () => { pull.current = null }

  const sofaPanel = <div data-coach="studio-body" className="h-full"><StudioSofaPanel products={products} categories={categories} selectedId={productId} profile={profile} onSelect={pickSofa} onLook={(id) => setLook({ kind: 'sofa', id })} /></div>
  const layoutPanel = product && modular ? <div data-coach="studio-body"><ArrangementPicker product={product} selectedId={product.modular?.arrangements.some((x) => x.id === arrangementId) ? arrangementId : ''} mirror={mirror} roomCm={roomCm} onSelect={pickArrangementId} onMirror={setMirror} /></div> : null
  const fabricPanel = <div data-coach="studio-body" className="h-full"><StudioFabricPanel fabrics={fabrics} pool={visibleFabrics} collections={collections} selectedId={fabricId} profile={profile} onSelect={pickFabric} onLook={(id) => setLook({ kind: 'fabric', id })} /></div>
  const detailsPanel = (
    <div className="flex flex-col gap-3">
      {product && shownSide && !modular && (
        <div className="flex items-center gap-3 rounded-xl border border-border-soft bg-surface px-4 py-2">
          <RowIcon icon={FlipHorizontal2} />
          <span className="flex-1 text-label font-bold">سمت شزلون</span>
          <ToggleGroup type="single" value={shownSide} onValueChange={(v) => v && setMirror(v !== product.chaiseSide)} variant="outline" size="sm" spacing={0} aria-label="سمت شزلون در عکس">
            <ToggleGroupItem value="right" className="px-4">راست</ToggleGroupItem>
            <ToggleGroupItem value="left" className="px-4">چپ</ToggleGroupItem>
          </ToggleGroup>
        </div>
      )}
      {modular && (
        <div className="flex items-center gap-3 rounded-xl border border-border-soft bg-surface px-4 py-2">
          <RowIcon icon={FlipHorizontal2} />
          <span className="flex-1 text-label font-bold">چیدمان قرینه</span>
          <Switch checked={mirror} onCheckedChange={(on) => { hapticTick(); setMirror(on) }} aria-label="چیدمان قرینه" />
        </div>
      )}
      <button type="button" onClick={() => setSizing(true)} className="press flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border border-border-soft bg-surface px-4 py-2.5 text-start">
        <RowIcon icon={Ruler} />
        <span className="flex-1 text-label font-bold">اندازهٔ اتاق</span>
        <span className="text-caption text-text-muted">{profile.dimensions.length > 0 && profile.dimensions.width > 0 ? `${toFa(profile.dimensions.length)} × ${toFa(profile.dimensions.width)} متر · تغییر` : 'ننوشته‌اید · نوشتن'}</span>
      </button>
      <label htmlFor="studio-keep" className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-border-soft bg-surface px-4 py-2.5">
        <RowIcon icon={Eraser} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-label font-bold">مبل‌های فعلی اتاق برداشته شوند</span>
          <span className="text-caption text-text-muted">{keepExisting ? 'مبل‌های فعلی می‌مانند و مبل تازه کنارشان می‌نشیند' : 'مبل تازه جای مبل‌های فعلی می‌نشیند'}</span>
        </span>
        <Switch id="studio-keep" checked={!keepExisting} onCheckedChange={(on) => { hapticTick(); setKeepExisting(!on) }} aria-label="مبل‌های فعلی اتاق برداشته شوند" />
      </label>
      <NotesField id="studio-notes" notes={notes} onChange={setNotes} />
    </div>
  )

  // what has been chosen so far; a tap goes back to that question
  const chosen: { step: Step; label: string; swatch?: string }[] = []
  if (product && step !== 'sofa' && step !== 'layout') chosen.push({ step: 'sofa', label: product.name })
  if (modular && arrangement && step !== 'sofa' && step !== 'layout') chosen.push({ step: 'layout', label: `${arrangement.name}${mirror ? ' · قرینه' : ''}` })
  if (fabric && step === 'place') chosen.push({ step: 'fabric', label: fabric.name, swatch: fabric.hex })
  // the answers appear only on the last screen, where they add up to what will be built; each row is a way back to its choice
  const summary = chosen.length > 0 && product && (
    <div className="overflow-hidden rounded-xl border border-border-soft bg-surface shadow-raised" aria-label="انتخاب‌های شما">
      {/* a modular sofa is shown as the arrangement chosen (mirrored if asked), not as the catalog's one photo */}
      <div className="flex h-28 items-center justify-center bg-stage px-6">
        {modular && product.modular && arrangement
          ? <ArrangementPlan modular={product.modular} arrangement={arrangement} mirror={mirror} className="h-full max-w-full py-3" label={`چیدمان ${arrangement.name}${mirror ? '، قرینه' : ''}`} />
          : <ProductImage src={productCover(product)} className="size-full object-contain mix-blend-multiply" />}
      </div>
      {chosen.map((c) => {
        const Icon = STEP_ICON[c.step]
        return (
          <button key={c.step} type="button" onClick={() => { hapticTick(); setStep(c.step) }} aria-label={`${c.label}؛ تغییر`} className="press flex min-h-12 w-full cursor-pointer items-center gap-3 border-t border-border-soft px-4 text-start">
            {c.swatch ? <span className="size-[18px] shrink-0 rounded-full border border-black/10" style={{ backgroundColor: c.swatch }} aria-hidden /> : <Icon className="size-[18px] shrink-0 text-text-secondary" aria-hidden />}
            <span className="w-14 shrink-0 text-caption text-text-muted">{STEP_NAME[c.step]}</span>
            <span className="min-w-0 flex-1 truncate text-label font-bold">{c.label}</span>
            <ChevronLeft className="size-4 shrink-0 text-text-muted" aria-hidden />
          </button>
        )
      })}
    </div>
  )

  const notice = photoHint && step === 'sofa' && (
    <p className="flex items-start gap-2 rounded-xl border border-border-soft bg-surface px-3 py-2.5 text-caption text-text-secondary">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-brass-600" aria-hidden />
      <span className="min-w-0 flex-1">{photoHint}</span>
    </p>
  )

  const question: Record<Step, { title: string; hint?: string }> = {
    sofa: { title: 'کدام مبل را دوست دارید؟', hint: 'روی مبل بزنید تا انتخاب شود؛ ذره‌بین آن را بزرگ نشان می‌دهد' },
    layout: { title: `${product?.name ?? 'مبل'} را چطور بچینیم؟`, hint: 'روی چیدمان مورد نظر بزنید' },
    fabric: { title: 'کدام پارچه؟', hint: 'روی پارچه بزنید تا انتخاب شود؛ ذره‌بین آن را بزرگ نشان می‌دهد' },
    place: { title: 'جای مبل', hint: 'روی عکس بزنید و در صورت نیاز جهت مبل را بچرخانید؛ یا همین‌طور ادامه دهید' },
  }
  // the head of every screen: back, how far along, and the one question; with the photo folded, a small picture of it that opens it again
  const head = (
    <div className="flex items-start gap-3">
      {index > 0 && (
        <button type="button" onClick={back} aria-label="قدم قبل" className="press flex size-11 shrink-0 max-md:hidden cursor-pointer items-center justify-center rounded-full border border-border-soft bg-surface text-text-primary">
          <ArrowRight className="size-[18px]" aria-hidden />
        </button>
      )}
      <div key={`q-${step}`} className="rise-in flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-2 text-caption text-text-muted">
          <span aria-live="polite">قدم {toFa(index + 1)} از {toFa(steps.length)}</span>
          <span className="flex gap-1" aria-hidden>
            {steps.map((st, i) => <span key={st} className={cn('h-1 w-5 rounded-full transition-colors duration-300', i <= index ? 'bg-brand-green' : 'bg-border-soft')} />)}
          </span>
        </div>
        <h2 className="text-h3">{question[step].title}</h2>
        {question[step].hint && <p className="text-caption text-text-muted">{question[step].hint}</p>}
      </div>
      {folded && !isDesktop && (
        <button type="button" onClick={() => { hapticTick(); setFolded(false) }} aria-label="نمایش عکس اتاق" className="press rise-in size-11 shrink-0 cursor-pointer overflow-hidden rounded-md border border-border-soft shadow-xs">
          <img src={roomImage} alt="" draggable={false} className="size-full object-cover" />
        </button>
      )}
    </div>
  )

  // the last screen: optional things folded away, so the way to the button is clear
  const placeBody = (
    <div className="flex flex-col gap-3">
      {summary}
      <button type="button" aria-expanded={more} onClick={() => { hapticTick(); setMore((m) => !m) }} className="press flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border border-border-soft bg-surface px-4 py-2.5 text-start">
        <RowIcon icon={SlidersHorizontal} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-label font-bold">گزینه‌های بیشتر</span>
          <span className="truncate text-caption text-text-muted">مبل‌های فعلی، اندازهٔ اتاق، یادداشت</span>
        </span>
        <ChevronDown className={cn('size-5 shrink-0 text-text-muted transition-transform duration-300', more && 'rotate-180')} aria-hidden />
      </button>
      {more && <div className="rise-in">{detailsPanel}</div>}
    </div>
  )

  const body = step === 'sofa' ? sofaPanel : step === 'layout' ? layoutPanel : step === 'fabric' ? fabricPanel : placeBody

  const buildButton = (
    <div className="mt-auto flex w-full shrink-0 flex-col gap-2">
      {freeQuota && <p className="px-1 text-center text-caption text-text-muted" aria-live="polite">{freeQuota.left > 0 ? `${toFa(freeQuota.left)} تصویر رایگان` : 'نیاز به ثبت‌نام'}</p>}
      <Button data-coach="studio-build" size="lg" className="btn-luxe w-full" onClick={build} disabled={building || !product || !fabric}>
        <Armchair aria-hidden /> دیدن در اتاق من
      </Button>
    </div>
  )

  const clearSpot = spot && step === 'place' && (
    <Button type="button" variant="outline" size="sm" onClick={() => { hapticTick(); setSpot(undefined) }} className="mx-auto w-fit">
      برگرداندن به جای پیشنهادی
    </Button>
  )

  // The photo and, on the last step, the sofa set down in it. It sits in a box of exactly its own shape.
  const photoBox = (
    <img ref={room} src={roomImage} alt="عکس اتاق شما" draggable={false} onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || 4 / 3)} className="absolute inset-0 size-full object-cover" />
  )
  const spotLayer = step === 'place' && product && (
    <SpotLayer
      image={room}
      spot={spot}
      onChange={setSpot}
      pieceName={`${product.name}${arrangement ? ` · ${arrangement.name}` : ''}`}
      pieceImage={productCover(product)}
      hint={`«${product.name}» کجا باشد؟ روی عکس بزنید`}
      hintClassName="bottom-3"
    />
  )
  // what can be done with the photo, under it and never on it
  const photoActions = (
    <div className="glass-card grid w-full grid-cols-3 gap-1 rounded-xl p-1.5">
      <button type="button" onClick={() => setZoom(true)} className={photoAction}><Maximize2 className="size-4 text-text-secondary" aria-hidden /> بزرگ‌نمایی</button>
      <RoomPhotoButton flat className={cn(photoAction, 'size-auto w-auto text-caption! font-semibold!')} />
      <button type="button" onClick={save} disabled={saving} className={photoAction}><Bookmark className="size-4 text-text-secondary" aria-hidden /> ذخیره</button>
    </div>
  )

  // where the project stands: every choice made so far, and what is still open; a finished row leads back to its choice
  const place = step === 'place'
  const chosenLayout = Boolean(product?.modular?.arrangements.some((x) => x.id === arrangementId))
  const statusRows: { key: Step | 'room'; icon: LucideIcon; label: string; value: string; done: boolean; current: boolean }[] = [
    { key: 'room', icon: ImagePlus, label: 'اتاق', value: photo?.isSample ? photo.label : 'عکس شما', done: true, current: false },
    { key: 'sofa', icon: Armchair, label: 'مبل', value: product?.name ?? 'انتخاب نشده', done: Boolean(product), current: step === 'sofa' },
    ...(modular ? [{ key: 'layout' as const, icon: Blocks, label: 'چیدمان', value: chosenLayout && arrangement ? arrangement.name : 'انتخاب نشده', done: chosenLayout, current: step === 'layout' }] : []),
    { key: 'fabric', icon: Palette, label: 'پارچه', value: fabric?.name ?? 'انتخاب نشده', done: Boolean(fabric), current: step === 'fabric' },
    { key: 'place', icon: MapPin, label: 'جای مبل', value: spot ? (spot.turn !== undefined ? `روی عکس · ${turnDirectionLabel(spot.turn)}` : 'روی عکس مشخص شد') : place ? 'پیشنهاد خودکار' : 'در قدم آخر', done: Boolean(spot), current: place },
  ]
  const statusBar = (
    <section aria-label="وضعیت پروژه" className="glass-card flex flex-col gap-3 rounded-xl p-4">
      <header className="flex items-center justify-between gap-3">
        <h3 className="text-label font-bold">وضعیت پروژه</h3>
        <span className="text-caption tabular-nums text-text-muted">{toFa(statusRows.filter((r) => r.done).length)} از {toFa(statusRows.length)}</span>
      </header>
      <ol className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {statusRows.map((r) => {
          const go = r.key !== 'room' && r.key !== step && (r.done || steps.includes(r.key))
          const Body = go ? 'button' : 'div'
          return (
            <li key={r.key} className="min-w-0">
              <Body
                {...(go ? { type: 'button' as const, onClick: () => { hapticTick(); setStep(r.key as Step) } } : {})}
                className={cn('flex w-full min-w-0 items-center gap-2.5 rounded-md border px-3 py-2 text-start', r.current ? 'border-brand-green bg-accent' : 'border-border-soft', go && 'press cursor-pointer hover:bg-accent')}
              >
                <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full', r.done ? 'bg-brand-green text-white' : r.current ? 'border-2 border-brand-green' : 'border border-border-default text-text-muted')} aria-hidden>
                  {r.done ? <Check className="size-3.5" /> : <r.icon className={cn('size-3', r.current && 'text-brand-green')} />}
                </span>
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="text-micro text-text-muted">{r.label}</span>
                  <span className={cn('truncate text-label', r.done ? 'font-bold' : 'font-normal text-text-secondary')}>{r.value}</span>
                </span>
              </Body>
            </li>
          )
        })}
      </ol>
    </section>
  )

  // one short guide per screen: the help button replays it, and only the last screen opens it by itself
  const guides: Record<Step, Parameters<typeof Coach>[0]['steps']> = {
    sofa: [{ target: 'studio-body', title: 'مبل را انتخاب کنید', text: 'روی مبل مورد نظر بزنید. همان لحظه به قدم بعد می‌روید.', gesture: 'tap', interactive: true, advanceOnClick: true }],
    layout: [{ target: 'studio-body', title: 'چیدمان را انتخاب کنید', text: 'اگر چیدمان باید برعکس باشد، اول «قرینه» را بزنید؛ بعد روی چیدمان بزنید.', gesture: 'tap', interactive: true, advanceOnClick: true }],
    fabric: [{ target: 'studio-body', title: 'پارچه را انتخاب کنید', text: 'روی هر پارچه بزنید. برای پیدا کردن سریع‌تر، نام یا کد پارچه را بنویسید.', gesture: 'tap', interactive: true, advanceOnClick: true }],
    place: [
      { target: 'studio-stage', title: 'جایش را نشان بدهید', text: 'اگر جای مشخصی مدنظر دارید، روی کف اتاق بزنید. اگر نزنید، جای مناسب خودکار انتخاب می‌شود.', gesture: 'tap', gestureAt: { x: 0.5, y: 0.72 }, interactive: true, done: Boolean(spot) },
      { target: 'studio-build', title: 'همه‌چیز آماده است', text: 'این دکمه مبل را در عکس اتاق شما می‌سازد؛ معمولاً کمتر از یک دقیقه.', gesture: 'tap', interactive: true, advanceOnClick: true },
    ],
  }

  // the large view of a sofa or a cloth, opened from the magnifier on its card
  const lookedProduct = look?.kind === 'sofa' ? products?.find((p) => p.id === look.id) : undefined
  const lookedFabric = look?.kind === 'fabric' ? fabrics?.find((f) => f.id === look.id) : undefined
  const largeView = (lookedProduct || lookedFabric) && (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 max-sm:pt-[calc(3.5rem+env(safe-area-inset-top))] sm:items-center">
      <div className="relative h-full w-full overflow-hidden bg-surface max-sm:rounded-t-2xl sm:h-[min(86dvh,760px)] sm:max-w-[34rem] sm:rounded-2xl md:h-[min(80dvh,660px)] md:max-w-4xl">
        {lookedProduct && (
          <SofaQuickLook product={lookedProduct} reasons={[]} selected={lookedProduct.id === productId} origin={{ x: 270, y: 380 }} onClose={() => setLook(null)} onChoose={() => pickSofa(lookedProduct.id)} />
        )}
        {lookedFabric && (
          <FabricQuickLook
            fabric={lookedFabric}
            collection={collections.find((c) => c.id === lookedFabric.collectionId)}
            similar={similarFabrics(lookedFabric, visibleFabrics, 8)}
            selected={lookedFabric.id === fabricId}
            forName={product?.name}
            origin={{ x: 270, y: 380 }}
            onClose={() => setLook(null)}
            onChoose={() => pickFabric(lookedFabric.id)}
            onOpenSimilar={(f) => setLook({ kind: 'fabric', id: f.id })}
          />
        )}
      </div>
    </div>
  )

  const overlays = (
    <>
      <Coach key={step} id={`studio-${step}`} enabled={!building} auto={step === 'place'} steps={guides[step]} />
      <GenerationOverlay open={building} progress={progress} roomUrl={roomImage} product={product} fabric={fabric} />
      <Dialog open={sizing} onOpenChange={setSizing}>
        <DialogContent dir="rtl" lang="fa" className="gap-4 sm:max-w-lg">
          <DialogTitle className="text-h3 font-bold">اندازهٔ اتاق</DialogTitle>
          <DialogDescription className="text-label text-text-muted">تا هشدار بدهیم اگر مبل برای اتاق شما بزرگ است.</DialogDescription>
          <RoomSizer value={profile.dimensions} onChange={(dimensions) => useProjectStore.getState().patchProfile({ dimensions })} />
          <Button size="lg" onClick={() => setSizing(false)}>ذخیره</Button>
        </DialogContent>
      </Dialog>
      <PhotoViewer open={zoom} onClose={() => setZoom(false)} src={roomImage} alt="عکس اتاق شما" title="عکس اتاق" />
      {largeView}
    </>
  )

  if (!photo) return <Navigate to="/start" replace />

  if (!isDesktop) {
    const lists = step === 'sofa' || step === 'fabric'
    const cap = step === 'place' ? '42dvh' : '34dvh'
    return (
      <CustomerShell step={2} variant="flow" onBack={index > 0 ? { label: `قدم قبل (${STEP_NAME[steps[index - 1]]})`, run: back } : undefined}>
        <div className="flex h-dvh flex-col max-md:pt-[calc(3.5rem+env(safe-area-inset-top))] md:h-[calc(100dvh-4.25rem)] side:flex-row-reverse side:pt-0">
          {/* the room in a card of its own; it folds away (height and fade) while a list is scrolled down */}
          <div
            data-folded={folded}
            className="grid grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-500 ease-[var(--ease-spring)] data-[folded=true]:grid-rows-[0fr] data-[folded=true]:opacity-0 motion-reduce:transition-none side:block side:min-w-0 side:flex-1 side:overflow-y-auto side:opacity-100! side:p-4"
          >
            <div className="min-h-0 overflow-hidden">
              <div className="flex flex-col gap-3 px-4 pb-4 pt-1 side:p-0">
                <div className="relative aspect-(--ratio) max-h-(--cap) w-full overflow-hidden rounded-xl bg-ink shadow-raised side:max-h-[calc(100dvh-14rem)] side:bg-transparent side:shadow-media" style={{ '--ratio': ratio, '--cap': cap } as CSSProperties}>
                  <img src={roomImage} alt="" aria-hidden draggable={false} className="absolute inset-0 size-full scale-125 object-cover opacity-80 blur-2xl side:hidden" />
                  <FitBox ratio={ratio} className="side:rounded-xl">
                    {photoBox}
                    {spotLayer}
                  </FitBox>
                </div>
                {photoActions}
                <div className="hidden side:block">{statusBar}</div>
              </div>
            </div>
          </div>

          <div onScrollCapture={onSheetScroll} onTouchStart={onSheetTouchStart} onTouchMove={onSheetTouchMove} onTouchEnd={onSheetTouchEnd} onTouchCancel={onSheetTouchEnd} className="relative z-10 flex min-h-0 flex-1 flex-col gap-4 overflow-hidden rounded-t-2xl border border-b-0 border-border-soft bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.18)] side:w-[23.5rem] side:flex-none side:rounded-none side:border-y-0 side:border-e-0 side:shadow-none">
            {head}
            {notice}
            <div key={`b-${step}`} className={cn('rise-in overscroll-contain', lists ? 'min-h-52 flex-1 overflow-hidden' : step === 'layout' ? 'min-h-0 flex-1 overflow-y-auto scrollbar-none' : 'min-h-0 flex-1 overflow-y-auto scrollbar-none')}>
              {body}
            </div>
            {step === 'place' && (
              <div className="flex flex-col gap-3">
                {clearSpot}
                {buildButton}
              </div>
            )}
          </div>
        </div>
        {overlays}
      </CustomerShell>
    )
  }

  return (
    <CustomerShell step={2} variant="flow">
      <h1 className="sr-only">مبل و پارچه را انتخاب کنید</h1>
      {/* the panel on one side, and on the other the room, held in place with what can be done with it under it */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)] xl:grid-cols-[440px_minmax(0,1fr)] xl:gap-8">
        <aside data-anim="aside" className="h-[calc(100dvh-9rem)] min-h-[34rem] lg:sticky lg:top-24">
          <div className="glass-card flex h-full min-h-0 flex-col overflow-hidden rounded-2xl">
            <div className="flex min-h-0 flex-1 flex-col gap-4 p-5">
              {head}
              {notice}
              <div key={`b-${step}`} className={cn('rise-in min-h-0 flex-1 overscroll-contain', step === 'sofa' || step === 'fabric' ? 'overflow-hidden' : 'overflow-y-auto scrollbar-none')}>
                {body}
              </div>
            </div>
            {step === 'place' && <div className="flex shrink-0 flex-col gap-3 border-t border-border-soft/70 p-4">{clearSpot}{buildButton}</div>}
          </div>
        </aside>

        <section data-anim="head" aria-label="اتاق شما" className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-24">
          <div className="relative aspect-(--ratio) max-h-[calc(100dvh-23rem)] w-full" style={{ '--ratio': ratio } as CSSProperties}>
            <FitBox ratio={ratio} className="rounded-xl shadow-media ring-1 ring-border-soft">
              {photoBox}
              {spotLayer}
            </FitBox>
          </div>
          {step === 'place' && <p className="text-center text-label text-text-secondary">روی عکس بزنید تا جای مبل را نشان بدهید؛ می‌توانید آن را بکشید یا جهتش را بچرخانید</p>}
          {photoActions}
          {statusBar}
        </section>
      </div>
      {overlays}
    </CustomerShell>
  )
}
