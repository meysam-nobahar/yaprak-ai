import { useMemo, useState } from 'react'
import { Box, Copy, Download, ExternalLink, FlipHorizontal2, ImagePlus, Plus, Search, Trash2, Wand2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { MAX_ITEMS } from '@/services/studio.service'
import type { GuideMethod, StageTone, StudioCamera, StudioItem, StudioRender } from '@/services/studio.service'
import type { Fabric, Product } from '@/types/models'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'
import { sizeOf } from './geometry'

const thumb = (p: Product) => p.images?.[0] ?? p.referenceImages?.[0]

function Row({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-label"><span className="font-semibold">{label}</span><span className="tabular-nums text-text-secondary">{value}</span></div>
      {children}
    </div>
  )
}

/* ---------- pieces ---------- */

interface ItemsProps {
  products: Product[]
  fabrics: Fabric[]
  items: StudioItem[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  onAdd: (p: Product) => void
  onChange: (id: string, patch: Partial<StudioItem>) => void
  onDuplicate: (id: string) => void
  onRemove: (id: string) => void
}

export function ItemsPanel({ products, fabrics, items, selectedId, onSelect, onAdd, onChange, onDuplicate, onRemove }: ItemsProps) {
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(items.length === 0)
  const full = items.length >= MAX_ITEMS
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return products.filter((p) => !q || [p.name, p.sku, p.collection].some((v) => v?.toLowerCase().includes(q)))
  }, [products, query])
  const byId = (id: string) => products.find((p) => p.id === id)
  const sel = items.find((i) => i.id === selectedId)
  const selProduct = sel ? byId(sel.productId) : undefined
  const fabricChoices = (p?: Product) => (p && p.compatibleFabrics.length ? fabrics.filter((f) => p.compatibleFabrics.includes(f.id)) : fabrics)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h3 className="text-label font-bold">قطعه‌های صحنه <span className="font-normal text-text-muted">{toFa(items.length)} از {toFa(MAX_ITEMS)}</span></h3>
        <Button size="sm" variant={adding ? 'secondary' : 'outline'} onClick={() => setAdding(!adding)} disabled={full && !adding}><Plus data-icon="inline-start" aria-hidden /> افزودن</Button>
      </div>

      {adding && (
        <div className="flex flex-col gap-2 rounded-xl border border-border-soft bg-surface-soft p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-text-muted" aria-hidden />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جستجوی محصول…" className="h-10 ps-9" aria-label="جستجوی محصول" />
          </div>
          <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
            {shown.map((p) => (
              <li key={p.id}>
                <button type="button" disabled={full} onClick={() => { onAdd(p); setAdding(false); setQuery('') }} className="flex w-full items-center gap-3 rounded-lg p-1.5 text-start transition-colors hover:bg-accent disabled:opacity-50">
                  <span className="size-11 shrink-0 overflow-hidden rounded-md bg-surface">{thumb(p) && <img src={thumb(p)} alt="" loading="lazy" className="size-full object-contain" />}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-label font-semibold">{p.name}</span>
                    <span className="text-caption text-text-muted">{sizeOf(p).typical ? 'ابعاد ثبت نشده' : `${toFa(p.dimensions!.width)}×${toFa(p.dimensions!.depth)} سانتی‌متر`}</span>
                  </span>
                  {p.model3d && <Badge variant="secondary" className="gap-1"><Box className="size-3" aria-hidden /> سه‌بعدی</Badge>}
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="p-3 text-center text-caption text-text-muted">محصولی پیدا نشد.</li>}
          </ul>
        </div>
      )}

      {items.length === 0 && !adding && <p className="rounded-xl border border-dashed border-border-default p-5 text-center text-label text-text-secondary">هنوز قطعه‌ای نچیده‌اید. از «افزودن» یک محصول انتخاب کنید.</p>}

      <ul className="flex flex-col gap-2">
        {items.map((it, i) => {
          const p = byId(it.productId)
          const f = fabrics.find((x) => x.id === it.fabricId)
          return (
            <li key={it.id}>
              <button type="button" onClick={() => onSelect(it.id)} aria-pressed={it.id === selectedId} className={cn('flex w-full items-center gap-3 rounded-xl border p-2 text-start transition-colors', it.id === selectedId ? 'border-brand-green bg-leaf-soft' : 'border-border-soft bg-surface hover:bg-accent')}>
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-soft text-caption font-bold tabular-nums">{toFa(i + 1)}</span>
                <span className="size-10 shrink-0 overflow-hidden rounded-md bg-surface-soft">{p && thumb(p) && <img src={thumb(p)} alt="" className="size-full object-contain" />}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-label font-semibold">{p?.name ?? 'محصول حذف‌شده'}</span>
                  <span className="flex items-center gap-1.5 text-caption text-text-muted">{f ? <><span className="size-3 rounded-full border border-black/10" style={{ background: f.hex }} />{f.name}</> : 'بدون پارچه'}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {sel && (
        <section aria-label="تنظیم قطعهٔ انتخاب‌شده" className="flex flex-col gap-4 rounded-xl border border-border-soft bg-surface p-4">
          <h4 className="text-label font-bold">{selProduct?.name}</h4>
          <div className="flex flex-col gap-2">
            <span className="text-label font-semibold">پارچه</span>
            <Select value={sel.fabricId ?? 'none'} onValueChange={(v) => onChange(sel.id, { fabricId: v === 'none' ? null : v })} dir="rtl">
              <SelectTrigger className="h-11 w-full"><SelectValue /></SelectTrigger>
              <SelectContent dir="rtl" className="max-h-72">
                <SelectItem value="none">بدون پارچه (جنس عکس مرجع)</SelectItem>
                {fabricChoices(selProduct).map((f) => (
                  <SelectItem key={f.id} value={f.id}><span className="flex items-center gap-2"><span className="size-3.5 rounded-full border border-black/10" style={{ background: f.hex }} />{f.name}</span></SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Row label="چرخش" value={`${toFa(Math.round(sel.rotation))}°`}>
            <Slider min={-180} max={180} step={5} dir="ltr" value={[sel.rotation]} onValueChange={([v]) => onChange(sel.id, { rotation: v })} aria-label="چرخش قطعه" />
          </Row>
          <div className="flex flex-wrap gap-1.5">
            {[0, 45, 90, -45, -90, 180].map((d) => (
              <Button key={d} size="sm" variant={Math.round(sel.rotation) === d ? 'secondary' : 'outline'} onClick={() => onChange(sel.id, { rotation: d })} className="h-8 px-2.5 tabular-nums">{toFa(d)}°</Button>
            ))}
          </div>
          <label className="flex items-center justify-between gap-3 text-label">
            <span className="flex items-center gap-2 font-semibold"><FlipHorizontal2 className="size-4" aria-hidden /> قرینه (شزلون سمت دیگر)</span>
            <Switch checked={sel.mirror} onCheckedChange={(v) => onChange(sel.id, { mirror: v })} aria-label="قرینه" />
          </label>
          <p className="text-caption text-text-muted">فاصله تا دوربین: {toFa(Math.hypot(sel.x, sel.z).toFixed(1))} متر</p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => onDuplicate(sel.id)} disabled={full}><Copy data-icon="inline-start" aria-hidden /> تکرار</Button>
            <Button size="sm" variant="outline" onClick={() => onRemove(sel.id)} className="text-error hover:text-error"><Trash2 data-icon="inline-start" aria-hidden /> حذف</Button>
          </div>
        </section>
      )}

      <p className="text-caption leading-relaxed text-text-muted">قطعه را روی کف بکشید. با دایرهٔ سبز جلوی قطعه بچرخانید (Shift = هر ۱۵ درجه). کلیدها: Q و E چرخش، جهت‌ها جابه‌جایی، Delete حذف.</p>
    </div>
  )
}

/* ---------- camera ---------- */

interface CameraProps {
  camera: StudioCamera
  onChange: (c: StudioCamera) => void
  grid: boolean
  onGrid: (v: boolean) => void
  stage?: StageTone
  onStage?: (t: StageTone) => void
}

const TONES: { value: StageTone; label: string; color: string }[] = [
  { value: 'light', label: 'روشن', color: '#EEEAE3' },
  { value: 'warm', label: 'گرم', color: '#E5D8C4' },
  { value: 'stone', label: 'سنگی', color: '#D4D2CC' },
]

export function CameraPanel({ camera, onChange, grid, onGrid, stage, onStage }: CameraProps) {
  const set = (patch: Partial<StudioCamera>) => onChange({ ...camera, ...patch })
  return (
    <div className="flex flex-col gap-6">
      {!stage && <p className="rounded-xl bg-leaf-soft p-3 text-caption leading-relaxed text-text-secondary">شبکهٔ کف را روشن کنید و دوربین را طوری تنظیم کنید که خطوط شبکه با کف عکس هم‌راستا شوند (خطوط موازی کف و پایهٔ دیوارها را ملاک بگیرید). بعد قطعه‌ها اندازهٔ درست را می‌گیرند.</p>}
      <label className="flex items-center justify-between gap-3 text-label font-semibold">
        شبکهٔ کف (هر خانه ۱ متر)
        <Switch checked={grid} onCheckedChange={onGrid} aria-label="شبکهٔ کف" />
      </label>
      <Row label="ارتفاع دوربین" value={`${toFa(camera.height.toFixed(2))} متر`}>
        <Slider min={0.4} max={2.6} step={0.05} dir="ltr" value={[camera.height]} onValueChange={([v]) => set({ height: v })} aria-label="ارتفاع دوربین" />
      </Row>
      <Row label="زاویهٔ رو به پایین" value={`${toFa(Math.round(-camera.pitch))}°`}>
        <Slider min={-45} max={10} step={1} dir="ltr" value={[camera.pitch]} onValueChange={([v]) => set({ pitch: v })} aria-label="زاویهٔ دوربین" />
      </Row>
      <Row label="لنز (میدان دید)" value={`${toFa(Math.round(camera.fov))}°`}>
        <Slider min={25} max={90} step={1} dir="ltr" value={[camera.fov]} onValueChange={([v]) => set({ fov: v })} aria-label="میدان دید" />
      </Row>
      <Row label="چرخش افقی" value={`${toFa(Math.round(camera.yaw))}°`}>
        <Slider min={-60} max={60} step={1} dir="ltr" value={[camera.yaw]} onValueChange={([v]) => set({ yaw: v })} aria-label="چرخش افقی دوربین" />
      </Row>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => onChange({ fov: 58, height: 1.35, pitch: -10, yaw: 0 })}>گوشی (پیش‌فرض)</Button>
        <Button size="sm" variant="outline" onClick={() => set({ fov: 75 })}>واید</Button>
        <Button size="sm" variant="outline" onClick={() => set({ height: 1.0, pitch: -6 })}>نشسته</Button>
      </div>
      {stage && onStage && (
        <div className="flex flex-col gap-2">
          <span className="text-label font-semibold">رنگ زمینهٔ استودیو</span>
          <div className="flex gap-2">
            {TONES.map((t) => (
              <button key={t.value} type="button" onClick={() => onStage(t.value)} aria-pressed={stage === t.value} className={cn('flex flex-1 flex-col items-center gap-1.5 rounded-xl border p-2 text-caption font-semibold transition-colors', stage === t.value ? 'border-brand-green bg-leaf-soft' : 'border-border-soft hover:bg-accent')}>
                <span className="h-8 w-full rounded-md border border-black/5" style={{ background: t.color }} />{t.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------- render ---------- */

interface RenderProps {
  method: GuideMethod
  onMethod: (m: GuideMethod) => void
  removeExisting: boolean
  onRemoveExisting: (v: boolean) => void
  isRoom: boolean
  notes: string
  onNotes: (v: string) => void
  customerName: string | null
  saveToCustomer: boolean
  onSaveToCustomer: (v: boolean) => void
  canRender: boolean
  rendering: boolean
  onRender: () => void
  renders: StudioRender[]
  /** Products in the scene a render can be added to; empty when the user may not edit the catalog. */
  galleryTargets: Product[]
  onAddToProduct: (renderId: string, productId: string) => void
  onPreviewGuide: () => void
}

const METHODS: { value: GuideMethod; label: string; hint: string }[] = [
  { value: 'proxy', label: 'حجم خاکستری', hint: 'خود حجم‌ها خاکستری در جایشان؛ جا و پرسپکتیو دقیق‌تر.' },
  { value: 'mask', label: 'قاب رنگی', hint: 'هر قطعه یک رنگ تخت؛ شکل را از عکس واقعی محصول می‌گیرد.' },
]

export function RenderPanel(p: RenderProps) {
  const [target, setTarget] = useState<Record<string, string>>({})
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <span className="text-label font-bold">روش تصویر راهنما</span>
        <div className="grid grid-cols-2 gap-2">
          {METHODS.map((m) => (
            <button key={m.value} type="button" onClick={() => p.onMethod(m.value)} aria-pressed={p.method === m.value} className={cn('flex flex-col gap-1 rounded-xl border p-3 text-start transition-colors', p.method === m.value ? 'border-brand-green bg-leaf-soft' : 'border-border-soft hover:bg-accent')}>
              <span className="text-label font-bold">{m.label}</span>
              <span className="text-caption leading-relaxed text-text-secondary">{m.hint}</span>
            </button>
          ))}
        </div>
        <Button size="sm" variant="ghost" onClick={p.onPreviewGuide} className="self-start">دیدن تصویر راهنما</Button>
      </div>
      {p.isRoom && (
        <label className="flex items-center justify-between gap-3 text-label font-semibold">
          مبلمان فعلی عکس برداشته شود
          <Switch checked={p.removeExisting} onCheckedChange={p.onRemoveExisting} aria-label="برداشتن مبلمان فعلی" />
        </label>
      )}
      <div className="flex flex-col gap-2">
        <label htmlFor="studio-notes" className="text-label font-semibold">توضیح برای هوش مصنوعی (اختیاری)</label>
        <Textarea id="studio-notes" value={p.notes} onChange={(e) => p.onNotes(e.target.value)} rows={2} maxLength={1000} placeholder="مثلاً نور عصر از پنجرهٔ سمت چپ" />
      </div>
      {p.customerName && (
        <label className="flex items-center justify-between gap-3 text-label font-semibold">
          نتیجه در پروندهٔ {p.customerName} ذخیره شود
          <Switch checked={p.saveToCustomer} onCheckedChange={p.onSaveToCustomer} aria-label="ذخیره در پروندهٔ مشتری" />
        </label>
      )}
      <Button size="lg" onClick={p.onRender} disabled={!p.canRender || p.rendering} className="btn-luxe">
        {p.rendering ? <Spinner data-icon="inline-start" /> : <Wand2 data-icon="inline-start" aria-hidden />} رندر با هوش مصنوعی
      </Button>

      <div className="flex flex-col gap-3">
        <h3 className="text-label font-bold">رندرها</h3>
        {p.renders.length === 0 && <p className="text-caption text-text-muted">هنوز رندری ساخته نشده است.</p>}
        {p.renders.map((r) => (
          <article key={r.id} className="flex flex-col gap-2 rounded-xl border border-border-soft bg-surface p-2">
            {r.status === 'succeeded' && r.imageUrl ? (
              <a href={r.imageUrl} target="_blank" rel="noreferrer" className="overflow-hidden rounded-lg"><img src={r.imageUrl} alt="رندر چیدمان" className="w-full" /></a>
            ) : r.status === 'failed' ? (
              <p role="alert" className="rounded-lg bg-error/10 p-3 text-caption text-error">{r.error?.message ?? 'ساخت تصویر ناموفق بود.'}</p>
            ) : (
              <div className="flex flex-col gap-2 p-2" role="status" aria-live="polite">
                <Progress value={r.progress} />
                <span className="text-caption text-text-secondary">در حال ساخت… {toFa(Math.round(r.progress))}٪</span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline">{r.method === 'mask' ? 'قاب رنگی' : 'حجم خاکستری'}</Badge>
              {r.savedToCustomer && <Badge variant="secondary">در پروندهٔ مشتری</Badge>}
              {r.guideUrl && <a href={r.guideUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-caption text-text-secondary underline-offset-4 hover:underline"><ExternalLink className="size-3" aria-hidden /> راهنما</a>}
              {r.imageUrl && <a href={r.imageUrl} download className="ms-auto inline-flex size-8 items-center justify-center rounded-md hover:bg-accent" aria-label="دانلود"><Download className="size-4" aria-hidden /></a>}
            </div>
            {r.status === 'succeeded' && p.galleryTargets.length > 0 && (
              <div className="flex gap-2">
                <Select value={target[r.id] ?? p.galleryTargets[0].id} onValueChange={(v) => setTarget({ ...target, [r.id]: v })} dir="rtl">
                  <SelectTrigger className="h-9 min-w-0 flex-1"><SelectValue /></SelectTrigger>
                  <SelectContent dir="rtl">{p.galleryTargets.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent>
                </Select>
                <Button size="sm" variant="outline" onClick={() => p.onAddToProduct(r.id, target[r.id] ?? p.galleryTargets[0].id)}><ImagePlus data-icon="inline-start" aria-hidden /> به گالری</Button>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  )
}
