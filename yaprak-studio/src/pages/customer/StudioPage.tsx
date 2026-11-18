import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Bookmark, Maximize2, Sparkles, X } from 'lucide-react'
import { PhotoViewer } from '@/components/Common/PhotoViewer'
import { Coach } from '@/components/Flow/Coach'
import { SlidingTabs } from '@/components/Flow/SlidingTabs'
import { RoomPhotoButton } from '@/components/Flow/RoomPhotoButton'
import { SpotLayer } from '@/components/Flow/SpotLayer'
import type { Spot } from '@/components/Flow/SpotLayer'
import { productCover } from '@/lib/catalog'
import { toast } from 'sonner'
import { GenerationOverlay } from '@/components/Customer/GenerationOverlay'
import { useFreeQuota } from '@/hooks/useFreeQuota'
import { useGenerate } from '@/hooks/useGenerate'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { NotesField } from '@/components/Customer/StudioPanels'
import { CatalogBrowser } from '@/components/Catalog/CatalogBrowser'
import { StudioFabricPanel, StudioSofaPanel } from '@/components/Catalog/StudioCatalogPanels'
import { ArrangementPicker } from '@/components/Catalog/ArrangementPicker'
import { isModular, pickArrangement } from '@/lib/modular'
import { useCatalogBrowse } from '@/components/Catalog/useCatalogBrowse'
import type { BrowseTab } from '@/components/Catalog/useCatalogBrowse'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { RoomSizer } from '@/components/Customer/RoomSizer'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { catalogService } from '@/services/catalog.service'
import { projectService } from '@/services/project.service'
import { useProjectStore } from '@/store/project.store'
import { toFa } from '@/utils/format'
import { useFlowNavigate } from '@/lib/flowNav'
import { hapticSuccess, hapticTick } from '@/lib/haptics'
import { cn } from '@/lib/utils'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import type { Fabric, FabricCollection, Product, ShopCategory } from '@/types/models'

type Panel = 'sofa' | 'layout' | 'fabric' | 'details'

const iconOnPhoto = 'press flex size-11 cursor-pointer items-center justify-center rounded-full text-text-primary hover:bg-surface'

/**
 * Choose and build, on one screen, like an app and not a form. The room stays in view and answers: the chosen sofa asks
 * where it should go, a tap on the floor sets it down, and it can be picked up and carried with the finger. The choices
 * sit in a dock in the thumb zone, one kind at a time, and the button always says what will be built.
 */
