import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Download, FolderOpen, Headset, Layers, MessageCircle, Maximize2, Share2, SlidersHorizontal, Sparkles, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { ChatPanel } from '@/components/Customer/ChatPanel'
import { GenerationOverlay } from '@/components/Customer/GenerationOverlay'
import { RefineDialog } from '@/components/Customer/RefineDialog'
import { OrderDetailsDialog } from '@/components/Customer/OrderDetailsDialog'
import { ProfileRefine } from '@/components/Customer/ProfileRefine'
import type { RefineDraft } from '@/components/Customer/RefineDialog'
import { CompareSlider } from '@/components/Common/CompareSlider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useAssistantChat } from '@/hooks/useAssistantChat'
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

  const chat = useAssistantChat({ productId: current?.productId, fabricId: current?.fabricId, versions: versionCount })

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
      if (prefersReducedMotion()) return
      gsap.fromTo('[data-reveal="img"]', { clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0%)', duration: 1, ease: 'power4.inOut', clearProps: 'clipPath', delay: 0.1 })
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
    const ok = API_ENABLED ? await chat.requestHuman(brief) : (await projectService.requestConsultation(useProjectStore.getState().title), true)
    setConsulting(false)
    if (!ok) return
    setOrderOpen(false)
    setConsulted(true)
    toast.success('درخواست مشاوره ثبت شد', { description: API_ENABLED ? 'پاسخ کارشناس را در همین گفتگو می‌بینید.' : 'مشاور یاپراک به‌زودی با شما تماس می‌گیرد.' })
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

  const chatPanel = (
    <ChatPanel
      messages={chat.messages}
      typing={chat.typing}
      draft={chat.draft}
      onDraftChange={chat.setDraft}
      onSend={chat.send}
      voice={chat.voice}
      className="h-full"
      status={chat.conversation?.status}
      assignedName={chat.conversation?.assignedName}
      ticketNo={chat.conversation?.ticketNo}
      quickReplies={API_ENABLED ? chat.config.quickReplies : undefined}
      assistantName={chat.config.assistantName}
      canRequestHuman={API_ENABLED && chat.config.offerHuman}
      onRequestHuman={chat.requestHuman}
      unread={chat.conversation?.unreadCustomer}
      onRead={chat.markRead}
    />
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
                {product?.name ?? '—'} <span className="font-medium text-text-secondary">با پارچه‌ی {fabric?.name ?? '—'}</span>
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
                      <span className="truncate text-[11px] text-text-muted">{productOf(r)?.name ?? '—'} · {fabricOf(r)?.name ?? '—'}</span>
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

          <div data-anim="block" className="flex flex-wrap items-center gap-3">
            <Button size="lg" className="hidden xl:inline-flex" onClick={() => setRefineOpen(true)} disabled={building}>
              <SlidersHorizontal aria-hidden /> ویرایش پیش‌نمایش
            </Button>
            <Button variant="outline" size="lg" asChild>
              <a href={current.imageUrl} download={`yaprak-v${current.versionNumber}.jpg`}><Download aria-hidden /> دانلود</a>
            </Button>
            <Button variant="outline" size="lg" onClick={save} disabled={saving}>
              <FolderOpen aria-hidden /> {saving ? 'در حال ذخیره…' : 'ذخیره'}
            </Button>
            <Button variant="outline" size="lg" onClick={share}>
              <Share2 aria-hidden /> ارسال برای همسر یا دوستان
            </Button>
            <Button variant="outline" size="lg" onClick={() => setOrderOpen(true)} disabled={consulting || consulted}>
              <Headset aria-hidden /> {consulted ? 'درخواست ثبت شد' : consulting ? 'در حال ثبت…' : 'مشاوره با طراح'}
            </Button>
          </div>
        </div>

        {isDesktop && (
          <aside data-anim="aside">
            <Card className="flex h-[calc(100dvh-8rem)] min-h-[560px] flex-col gap-4 rounded-2xl p-5 xl:sticky xl:top-4">
              <h2 className="text-h3 font-bold">دستیار یاپراک</h2>
              {chatPanel}
            </Card>
          </aside>
        )}
      </div>

      {!isDesktop && (
        <ActionBar>
          <div className="flex items-center gap-2">
            <Drawer>
              <DrawerTrigger asChild>
                <Button variant="outline" size="lg" className="shrink-0" aria-label="گفتگو با دستیار">
                  <MessageCircle aria-hidden /> گفتگو
                </Button>
              </DrawerTrigger>
              <DrawerContent dir="rtl" lang="fa" className="h-[88dvh]">
                <DrawerHeader>
                  <DrawerTitle>دستیار یاپراک</DrawerTitle>
                  <DrawerDescription className="sr-only">پرسش‌های خود را درباره‌ی نتیجه بپرسید.</DrawerDescription>
                </DrawerHeader>
                <div className="min-h-0 flex-1 px-4 pb-6">{chatPanel}</div>
              </DrawerContent>
            </Drawer>
            <Button size="lg" className="flex-1" onClick={() => setRefineOpen(true)} disabled={building}>
              <SlidersHorizontal aria-hidden /> ویرایش پیش‌نمایش
            </Button>
          </div>
        </ActionBar>
      )}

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
