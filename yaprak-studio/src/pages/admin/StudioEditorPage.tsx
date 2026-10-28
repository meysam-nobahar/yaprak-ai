import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, Camera, Check, Layers, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { StudioCanvas } from '@/components/Admin/studio/StudioCanvas'
import type { PlacedItem, StudioCanvasHandle } from '@/components/Admin/studio/StudioCanvas'
import { CameraPanel, ItemsPanel, RenderPanel } from '@/components/Admin/studio/StudioPanels'
import { wrapDeg } from '@/components/Admin/studio/geometry'
import { adminCatalogService } from '@/services/adminCatalog.service'
import { MAX_ITEMS, studioService } from '@/services/studio.service'
import type { StudioItem, StudioRender, StudioScene, StudioSceneInput } from '@/services/studio.service'
import { canOpenAdminPath } from '@/lib/adminAccess'
import { useAuthStore } from '@/store/auth.store'
import type { Fabric, Product } from '@/types/models'
import type { TeamMember } from '@/types/admin'

const STAGE_SIZE = { width: 1800, height: 1200 }
const newId = () => Math.random().toString(36).slice(2, 10)
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

const toInput = (s: StudioScene): StudioSceneInput => ({ title: s.title, background: s.background, customerId: s.customerId ?? null, camera: s.camera, items: s.items, method: s.method, removeExisting: s.removeExisting, notes: s.notes })

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('عکس اتاق باز نشد.'))
    img.src = url
  })
}

const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('ساخت تصویر راهنما ناموفق بود.'))), 'image/jpeg', 0.92))

/** Keeps the 3D view at the photo's own shape, as large as the space allows. */
function useFit(aspect: number) {
  // a callback ref: the element appears only after the scene has loaded
  const [el, ref] = useState<HTMLDivElement | null>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    if (!el) return
    const fit = () => {
      const { width, height } = el.getBoundingClientRect()
      const w = Math.min(width, height * aspect)
      setBox({ w: Math.floor(w), h: Math.floor(w / aspect) })
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [aspect, el])
  return { ref, box }
}