export function StudioPage() {
  const go = useFlowNavigate()
  const { title, photo, productId, fabricId, notes, keepExisting, mirror, arrangementId } = useProjectStore()
  const { selectProduct, selectFabric, setNotes, setKeepExisting, setMirror, setArrangement } = useProjectStore.getState()
  const isDesktop = useIsDesktop()

  const [products, setProducts] = useState<Product[] | null>(null)
  const [fabrics, setFabrics] = useState<Fabric[] | null>(null)
  const [categories, setCategories] = useState<ShopCategory[]>([])
  const [collections, setCollections] = useState<FabricCollection[]>([])
  const [browseCollection, setBrowseCollection] = useState<string | undefined>()
  const browse = useCatalogBrowse()
  const [zoom, setZoom] = useState(false)
  const [sizing, setSizing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [panel, setPanel] = useState<Panel>('sofa')
  /** Where the customer put the sofa (optional; without it the designer places it). */
  const [spot, setSpot] = useState<Spot | undefined>()
  const room = useRef<HTMLImageElement>(null)

  useEffect(() => {
    catalogService.getProducts().then(setProducts)
    catalogService.getFabrics().then(setFabrics)
    catalogService.getCategories().then(setCategories).catch(() => undefined)
    catalogService.getCollections().then(setCollections).catch(() => undefined)
  }, [])

  const product = products?.find((p) => p.id === productId)
  // a modular sofa is built as one of its arrangements, chosen on a panel of its own
  const modular = isModular(product)
  const arrangement = pickArrangement(product, arrangementId)
  const panels: Panel[] = modular ? ['sofa', 'layout', 'fabric', 'details'] : ['sofa', 'fabric', 'details']
  const fabric = fabrics?.find((f) => f.id === fabricId)

  const visibleFabrics = useMemo(
    () => (fabrics ?? []).filter((f) => !product || product.compatibleFabrics.length === 0 || product.compatibleFabrics.includes(f.id)),
    [fabrics, product]
  )

  // a sofa that cannot be made in the chosen cloth moves to the first one it can
  useEffect(() => {
    if (visibleFabrics.length > 0 && !visibleFabrics.some((f) => f.id === fabricId)) useProjectStore.getState().selectFabric(visibleFabrics[0].id)
  }, [visibleFabrics, fabricId])

  const { run, building, progress } = useGenerate(() => { hapticSuccess(); go('/result') })
  const freeQuota = useFreeQuota()
  // the chaise is offered on either side only for a sofa whose photos show which side it is on
  const shownSide = product?.chaiseSide ? (mirror ? (product.chaiseSide === 'left' ? 'right' : 'left') : product.chaiseSide) : undefined
  const build = () => run({ productId, fabricId, notes, action: 'place', mirror: (modular || Boolean(shownSide)) && mirror, arrangementId: arrangement?.id, keepExisting, spot })

  const save = async () => {
    hapticTick()
    setSaving(true)
    await projectService.saveProject(title)
    setSaving(false)
    toast.success('پروژه ذخیره شد')
  }

  const roomImage = photo?.url ?? '/images/room-studio.jpg'
  const profile = useProjectStore((s) => s.profile)
  const openBrowser = (tab: BrowseTab, collectionId?: string) => {
    setBrowseCollection(collectionId)
    browse.open(tab)
  }
  const pickSofa = (id: string) => {
    hapticTick()
    selectProduct(id)
    // a modular sofa asks for its arrangement next
    if (id !== productId && isModular(products?.find((p) => p.id === id))) setPanel('layout')
  }
  const roomCm = Math.max(profile.dimensions.length, profile.dimensions.width) * 100 || undefined
  const pickFabric = (id: string) => { hapticTick(); selectFabric(id) }

  const sofaPanel = <div data-coach="studio-sofas" className="h-full"><StudioSofaPanel row products={products} categories={categories} selectedId={productId} profile={profile} onSelect={pickSofa} onBrowse={openBrowser} /></div>
  const layoutPanel = product && modular ? <ArrangementPicker product={product} selectedId={arrangement?.id ?? ''} mirror={mirror} roomCm={roomCm} onSelect={setArrangement} onMirror={setMirror} /> : null
  const fabricPanel = <div data-coach="studio-fabrics" className="h-full"><StudioFabricPanel row fabrics={fabrics} pool={visibleFabrics} collections={collections} selectedId={fabricId} profile={profile} onSelect={pickFabric} onBrowse={openBrowser} /></div>
  const detailsPanel = (
    <div className="flex flex-col gap-3">
      {product && shownSide && !modular && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2">
          <span className="text-label font-bold">سمت شزلون</span>
          <ToggleGroup type="single" value={shownSide} onValueChange={(v) => v && setMirror(v !== product.chaiseSide)} variant="outline" size="sm" spacing={0} aria-label="سمت شزلون در عکس">
            <ToggleGroupItem value="right" className="px-4">راست</ToggleGroupItem>
            <ToggleGroupItem value="left" className="px-4">چپ</ToggleGroupItem>
          </ToggleGroup>
        </div>
      )}
      <button type="button" onClick={() => setSizing(true)} className="press flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2.5 text-start">
        <span className="text-label font-bold">اندازهٔ اتاق</span>
        <span className="text-caption text-text-muted">{profile.dimensions.length > 0 && profile.dimensions.width > 0 ? `${toFa(profile.dimensions.length)} × ${toFa(profile.dimensions.width)} متر · تغییر` : 'ننوشته‌اید · نوشتن'}</span>
      </button>
      <label htmlFor="studio-keep" className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2.5">
        <span className="flex min-w-0 flex-col">
          <span className="text-label font-bold">مبل‌های فعلی اتاق برداشته شوند</span>
          <span className="text-caption text-text-muted">{keepExisting ? 'مبل‌های فعلی می‌مانند و مبل تازه کنارشان می‌نشیند' : 'مبل تازه جای مبل‌های فعلی می‌نشیند'}</span>
        </span>
        <Switch id="studio-keep" checked={!keepExisting} onCheckedChange={(on) => { hapticTick(); setKeepExisting(!on) }} aria-label="مبل‌های فعلی اتاق برداشته شوند" />
      </label>
      <NotesField id="studio-notes" notes={notes} onChange={setNotes} />
    </div>
  )

  // what will be built, said right above the button
  const summary = (
    <span key={`${productId}-${arrangement?.id}-${fabricId}`} className="rise-in flex min-w-0 items-center gap-2 text-label">
      <span className="size-5 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: fabric?.hex }} aria-hidden />
      <span className="truncate"><b className="font-bold">{product?.name ?? '—'}{arrangement ? ` · ${arrangement.name}` : ''}</b> · {fabric?.name ?? '—'}</span>
    </span>
  )
  const buildButton = (
    <div className="mt-auto flex w-full shrink-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-3 px-1" aria-live="polite">
        {summary}
        {freeQuota && <span className="shrink-0 text-caption text-text-muted">{freeQuota.left > 0 ? `${toFa(freeQuota.left)} تصویر رایگان` : 'نیاز به ثبت‌نام'}</span>}
      </div>
      <Button data-coach="studio-build" size="lg" className="btn-luxe w-full" onClick={build} disabled={building || !product || !fabric}>
        <Sparkles aria-hidden /> دیدن در اتاق من
      </Button>
    </div>
  )

  const clearSpot = spot && (
    <button type="button" onClick={() => { hapticTick(); setSpot(undefined) }} aria-label="برگرداندن به جای پیشنهادی" className="glass-dark press rise-in absolute bottom-3 start-3 z-10 flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full pe-4 ps-3 text-caption font-semibold text-white max-md:bottom-8 short:bottom-3!">
      <X className="size-4" aria-hidden /> جای پیشنهادی
    </button>
  )

  const stage = (className: string) => (
    <div data-coach="studio-stage" className={cn('room-stage relative overflow-hidden bg-ink', className)}>
      <img ref={room} src={roomImage} alt="عکس اتاق شما" draggable={false} className="absolute inset-0 size-full object-cover" />
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/30 to-transparent lg:hidden" />
      <SpotLayer
        image={room}
        spot={spot}
        onChange={setSpot}
        pieceName={product ? `${product.name}${arrangement ? ` · ${arrangement.name}` : ''}` : 'مبل'}
        pieceImage={product ? productCover(product) : undefined}
        hint={product ? `«${product.name}» کجا باشد؟ روی عکس بزنید` : undefined}
        hintClassName="max-md:bottom-8 short:bottom-4!"
      />
      <div className="absolute end-3 top-[calc(4rem+env(safe-area-inset-top))] z-10 flex flex-col gap-2 md:top-3">
        <button type="button" aria-label="نمایش بزرگ‌تر عکس" onClick={() => setZoom(true)} className={cn(iconOnPhoto, 'glass')}><Maximize2 className="size-[18px]" aria-hidden /></button>
        <button type="button" aria-label="ذخیرهٔ پروژه" onClick={save} disabled={saving} className={cn(iconOnPhoto, 'glass lg:hidden')}><Bookmark className="size-[18px]" aria-hidden /></button>
        <RoomPhotoButton iconOnly />
      </div>
      {clearSpot}
    </div>
  )

  const overlays = (
    <>
      <Coach
        id="studio"
        enabled={!building}
        steps={[
          { target: 'studio-sofas', title: 'مبل را انتخاب کنید', text: 'مبل‌ها را با انگشت کنار بزنید و روی هر کدام بزنید. پیشنهادها به اندازهٔ اتاق شماست.', gesture: 'tap', interactive: true, advanceOnClick: true, onEnter: () => setPanel('sofa') },
          { target: 'studio-stage', title: 'جایش را نشان بدهید', text: 'روی کف اتاق بزنید تا مبل همان‌جا بنشیند. اگر نزنید، جای مناسب خودکار انتخاب می‌شود.', gesture: 'tap', gestureAt: { x: 0.5, y: 0.72 }, interactive: true, done: Boolean(spot) },
          { target: 'studio-stage', title: 'می‌توانید جابه‌جایش کنید', text: 'مبل را با انگشت بگیرید و هر جا خواستید بکشید.', gesture: 'drag', gestureOn: '[data-spot-pin]', gestureAt: { x: 0.5, y: 0.72 }, interactive: true },
          { target: 'tab-fabric', title: 'حالا نوبت پارچه است', text: 'روی «پارچه» بزنید.', gesture: 'tap', interactive: true, done: panel === 'fabric' },
          { target: 'studio-fabrics', title: 'پارچه را انتخاب کنید', text: 'روی هر پارچه بزنید. برای دیدن همهٔ پارچه‌ها، تا ته ردیف بروید.', gesture: 'tap', interactive: true, advanceOnClick: true, onEnter: () => setPanel('fabric') },
          { target: 'studio-build', title: 'همه‌چیز آماده است', text: 'این دکمه مبل را در عکس اتاق شما می‌سازد؛ معمولاً کمتر از یک دقیقه.', gesture: 'tap', interactive: true, advanceOnClick: true },
        ]}
      />
      <GenerationOverlay open={building} progress={progress} roomUrl={roomImage} product={product} fabric={fabric} />
      <Dialog open={sizing} onOpenChange={setSizing}>
        <DialogContent dir="rtl" lang="fa" className="gap-4 sm:max-w-lg">
          <DialogTitle className="text-h3 font-bold">اندازهٔ اتاق</DialogTitle>
          <DialogDescription className="text-label text-text-muted">تا مبل‌هایی پیشنهاد بدهیم که درست جا می‌شوند.</DialogDescription>
          <RoomSizer value={profile.dimensions} onChange={(dimensions) => useProjectStore.getState().patchProfile({ dimensions })} />
          <Button size="lg" onClick={() => setSizing(false)}>ذخیره</Button>
        </DialogContent>
      </Dialog>
      <PhotoViewer open={zoom} onClose={() => setZoom(false)} src={roomImage} alt="عکس اتاق شما" title="عکس اتاق" />
      {browse.tab && (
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
          productId={productId}
          fabricId={fabricId}
          onSelectProduct={selectProduct}
          onSelectFabric={selectFabric}
          primaryLabel="انتخاب و ادامه"
          onPrimary={browse.close}
          initialCollectionId={browseCollection}
        />
      )}
    </>
  )

  if (!photo) return <Navigate to="/start" replace />

  if (!isDesktop) {
    const index = Math.max(0, panels.indexOf(panel))
    const n = panels.length
    return (
      <CustomerShell step={3} variant="flow">
        <div className="flex h-dvh flex-col side:flex-row-reverse md:h-[calc(100dvh-4.25rem)]">
          {stage('min-h-40 min-w-0 flex-1')}

          <div className="room-sheet relative z-10 -mt-5 flex shrink-0 flex-col gap-3 overflow-y-auto rounded-t-[1.75rem] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_32px_rgba(0,0,0,0.12)] side:mt-0 side:w-[23.5rem] side:rounded-none side:shadow-none">
            <SlidingTabs
              label="مبل، پارچه یا جزئیات"
              value={panels[index]}
              onChange={setPanel}
              options={[{ value: 'sofa' as Panel, label: 'مبل' }, ...(modular ? [{ value: 'layout' as Panel, label: 'چیدمان' }] : []), { value: 'fabric' as Panel, label: 'پارچه' }, { value: 'details' as Panel, label: 'جزئیات', done: Boolean(notes.trim()) }]}
            />
            {/* all three stay mounted, so a swiped row keeps its place; a right-to-left track moves right to bring the next one in */}
            <div className="-mx-4 shrink-0 overflow-hidden side:min-h-[200px] side:flex-1">
              <div className="flex transition-transform duration-500 ease-[var(--ease-spring)] motion-reduce:transition-none" style={{ width: `${n * 100}%`, transform: `translateX(${(index * 100) / n}%)` }}>
                {panels.map((p) => (
                  <div key={p} role="tabpanel" inert={p !== panels[index]} style={{ width: `${100 / n}%` }} className={cn('h-[min(42dvh,360px)] px-4 side:h-full', p === 'details' || p === 'layout' ? 'overflow-y-auto overscroll-contain scrollbar-none' : 'overflow-hidden')}>
                    {p === 'sofa' ? sofaPanel : p === 'layout' ? layoutPanel : p === 'fabric' ? fabricPanel : detailsPanel}
                  </div>
                ))}
              </div>
            </div>
            {buildButton}
          </div>
        </div>
        {overlays}
      </CustomerShell>
    )
  }

  return (
    <CustomerShell step={3} variant="flow">
      {/* the room stays in view; the choices scroll by themselves, and the button never leaves the panel */}
      <div className="grid h-[calc(100dvh-8.5rem)] min-h-[34rem] grid-cols-1 gap-6 lg:grid-cols-[400px_minmax(0,1fr)] xl:grid-cols-[440px_minmax(0,1fr)] xl:gap-8">
        <aside data-anim="aside" className="min-h-0">
          <Card className="h-full min-h-0 gap-0 overflow-hidden rounded-2xl border-border-soft p-0 shadow-raised">
            {/* the same four steps as on a phone, as tabs: one thing at a time, the list fills the panel and «see all» stays under it */}
            <div className="flex min-h-0 flex-1 flex-col gap-4 p-5">
              <SlidingTabs
                label="مبل، چیدمان، پارچه یا جزئیات"
                value={panels[Math.max(0, panels.indexOf(panel))]}
                onChange={setPanel}
                options={panels.map((p) => ({ value: p, label: { sofa: 'مبل', layout: 'چیدمان', fabric: 'پارچه', details: 'جزئیات' }[p], ...(p === 'details' ? { done: Boolean(notes.trim()) } : {}) }))}
              />
              <p className="text-caption text-text-muted" aria-live="polite">
                {panel === 'sofa' && `${toFa(products?.length ?? 0)} مدل · پیشنهادها به اندازهٔ اتاق شما`}
                {panel === 'layout' && 'چیدمان‌ها از بالا و با اندازهٔ واقعی'}
                {panel === 'fabric' && (product ? `پارچه‌های ${product.name}` : 'پارچه را انتخاب کنید')}
                {panel === 'details' && 'اختیاری؛ برای سفارش خاص یا جای مبل'}
              </p>
              <div className={cn('min-h-0 flex-1 overscroll-contain', panel === 'details' || panel === 'layout' ? 'overflow-y-auto scrollbar-none' : 'overflow-hidden')}>
                {panel === 'sofa' ? sofaPanel : panel === 'layout' ? layoutPanel : panel === 'fabric' ? fabricPanel : detailsPanel}
              </div>
            </div>
            <div className="flex shrink-0 flex-col gap-2 border-t border-border-soft bg-surface p-4">{buildButton}</div>
          </Card>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-col gap-4">
          <header data-anim="head" className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="truncate text-h2">مبل و پارچه را انتخاب کنید</h1>
              <p className="text-body text-text-secondary">روی عکس بزنید تا جای مبل را نشان بدهید؛ می‌توانید آن را بکشید و جابه‌جا کنید.</p>
            </div>
            <Button variant="outline" onClick={save} disabled={saving}>
              <Bookmark aria-hidden /> {saving ? 'در حال ذخیره…' : 'ذخیرهٔ پروژه'}
            </Button>
          </header>
          {stage('min-h-0 flex-1 rounded-2xl shadow-media ring-1 ring-border-soft')}
        </div>
      </div>
      {overlays}
    </CustomerShell>
  )
}
