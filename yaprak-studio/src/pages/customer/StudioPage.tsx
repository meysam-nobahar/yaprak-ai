import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Bookmark, Maximize2, NotebookPen, Palette, Sofa, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { GenerationOverlay } from '@/components/Customer/GenerationOverlay'
import { useFreeQuota } from '@/hooks/useFreeQuota'
import { useGenerate } from '@/hooks/useGenerate'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { NotesField } from '@/components/Customer/StudioPanels'
import { CatalogBrowser } from '@/components/Catalog/CatalogBrowser'
import { StudioFabricPanel, StudioSofaPanel } from '@/components/Catalog/StudioCatalogPanels'
import { useCatalogBrowse } from '@/components/Catalog/useCatalogBrowse'
import type { BrowseTab } from '@/components/Catalog/useCatalogBrowse'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { catalogService } from '@/services/catalog.service'
import { projectService } from '@/services/project.service'
import { useProjectStore } from '@/store/project.store'
import { toFa } from '@/utils/format'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import type { Fabric, FabricCollection, Product, ShopCategory } from '@/types/models'

export function StudioPage() {
  const navigate = useNavigate()
  const { title, photo, productId, fabricId, notes } = useProjectStore()
  const { selectProduct, selectFabric, setNotes } = useProjectStore.getState()
  const isDesktop = useIsDesktop()

  const [products, setProducts] = useState<Product[] | null>(null)
  const [fabrics, setFabrics] = useState<Fabric[] | null>(null)
  const [categories, setCategories] = useState<ShopCategory[]>([])
  const [collections, setCollections] = useState<FabricCollection[]>([])
  const [browseCollection, setBrowseCollection] = useState<string | undefined>()
  const browse = useCatalogBrowse()
  const [tab, setTab] = useState('fabric')
  const [zoom, setZoom] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    catalogService.getProducts().then(setProducts)
    catalogService.getFabrics().then(setFabrics)
    catalogService.getCategories().then(setCategories).catch(() => undefined)
    catalogService.getCollections().then(setCollections).catch(() => undefined)
  }, [])

  const product = products?.find((p) => p.id === productId)
  const fabric = fabrics?.find((f) => f.id === fabricId)

  const visibleFabrics = useMemo(
    () =>
      (fabrics ?? []).filter((f) => !product || product.compatibleFabrics.length === 0 || product.compatibleFabrics.includes(f.id)),
    [fabrics, product]
  )

  useEffect(() => {
    if (visibleFabrics.length > 0 && !visibleFabrics.some((f) => f.id === fabricId)) {
      useProjectStore.getState().selectFabric(visibleFabrics[0].id)
    }
  }, [visibleFabrics, fabricId])

  const { run, building, progress } = useGenerate(() => navigate('/result'))
  const freeQuota = useFreeQuota()
  const build = () => run({ productId, fabricId, notes })

  // "see it in my room" from the suggestions: the first preview starts without another screen of choices
  const autoBuild = Boolean((useLocation().state as { autoBuild?: boolean } | null)?.autoBuild)
  const autoStarted = useRef(false)
  useEffect(() => {
    if (!autoBuild || autoStarted.current || !photo || !products || !fabrics || visibleFabrics.length === 0) return
    autoStarted.current = true
    navigate('/studio', { replace: true, state: null })
    const s = useProjectStore.getState()
    void run({ productId: s.productId, fabricId: visibleFabrics.some((f) => f.id === s.fabricId) ? s.fabricId : visibleFabrics[0].id, notes: s.notes })
  }, [autoBuild, photo, products, fabrics, visibleFabrics, navigate, run])

  const save = async () => {
    setSaving(true)
    await projectService.saveProject(title)
    setSaving(false)
    toast.success('پروژه ذخیره شد')
  }

  const roomImage = photo?.url ?? '/images/room-studio.jpg'
  const selectionLabel = `${product?.name ?? '—'} · ${fabric?.name ?? '—'}`

  const profile = useProjectStore((s) => s.profile)
  const openBrowser = (tab: BrowseTab, collectionId?: string) => {
    setBrowseCollection(collectionId)
    browse.open(tab)
  }
  const sofa = <StudioSofaPanel products={products} selectedId={productId} profile={profile} onSelect={selectProduct} onBrowse={openBrowser} />
  const fabricPanel = <StudioFabricPanel fabrics={fabrics} pool={visibleFabrics} collections={collections} selectedId={fabricId} profile={profile} onSelect={selectFabric} onBrowse={openBrowser} />
  const notesField = <NotesField notes={notes} onChange={setNotes} />

  const buildButton = (
    <div className="flex w-full flex-col gap-2">
      <Button size="lg" className="w-full" onClick={build} disabled={building}>
        <Sparkles aria-hidden /> ساخت پیش‌نمایش روی عکس من
      </Button>
      {freeQuota && (
        <p className="text-center text-caption text-text-muted" aria-live="polite">
          {freeQuota.left > 0 ? `${toFa(freeQuota.left)} پیش‌نمایش رایگان باقی مانده است.` : 'پیش‌نمایش‌های رایگان تمام شد؛ برای ادامه ثبت‌نام کنید.'}
        </p>
      )}
    </div>
  )

  const buildDialog = <GenerationOverlay open={building} progress={progress} roomUrl={photo?.url ?? '/images/room-studio.jpg'} product={product} fabric={fabric} />

  const zoomDialog = (
    <Dialog open={zoom} onOpenChange={setZoom}>
      <DialogContent className="max-w-[min(96vw,1100px)] gap-0 overflow-hidden p-0 sm:max-w-[min(96vw,1100px)]" dir="rtl">
        <DialogTitle className="sr-only">عکس اتاق</DialogTitle>
        <DialogDescription className="sr-only">نمای بزرگ عکس اتاق شما</DialogDescription>
        <img src={roomImage} alt="عکس اتاق" className="max-h-[85dvh] w-full object-contain" />
      </DialogContent>
    </Dialog>
  )

  if (!photo) return <Navigate to="/start" replace />

  if (!isDesktop) {
    return (
      <CustomerShell step={4} variant="studio">
        <div className="flex h-[calc(100dvh-3.75rem-var(--bottom-nav-h))] flex-col bg-canvas">
          <div className="relative h-[32dvh] min-h-40 max-h-96 shrink-0 bg-surface-soft">
            <img src={roomImage} alt="عکس اتاق شما" className="size-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/40 to-transparent" aria-hidden />
            <Button variant="outline" size="icon" aria-label="ذخیره‌ی پروژه" onClick={save} disabled={saving} className="absolute start-3 top-3 rounded-full border-transparent bg-surface/85 backdrop-blur">
              <Bookmark aria-hidden />
            </Button>
            <Button variant="outline" size="icon" aria-label="نمایش بزرگ‌تر عکس" onClick={() => setZoom(true)} className="absolute end-3 top-3 rounded-full border-transparent bg-surface/85 backdrop-blur">
              <Maximize2 aria-hidden />
            </Button>
            <div className="glass absolute bottom-9 start-3 flex max-w-[calc(100%-1.5rem)] items-center gap-3 rounded-full py-1.5 pe-4 ps-1.5">
              <span className="size-8 shrink-0 rounded-full border border-white/70" style={{ backgroundColor: fabric?.hex }} aria-hidden />
              <span className="truncate text-label font-bold text-text-primary" aria-live="polite">{selectionLabel}</span>
            </div>
          </div>

          <div className="relative -mt-6 flex min-h-0 flex-1 flex-col rounded-t-3xl bg-card shadow-[0_-12px_32px_rgba(25,28,24,0.10)]">
            <span className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border" aria-hidden />
            <Tabs value={tab} onValueChange={setTab} dir="rtl" className="min-h-0 flex-1 gap-0">
              <TabsList variant="line" className="grid w-full grid-cols-3 border-b border-border-soft px-2 group-data-horizontal/tabs:h-14">
                <TabsTrigger value="sofa" className="h-14 gap-2 text-label"><Sofa className="size-[18px]" aria-hidden /> مبل</TabsTrigger>
                <TabsTrigger value="fabric" className="h-14 gap-2 text-label"><Palette className="size-[18px]" aria-hidden /> پارچه</TabsTrigger>
                <TabsTrigger value="notes" className="h-14 gap-2 text-label"><NotebookPen className="size-[18px]" aria-hidden /> ملاحظات</TabsTrigger>
              </TabsList>
              <TabsContent value="sofa" className="mx-auto min-h-0 w-full max-w-2xl overflow-y-auto px-4 pb-32 pt-5 scrollbar-none">{sofa}</TabsContent>
              <TabsContent value="fabric" className="mx-auto min-h-0 w-full max-w-2xl overflow-y-auto px-4 pb-32 pt-5 scrollbar-none">{fabricPanel}</TabsContent>
              <TabsContent value="notes" className="mx-auto min-h-0 w-full max-w-2xl overflow-y-auto px-4 pb-32 pt-5 scrollbar-none">{notesField}</TabsContent>
            </Tabs>
          </div>
        </div>

        <ActionBar spacer={false}>{buildButton}</ActionBar>
        {buildDialog}
        {zoomDialog}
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
            primaryLabel="ساخت پیش‌نمایش"
            onPrimary={() => { browse.close(); build() }}
            initialCollectionId={browseCollection}
          />
        )}
      </CustomerShell>
    )
  }

  return (
    <CustomerShell step={4} variant="studio">
      {/* one screen: the room stays in view on the left, choices live in a panel that scrolls by itself, and the build button never leaves the panel */}
      <div className="grid h-[calc(100dvh-8.5rem)] min-h-[34rem] grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[420px_minmax(0,1fr)] xl:gap-8">
        <aside data-anim="aside" className="min-h-0">
          <Card className="h-full min-h-0 gap-0 overflow-hidden rounded-[28px] border-border-soft p-0 shadow-[0_30px_60px_-40px_rgba(25,28,24,0.35)]">
            <Tabs value={tab} onValueChange={setTab} dir="rtl" className="min-h-0 flex-1 gap-0">
              <TabsList variant="line" className="grid w-full grid-cols-3 border-b border-border-soft px-2 group-data-horizontal/tabs:h-14">
                <TabsTrigger value="sofa" className="h-14 gap-2 text-label"><Sofa className="size-[18px]" aria-hidden /> مبل</TabsTrigger>
                <TabsTrigger value="fabric" className="h-14 gap-2 text-label"><Palette className="size-[18px]" aria-hidden /> پارچه</TabsTrigger>
                <TabsTrigger value="notes" className="h-14 gap-2 text-label"><NotebookPen className="size-[18px]" aria-hidden /> ملاحظات</TabsTrigger>
              </TabsList>
              <TabsContent value="sofa" className="min-h-0 overflow-y-auto p-5">{sofa}</TabsContent>
              <TabsContent value="fabric" className="min-h-0 overflow-y-auto p-5">{fabricPanel}</TabsContent>
              <TabsContent value="notes" className="min-h-0 overflow-y-auto p-5">{notesField}</TabsContent>
            </Tabs>
            <div className="flex shrink-0 flex-col gap-2 border-t border-border-soft bg-surface p-4">{buildButton}</div>
          </Card>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-col gap-4">
          <header data-anim="head" className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="truncate text-[24px] font-bold leading-[1.45]">{title}</h1>
              <p className="flex flex-wrap items-center gap-2 text-body text-text-secondary">
                <button type="button" onClick={() => setTab('sofa')} className="cursor-pointer rounded-full border border-border-soft bg-surface px-3.5 py-1.5 text-label font-semibold text-text-primary transition-colors hover:border-brand-green/40 hover:bg-leaf-soft">{product?.name ?? '—'}</button>
                <button type="button" onClick={() => setTab('fabric')} className="flex cursor-pointer items-center gap-2 rounded-full border border-border-soft bg-surface px-3.5 py-1.5 text-label font-semibold text-text-primary transition-colors hover:border-brand-green/40 hover:bg-leaf-soft">
                  <span className="size-3 rounded-full border border-white/70" style={{ backgroundColor: fabric?.hex }} aria-hidden /> {fabric?.name ?? '—'}
                </button>
              </p>
            </div>
            <Button variant="outline" onClick={save} disabled={saving}>
              <Bookmark aria-hidden /> {saving ? 'در حال ذخیره…' : 'ذخیره‌ی پروژه'}
            </Button>
          </header>

          <div data-anim="block" className="relative min-h-0 flex-1 overflow-hidden rounded-[28px] bg-surface-soft shadow-[0_40px_80px_-50px_rgba(25,28,24,0.6)] ring-1 ring-border-soft">
            <img src={roomImage} alt="عکس اتاق شما" className="absolute inset-0 size-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/35 to-transparent" aria-hidden />
            <div className="glass absolute bottom-4 start-4 flex items-center gap-3 rounded-full py-2 pe-5 ps-2">
              <span className="size-9 rounded-full border border-white/70" style={{ backgroundColor: fabric?.hex }} aria-hidden />
              <span className="text-label font-bold text-text-primary" aria-live="polite">{selectionLabel}</span>
            </div>
            <Button variant="outline" size="icon" aria-label="نمایش بزرگ‌تر عکس" onClick={() => setZoom(true)} className="absolute end-4 top-4 rounded-full border-transparent bg-surface/85 backdrop-blur">
              <Maximize2 aria-hidden />
            </Button>
          </div>
        </div>
      </div>

      {buildDialog}
      {zoomDialog}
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
          primaryLabel="ساخت پیش‌نمایش"
          onPrimary={() => { browse.close(); build() }}
          initialCollectionId={browseCollection}
        />
      )}
    </CustomerShell>
  )
}