export function StudioEditorPage() {
  const { id = '' } = useParams()
  const role = (useAuthStore((s) => s.user) as TeamMember | null)?.role ?? 'support'
  const [scene, setScene] = useState<StudioScene | null>(null)
  const [draft, setDraft] = useState<StudioSceneInput | null>(null)
  const [renders, setRenders] = useState<StudioRender[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [fabrics, setFabrics] = useState<Fabric[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [grid, setGrid] = useState(false)
  const [saved, setSaved] = useState<'saved' | 'saving' | 'dirty'>('saved')
  const [rendering, setRendering] = useState(false)
  const [saveToCustomer, setSaveToCustomer] = useState(true)
  const [guidePreview, setGuidePreview] = useState<string | null>(null)
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null)
  const canvas = useRef<StudioCanvasHandle>(null)
  const lastSaved = useRef('')

  useEffect(() => {
    let alive = true
    Promise.all([studioService.getScene(id), adminCatalogService.listProducts(), adminCatalogService.listFabrics()]).then(([s, p, f]) => {
      if (!alive) return
      setScene(s); setDraft(toInput(s)); setRenders(s.renders); lastSaved.current = JSON.stringify(toInput(s))
      setProducts(p.filter((x) => x.status !== 'archived')); setFabrics(f)
    }).catch((e) => toast.error('صحنه باز نشد', { description: errorText(e) }))
    return () => { alive = false }
  }, [id])

  const bg = draft?.background
  useEffect(() => {
    if (bg?.kind !== 'room') { setPhoto(null); return }
    loadImage(bg.url).then(setPhoto).catch(() => setPhoto(null))
  }, [bg])

  // saved a moment after the last change
  const save = useCallback(async (input: StudioSceneInput) => {
    const json = JSON.stringify(input)
    if (json === lastSaved.current) return
    setSaved('saving')
    try {
      await studioService.saveScene(id, input)
      lastSaved.current = json
      setSaved('saved')
    } catch (e) {
      setSaved('dirty')
      toast.error('ذخیره نشد', { description: errorText(e) })
    }
  }, [id])
  useEffect(() => {
    if (!draft || JSON.stringify(draft) === lastSaved.current) return
    setSaved('dirty')
    const t = setTimeout(() => void save(draft), 900)
    return () => clearTimeout(t)
  }, [draft, save])

  const patch = (p: Partial<StudioSceneInput>) => setDraft((d) => (d ? { ...d, ...p } : d))
  const changeItem = useCallback((itemId: string, p: Partial<StudioItem>) => setDraft((d) => (d ? { ...d, items: d.items.map((i) => (i.id === itemId ? { ...i, ...p } : i)) } : d)), [])

  const addProduct = (p: Product) => {
    if (!draft || draft.items.length >= MAX_ITEMS) return
    const upholstered = p.category === 'sofa' || p.category === 'chair'
    const fabric = upholstered ? (p.compatibleFabrics.length ? fabrics.find((f) => p.compatibleFabrics.includes(f.id)) : fabrics[0]) : undefined
    const n = draft.items.length
    // a new piece lands in front of the camera, a little to the side of the ones already there
    const yaw = (draft.camera.yaw * Math.PI) / 180
    const ahead = 3.4
    const side = n === 0 ? 0 : (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 1.2
    const item: StudioItem = { id: newId(), productId: p.id, fabricId: fabric?.id ?? null, x: +(-Math.sin(yaw) * ahead + Math.cos(yaw) * side).toFixed(2), z: +(-Math.cos(yaw) * ahead - Math.sin(yaw) * side).toFixed(2), rotation: Math.round(draft.camera.yaw), mirror: false }
    patch({ items: [...draft.items, item] })
    setSelectedId(item.id)
  }
  const duplicate = (itemId: string) => {
    if (!draft || draft.items.length >= MAX_ITEMS) return
    const src = draft.items.find((i) => i.id === itemId)
    if (!src) return
    const copy = { ...src, id: newId(), x: +(src.x + 0.8).toFixed(2) }
    patch({ items: [...draft.items, copy] })
    setSelectedId(copy.id)
  }
  const remove = (itemId: string) => {
    if (!draft) return
    patch({ items: draft.items.filter((i) => i.id !== itemId) })
    setSelectedId(null)
  }

  // keyboard: turn, nudge, delete
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!selectedId || !draft) return
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [role="slider"], [contenteditable="true"]')) return
      const it = draft.items.find((i) => i.id === selectedId)
      if (!it) return
      const step = e.shiftKey ? 0.25 : 0.05
      const k = e.key.toLowerCase()
      if (k === 'q' || k === 'e') changeItem(it.id, { rotation: wrapDeg(it.rotation + (k === 'q' ? 15 : -15)) })
      else if (e.key === 'ArrowLeft') changeItem(it.id, { x: +(it.x - step).toFixed(3) })
      else if (e.key === 'ArrowRight') changeItem(it.id, { x: +(it.x + step).toFixed(3) })
      else if (e.key === 'ArrowUp') changeItem(it.id, { z: +(it.z - step).toFixed(3) })
      else if (e.key === 'ArrowDown') changeItem(it.id, { z: Math.min(-0.3, +(it.z + step).toFixed(3)) })
      else if (e.key === 'Delete' || e.key === 'Backspace') remove(it.id)
      else if (e.key === 'Escape') setSelectedId(null)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // follow running renders
  useEffect(() => {
    const running = renders.filter((r) => r.status === 'queued' || r.status === 'running')
    if (!running.length) return
    const t = setInterval(() => {
      for (const r of running) {
        studioService.renderStatus(r.id).then((next) => {
          setRenders((all) => all.map((x) => (x.id === next.id ? next : x)))
          if (next.status === 'succeeded') toast.success('رندر آماده شد')
          if (next.status === 'failed') toast.error('رندر ناموفق بود', { description: next.error?.message })
        }).catch(() => undefined)
      }
    }, 2500)
    return () => clearInterval(t)
  }, [renders])

  const placed: PlacedItem[] = useMemo(() => (draft?.items ?? []).flatMap((it) => {
    const product = products.find((p) => p.id === it.productId)
    return product ? [{ ...it, product, fabric: fabrics.find((f) => f.id === it.fabricId) }] : []
  }), [draft?.items, products, fabrics])

  const frame = bg?.kind === 'room' ? { width: bg.width, height: bg.height } : STAGE_SIZE
  const { ref: fitRef, box } = useFit(frame.width / frame.height)

  const captureGuide = () => {
    if (!draft || !canvas.current) throw new Error('نمای سه‌بعدی آماده نیست.')
    if (bg?.kind === 'room' && !photo) throw new Error('عکس اتاق هنوز باز نشده است.')
    return canvas.current.capture({ mode: draft.method === 'mask' ? 'guide-mask' : 'guide-proxy', ...frame, photo })
  }

  const previewGuide = () => {
    try {
      setGuidePreview(captureGuide().canvas.toDataURL('image/jpeg', 0.85))
    } catch (e) {
      toast.error(errorText(e))
    }
  }

  const render = async () => {
    if (!draft || !scene || placed.length === 0) return
    setRendering(true)
    setSelectedId(null)
    try {
      await save(draft)
      const guide = captureGuide()
      const up = await studioService.upload(await toBlob(guide.canvas), 'guide.jpg')
      let baseId: string
      if (draft.background.kind === 'room') baseId = draft.background.uploadId
      else baseId = (await studioService.upload(await toBlob(canvas.current!.capture({ mode: 'base', ...frame }).canvas), 'stage.jpg')).id
      const r = await studioService.render(scene.id, { baseUploadId: baseId, guideUploadId: up.id, items: guide.measures, saveToCustomer: Boolean(scene.customerName) && saveToCustomer })
      setRenders((all) => [r, ...all])
      toast.success('رندر شروع شد', { description: 'معمولاً کمتر از یک دقیقه طول می‌کشد.' })
    } catch (e) {
      toast.error('رندر شروع نشد', { description: errorText(e) })
    } finally {
      setRendering(false)
    }
  }

  const addToProduct = async (renderId: string, productId: string) => {
    try {
      await studioService.addToProduct(renderId, productId)
      toast.success('به گالری محصول اضافه شد', { description: products.find((p) => p.id === productId)?.name })
    } catch (e) {
      toast.error('اضافه نشد', { description: errorText(e) })
    }
  }

  if (!draft || !scene) return <div className="flex min-h-[60vh] items-center justify-center"><Spinner /></div>

  const galleryTargets = canOpenAdminPath(role, '/admin/products') ? [...new Map(placed.map((p) => [p.product.id, p.product])).values()] : []
  const stage = draft.background.kind === 'stage' ? draft.background.tone : undefined

  return (
    <div className="flex min-w-0 flex-col gap-4 lg:h-[calc(100dvh-7rem)] xl:h-[calc(100dvh-8rem)]">
      <header className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="بازگشت به استودیو"><Link to="/admin/studio"><ArrowRight aria-hidden /></Link></Button>
        <Input value={draft.title} onChange={(e) => patch({ title: e.target.value })} aria-label="نام صحنه" className="h-10 max-w-xs text-body-lg font-bold" />
        {scene.customerName && <span className="rounded-full bg-leaf-soft px-3 py-1 text-caption font-semibold text-brand-green">{scene.customerName}</span>}
        <span className="ms-auto flex items-center gap-1.5 text-caption text-text-muted" aria-live="polite">
          {saved === 'saving' ? <><Spinner className="size-3.5" /> در حال ذخیره…</> : saved === 'dirty' ? 'تغییرات ذخیره نشده' : <><Check className="size-3.5" aria-hidden /> ذخیره شد</>}
        </span>
      </header>

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* the stage: dark surround so the photo's own colours read true */}
        <div className="flex min-h-[320px] flex-col overflow-hidden rounded-2xl bg-[#1d1f1b] p-3 lg:min-h-0">
          <div ref={fitRef} className="relative flex min-h-[280px] flex-1 items-center justify-center">
            <div className="relative overflow-hidden rounded-lg shadow-2xl" style={{ width: box.w, height: box.h }}>
              {draft.background.kind === 'room' && <img src={draft.background.url} alt="" className="absolute inset-0 size-full select-none object-cover" draggable={false} />}
              {box.w > 0 && (
                <StudioCanvas handle={canvas} camera={draft.camera} items={placed} selectedId={selectedId} onSelect={setSelectedId} onChange={changeItem} stage={stage} grid={grid} />
              )}
            </div>
          </div>
        </div>

        <aside className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-border-soft bg-card">
          <Tabs defaultValue="items" dir="rtl" className="flex min-h-0 flex-1 flex-col gap-0">
            <TabsList variant="line" className="grid w-full shrink-0 grid-cols-3 border-b border-border-soft p-0 group-data-horizontal/tabs:h-12">
              <TabsTrigger value="items" className="h-12 gap-1.5"><Layers className="size-4" aria-hidden /> قطعه‌ها</TabsTrigger>
              <TabsTrigger value="camera" className="h-12 gap-1.5"><Camera className="size-4" aria-hidden /> دوربین</TabsTrigger>
              <TabsTrigger value="render" className="h-12 gap-1.5"><Wand2 className="size-4" aria-hidden /> رندر</TabsTrigger>
            </TabsList>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <TabsContent value="items">
                <ItemsPanel products={products} fabrics={fabrics} items={draft.items} selectedId={selectedId} onSelect={setSelectedId} onAdd={addProduct} onChange={changeItem} onDuplicate={duplicate} onRemove={remove} />
              </TabsContent>
              <TabsContent value="camera">
                <CameraPanel camera={draft.camera} onChange={(camera) => patch({ camera })} grid={grid} onGrid={setGrid} stage={stage} onStage={(tone) => patch({ background: { kind: 'stage', tone } })} />
              </TabsContent>
              <TabsContent value="render">
                <RenderPanel
                  method={draft.method} onMethod={(method) => patch({ method })}
                  removeExisting={draft.removeExisting} onRemoveExisting={(removeExisting) => patch({ removeExisting })}
                  isRoom={draft.background.kind === 'room'}
                  notes={draft.notes} onNotes={(notes) => patch({ notes })}
                  customerName={scene.customerName} saveToCustomer={saveToCustomer} onSaveToCustomer={setSaveToCustomer}
                  canRender={placed.length > 0} rendering={rendering} onRender={() => void render()}
                  renders={renders} galleryTargets={galleryTargets} onAddToProduct={(r, p) => void addToProduct(r, p)} onPreviewGuide={previewGuide}
                />
              </TabsContent>
            </div>
          </Tabs>
        </aside>
      </div>

      <Dialog open={Boolean(guidePreview)} onOpenChange={(o) => !o && setGuidePreview(null)}>
        <DialogContent dir="rtl" className="sm:max-w-3xl">
          <DialogHeader className="text-start"><DialogTitle>تصویر راهنمایی که برای هوش مصنوعی فرستاده می‌شود</DialogTitle></DialogHeader>
          {guidePreview && <img src={guidePreview} alt="تصویر راهنما" className="w-full rounded-lg" />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
