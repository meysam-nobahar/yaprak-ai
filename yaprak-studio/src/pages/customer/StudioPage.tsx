import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Bookmark, Maximize2, Sparkles } from 'lucide-react'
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
import { catalogService } from '@/services/catalog.service'
import { projectService } from '@/services/project.service'
import { useProjectStore } from '@/store/project.store'
import { toFa } from '@/utils/format'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import type { Fabric, FabricCollection, Product, ShopCategory } from '@/types/models'

/** One numbered part of the page: sofa, fabric, placement. */
function Part({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="flex items-center gap-2 text-body-lg font-bold">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-leaf-soft text-caption font-bold text-brand-green">{toFa(n)}</span>
          {title}
        </h2>
        {hint && <span className="truncate text-caption text-text-muted">{hint}</span>}
      </header>
      {children}
    </section>
  )
}

/**
 * Choose and build, on one screen: the room stays in view, the sofa and the fabric are a swipe away, the placement note
 * sits right above the button, and the button says exactly what will be built.
 */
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
    () => (fabrics ?? []).filter((f) => !product || product.compatibleFabrics.length === 0 || product.compatibleFabrics.includes(f.id)),
    [fabrics, product]
  )

  // a sofa that cannot be made in the chosen cloth moves to the first one it can
  useEffect(() => {
    if (visibleFabrics.length > 0 && !visibleFabrics.some((f) => f.id === fabricId)) useProjectStore.getState().selectFabric(visibleFabrics[0].id)
  }, [visibleFabrics, fabricId])

  const { run, building, progress } = useGenerate(() => navigate('/result'))
  const freeQuota = useFreeQuota()
  const build = () => run({ productId, fabricId, notes })

  const save = async () => {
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
  const jumpToNotes = () => {
    const el = document.getElementById('studio-notes')
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setTimeout(() => (el as HTMLTextAreaElement | null)?.focus(), 350)
  }

  const parts = (
    <div className="flex flex-col gap-8">
      <Part n={1} title="مبل" hint="پیشنهادها به اندازهٔ اتاق شما">
        <StudioSofaPanel row products={products} selectedId={productId} profile={profile} onSelect={selectProduct} onBrowse={openBrowser} />
        <button type="button" onClick={jumpToNotes} className="inline-flex min-h-10 w-fit cursor-pointer items-center text-label font-semibold text-brand-green underline-offset-4 hover:underline">
          اگر نیاز به تغییری در عکس دارید، از بخش ۳ بنویسید
        </button>
      </Part>
      <Part n={2} title="پارچه" hint={product ? `پارچه‌های ${product.name}` : undefined}>
        <StudioFabricPanel row fabrics={fabrics} pool={visibleFabrics} collections={collections} selectedId={fabricId} profile={profile} onSelect={selectFabric} onBrowse={openBrowser} />
      </Part>
      <Part n={3} title="توضیح برای چیدمان" hint="اختیاری">
        <NotesField id="studio-notes" notes={notes} onChange={setNotes} />
      </Part>
    </div>
  )

  // what will be built, said on the button itself
  const summary = (
    <span className="flex min-w-0 items-center gap-2 text-label">
      <span className="size-5 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: fabric?.hex }} aria-hidden />
      <span className="truncate"><b className="font-bold">{product?.name ?? '—'}</b> · {fabric?.name ?? '—'}</span>
    </span>
  )
  const buildButton = (
    <div className="flex w-full flex-col gap-2">
      <div className="flex items-center justify-between gap-3 px-1" aria-live="polite">
        {summary}
        {freeQuota && <span className="shrink-0 text-caption text-text-muted">{freeQuota.left > 0 ? `${toFa(freeQuota.left)} ساخت رایگان` : 'نیاز به ثبت‌نام'}</span>}
      </div>
      <Button size="lg" className="btn-luxe w-full" onClick={build} disabled={building || !product || !fabric}>
        <Sparkles aria-hidden /> ساخت تصویر در اتاق من
      </Button>
    </div>
  )

  const buildDialog = <GenerationOverlay open={building} progress={progress} roomUrl={roomImage} product={product} fabric={fabric} />
  const zoomDialog = (
    <Dialog open={zoom} onOpenChange={setZoom}>
      <DialogContent className="max-w-[min(96vw,1100px)] gap-0 overflow-hidden p-0 sm:max-w-[min(96vw,1100px)]" dir="rtl">
        <DialogTitle className="sr-only">عکس اتاق</DialogTitle>
        <DialogDescription className="sr-only">نمای بزرگ عکس اتاق شما</DialogDescription>
        <img src={roomImage} alt="عکس اتاق" className="max-h-[85dvh] w-full object-contain" />
      </DialogContent>
    </Dialog>
  )
  const browser = browse.tab && (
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
  )
  const photoButtons = (
    <>
      <Button variant="outline" size="icon" aria-label="ذخیره‌ی پروژه" onClick={save} disabled={saving} className="absolute start-3 top-3 rounded-full border-transparent bg-surface/85 backdrop-blur">
        <Bookmark aria-hidden />
      </Button>
      <Button variant="outline" size="icon" aria-label="نمایش بزرگ‌تر عکس" onClick={() => setZoom(true)} className="absolute end-3 top-3 rounded-full border-transparent bg-surface/85 backdrop-blur">
        <Maximize2 aria-hidden />
      </Button>
    </>
  )

  if (!photo) return <Navigate to="/start" replace />

  if (!isDesktop) {
    return (
      <CustomerShell step={3} variant="studio">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pb-6 pt-4">
          <div className="relative h-[26dvh] min-h-40 max-h-80 overflow-hidden rounded-3xl bg-surface-soft shadow-[0_24px_50px_-36px_rgba(25,28,24,0.6)]">
            <img src={roomImage} alt="عکس اتاق شما" className="size-full object-cover" />
            {photoButtons}
          </div>
          {parts}
        </div>
        <ActionBar>{buildButton}</ActionBar>
        {buildDialog}
        {zoomDialog}
        {browser}
      </CustomerShell>
    )
  }

  return (
    <CustomerShell step={3} variant="studio">
      {/* the room stays in view on the left; the choices scroll by themselves, and the button never leaves the panel */}
      <div className="grid h-[calc(100dvh-8.5rem)] min-h-[34rem] grid-cols-1 gap-6 lg:grid-cols-[400px_minmax(0,1fr)] xl:grid-cols-[440px_minmax(0,1fr)] xl:gap-8">
        <aside data-anim="aside" className="min-h-0">
          <Card className="h-full min-h-0 gap-0 overflow-hidden rounded-[28px] border-border-soft p-0 shadow-[0_30px_60px_-40px_rgba(25,28,24,0.35)]">
            <div className="min-h-0 flex-1 overflow-y-auto p-5 scrollbar-none">{parts}</div>
            <div className="flex shrink-0 flex-col gap-2 border-t border-border-soft bg-surface p-4">{buildButton}</div>
          </Card>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-col gap-4">
          <header data-anim="head" className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="truncate text-[24px] font-bold leading-[1.45]">مبل و پارچه را انتخاب کنید</h1>
              <p className="text-body text-text-secondary">بعد از ساخت، مبل در همین عکس و در نور اتاق شما دیده می‌شود.</p>
            </div>
            <Button variant="outline" onClick={save} disabled={saving}>
              <Bookmark aria-hidden /> {saving ? 'در حال ذخیره…' : 'ذخیره‌ی پروژه'}
            </Button>
          </header>
          <div data-anim="block" className="relative min-h-0 flex-1 overflow-hidden rounded-[28px] bg-surface-soft shadow-[0_40px_80px_-50px_rgba(25,28,24,0.6)] ring-1 ring-border-soft">
            <img src={roomImage} alt="عکس اتاق شما" className="absolute inset-0 size-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/35 to-transparent" aria-hidden />
            <div className="glass absolute bottom-4 start-4 flex items-center gap-3 rounded-full py-2 pe-5 ps-2">{summary}</div>
            <Button variant="outline" size="icon" aria-label="نمایش بزرگ‌تر عکس" onClick={() => setZoom(true)} className="absolute end-4 top-4 rounded-full border-transparent bg-surface/85 backdrop-blur">
              <Maximize2 aria-hidden />
            </Button>
          </div>
        </div>
      </div>
      {buildDialog}
      {zoomDialog}
      {browser}
    </CustomerShell>
  )
}
