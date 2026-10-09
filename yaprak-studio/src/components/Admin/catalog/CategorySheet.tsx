import { useEffect, useMemo, useState } from 'react'
import { Eye, Info, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ImageUploader } from '@/components/Admin/ImageUploader'
import { TagInput } from '@/components/Admin/TagInput'
import { Segmented } from '@/components/Customer/ChoiceChips'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { adminCatalogService } from '@/services/adminCatalog.service'
import { adminSettingsService } from '@/services/adminSettings.service'
import { subtreeIds } from '@/lib/categories'
import type { AdminCategory, CategoryAi, CategoryInput, ExistingPolicy, Product } from '@/types/models'
import { parseNumber, toFa } from '@/utils/format'

export const POLICY_LABEL: Record<ExistingPolicy, string> = {
  inherit: 'مثل دستهٔ والد',
  sofas: 'مبل‌های موجود در عکس حذف شوند',
  'same-type': 'فقط مبل هم‌نوع حذف شود؛ بقیه بماند',
  none: 'همه‌چیز بماند؛ این محصول اضافه می‌شود',
}
export const POLICY_SHORT: Record<ExistingPolicy, string> = { inherit: 'از والد', sofas: 'حذف مبل‌ها', 'same-type': 'فقط هم‌نوع', none: 'همه می‌ماند' }

const EMPTY_AI: CategoryAi = { kind: '', brief: '', placement: '', scale: '', existing: 'inherit', avoid: [] }
/** The editable fields in a fixed order, so "changed?" does not depend on how an object happens to be built. */
const canon = (c: Pick<CategoryInput, 'name' | 'parentId' | 'image' | 'status' | 'description' | 'ai'>) =>
  JSON.stringify([c.name, c.parentId ?? null, c.image ?? null, c.status, c.description, c.ai.kind, c.ai.brief, c.ai.placement, c.ai.scale, c.ai.existing, c.ai.avoid, c.ai.typicalSize ? [c.ai.typicalSize.width, c.ai.typicalSize.depth, c.ai.typicalSize.height] : null])

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

interface CategorySheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The category being edited; null = a new one. */
  category: AdminCategory | null
  all: AdminCategory[]
  products: Product[]
  /** Parent chosen when the sheet is opened from a parent's "add" button. */
  defaultParentId?: string | null
  onSaved: () => void
}

export function CategorySheet({ open, onOpenChange, category, all, products, defaultParentId, onSaved }: CategorySheetProps) {
  const [name, setName] = useState('')
  const [parentId, setParentId] = useState<string>('')
  const [status, setStatus] = useState<'active' | 'hidden'>('active')
  const [image, setImage] = useState<string[]>([])
  const [description, setDescription] = useState('')
  const [ai, setAi] = useState<CategoryAi>(EMPTY_AI)
  const [size, setSize] = useState({ width: '', depth: '', height: '' })
  const [saving, setSaving] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [preview, setPreview] = useState<{ text: string; characters: number } | null>(null)

  useEffect(() => {
    if (!open) return
    setName(category?.name ?? '')
    setParentId(category ? (category.parentId ?? '') : (defaultParentId ?? ''))
    setStatus(category?.status ?? 'active')
    setImage(category?.image ? [category.image] : [])
    setDescription(category?.description ?? '')
    setAi(category?.ai ?? EMPTY_AI)
    const t = category?.ai.typicalSize
    setSize({ width: t ? String(t.width) : '', depth: t ? String(t.depth) : '', height: t ? String(t.height) : '' })
  }, [open, category, defaultParentId])

  // a category cannot move under itself or its own children
  const parentChoices = useMemo(() => {
    const blocked = category ? subtreeIds(all, category.id) : new Set<string>()
    return all.filter((c) => !blocked.has(c.id))
  }, [all, category])

  const typicalSize = (() => {
    const w = parseNumber(size.width)
    return w > 0 ? { width: w, depth: parseNumber(size.depth), height: parseNumber(size.height) } : undefined
  })()

  const input = (): CategoryInput => ({
    id: category?.id,
    name: name.trim(),
    parentId: parentId || null,
    image: image[0],
    order: category?.order ?? 0,
    status,
    description: description.trim(),
    ai: { ...ai, kind: ai.kind.trim(), brief: ai.brief.trim(), placement: ai.placement.trim(), scale: ai.scale.trim(), typicalSize },
  })

  const dirty = !category || canon(input()) !== canon(category)

  const save = async () => {
    setSaving(true)
    try {
      const { order, ...rest } = input()
      await adminCatalogService.saveCategory(category ? { ...rest, order } : (rest as CategoryInput))
      toast.success('دسته‌بندی ذخیره شد')
      onSaved()
      onOpenChange(false)
    } catch (e) {
      toast.error('ذخیره نشد', { description: errorText(e) })
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!category) return
    try {
      await adminCatalogService.deleteCategory(category.id)
      toast.success('دسته‌بندی حذف شد')
      onSaved()
      onOpenChange(false)
    } catch (e) {
      toast.error('حذف نشد', { description: errorText(e) })
    }
  }

  /** The final prompt for a real product of this category, built by the server from what is saved. */
  const showPrompt = async () => {
    if (!category) return
    const sample = products.find((p) => p.categoryId === category.id) ?? products.find((p) => p.status === 'active') ?? products[0]
    if (!sample) return void toast.info('برای دیدن پرامپت، اول یک محصول بسازید.')
    setPreviewing(true)
    try {
      const fabrics = await adminCatalogService.listFabrics()
      const r = await adminSettingsService.preview({ productId: sample.id, fabricId: fabrics[0]?.id ?? '', categoryId: category.id })
      setPreview(r)
    } catch (e) {
      toast.error('پرامپت ساخته نشد', { description: errorText(e) })
    } finally {
      setPreviewing(false)
    }
  }

  const set = <K extends keyof CategoryAi>(k: K, v: CategoryAi[K]) => setAi((a) => ({ ...a, [k]: v }))

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="left" dir="rtl" lang="fa" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl">
          <SheetHeader className="border-b border-border-soft p-5 pe-14">
            <SheetTitle className="text-h3">{category ? `ویرایش «${category.name}»` : 'دستهٔ جدید'}</SheetTitle>
            <SheetDescription>مشتری از این دسته‌ها انتخاب می‌کند، و متن‌های بخش «راهنمای هوش مصنوعی» خودکار در پرامپت ساخت تصویر می‌آید.</SheetDescription>
          </SheetHeader>

          <div className="flex flex-col gap-6 p-5">
            <Field>
              <FieldLabel htmlFor="cat-name">نام</FieldLabel>
              <Input id="cat-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="h-12" placeholder="مثلاً: مبل ال" />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel>زیرمجموعهٔ</FieldLabel>
                <Select value={parentId || 'root'} onValueChange={(v) => setParentId(v === 'root' ? '' : v)} dir="rtl">
                  <SelectTrigger className="h-12 w-full"><SelectValue /></SelectTrigger>
                  <SelectContent dir="rtl">
                    <SelectItem value="root">بدون والد (دستهٔ اصلی)</SelectItem>
                    {parentChoices.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel>نمایش برای مشتری</FieldLabel>
                <Segmented label="وضعیت" value={status} options={[{ value: 'active', label: 'فعال' }, { value: 'hidden', label: 'پنهان' }]} onChange={setStatus} />
              </Field>
            </div>

            <ImageUploader label="تصویر دسته" value={image} onChange={(v) => setImage(v.slice(0, 1))} max={1} cover={false} hint="روی کارت انتخاب مشتری دیده می‌شود. اگر نگذارید، عکس اولین محصول این دسته نشان داده می‌شود." />

            <Field>
              <FieldLabel htmlFor="cat-desc">یادداشت داخلی</FieldLabel>
              <Textarea id="cat-desc" rows={2} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} className="resize-none rounded-sm p-4" />
              <FieldDescription>فقط برای تیم؛ به هوش مصنوعی فرستاده نمی‌شود.</FieldDescription>
            </Field>

            <Separator />

            <section className="flex flex-col gap-5" aria-label="راهنمای هوش مصنوعی">
              <div className="flex items-start gap-3 rounded-lg bg-accent/60 p-4 text-label leading-relaxed text-text-secondary">
                <Info className="mt-0.5 size-5 shrink-0 text-brand-green" aria-hidden />
                <div className="flex flex-col gap-1">
                  <p className="font-bold text-text-primary">راهنمای هوش مصنوعی برای این دسته</p>
                  <p>به انگلیسی و کوتاه و مشخص بنویسید. این متن‌ها به همهٔ محصولات این دسته می‌رسد و زیردسته‌ها از والد ارث می‌برند: «توضیح» و «ممنوعیت‌ها» به متن والد اضافه می‌شود؛ بقیه فقط اگر خالی نباشد، جای متن والد را می‌گیرد.</p>
                  <p>در متن می‌توانید از <bdi dir="ltr">{'{{product_name}}'}</bdi> و <bdi dir="ltr">{'{{width}}'}</bdi> و <bdi dir="ltr">{'{{depth}}'}</bdi> و <bdi dir="ltr">{'{{height}}'}</bdi> استفاده کنید.</p>
                </div>
              </div>

              <Field>
                <FieldLabel htmlFor="cat-kind">این محصول چیست؟ (یک عبارت کوتاه)</FieldLabel>
                <Input id="cat-kind" dir="ltr" value={ai.kind} maxLength={60} onChange={(e) => set('kind', e.target.value)} className="h-12 text-start" placeholder="L-shaped sectional sofa" />
                <FieldDescription>در جملهٔ اصلی پرامپت می‌آید («add the … "نام محصول"»).</FieldDescription>
              </Field>

              <Field>
                <FieldLabel htmlFor="cat-brief">توضیح کلی</FieldLabel>
                <Textarea id="cat-brief" dir="ltr" rows={3} maxLength={600} value={ai.brief} onChange={(e) => set('brief', e.target.value)} className="resize-none rounded-sm p-4 text-start" placeholder="An L-shaped sectional: one long run plus a chaise. The chaise side must match the reference photo." />
              </Field>

              <Field>
                <FieldLabel htmlFor="cat-place">جانمایی در اتاق</FieldLabel>
                <Textarea id="cat-place" dir="ltr" rows={3} maxLength={500} value={ai.placement} onChange={(e) => set('placement', e.target.value)} className="resize-none rounded-sm p-4 text-start" placeholder="In a corner, or with the long side against the longest free wall; never blocking a door." />
              </Field>

              <Field>
                <FieldLabel htmlFor="cat-scale">اندازه و تناسب</FieldLabel>
                <Textarea id="cat-scale" dir="ltr" rows={2} maxLength={400} value={ai.scale} onChange={(e) => set('scale', e.target.value)} className="resize-none rounded-sm p-4 text-start" placeholder="The long side is about 250-330 cm; the chaise side about 150-180 cm." />
              </Field>

              <div className="grid gap-3 sm:grid-cols-3">
                {([['width', 'عرض'], ['depth', 'عمق'], ['height', 'ارتفاع']] as const).map(([k, label]) => (
                  <Field key={k}>
                    <FieldLabel htmlFor={`cat-${k}`}>{label} معمول (cm)</FieldLabel>
                    <Input id={`cat-${k}`} dir="ltr" inputMode="decimal" value={size[k]} onChange={(e) => setSize((s) => ({ ...s, [k]: e.target.value }))} className="h-12 text-start" placeholder="—" />
                  </Field>
                ))}
              </div>
              <p className="-mt-3 text-caption text-text-muted">فقط وقتی استفاده می‌شود که خود محصول ابعاد نداشته باشد.</p>

              <Field>
                <FieldLabel>مبل‌های موجود در عکس مشتری</FieldLabel>
                <Select value={ai.existing} onValueChange={(v) => set('existing', v as ExistingPolicy)} dir="rtl">
                  <SelectTrigger className="h-12 w-full"><SelectValue /></SelectTrigger>
                  <SelectContent dir="rtl">{(Object.keys(POLICY_LABEL) as ExistingPolicy[]).map((k) => <SelectItem key={k} value={k}>{POLICY_LABEL[k]}</SelectItem>)}</SelectContent>
                </Select>
                <FieldDescription>برای پاف و مبل کودک «همه‌چیز بماند» را انتخاب کنید تا مبل اصلی اتاق حذف نشود.</FieldDescription>
              </Field>

              <TagInput label="ممنوعیت‌ها (به انگلیسی)" value={ai.avoid} onChange={(v) => set('avoid', v)} suggestions={['showing the bed unfolded', 'adult proportions', 'replacing the existing sofa']} hint="هر مورد یک جمله‌ی کوتاه: چیزهایی که مدل نباید انجام دهد." />
            </section>
          </div>

          <SheetFooter className="sticky bottom-0 flex-row flex-wrap gap-2 border-t border-border-soft bg-surface p-4">
            <Button disabled={saving || name.trim().length < 2 || !dirty} onClick={save}>{saving ? <Spinner /> : <Save data-icon="inline-start" aria-hidden />} ذخیره</Button>
            {category && (
              <Button variant="outline" disabled={previewing || dirty} onClick={showPrompt} title={dirty ? 'اول تغییرات را ذخیره کنید' : undefined}>
                {previewing ? <Spinner /> : <Eye data-icon="inline-start" aria-hidden />} پرامپت نهایی
              </Button>
            )}
            {category && <Button variant="ghost" className="ms-auto text-error" onClick={remove}><Trash2 data-icon="inline-start" aria-hidden /> حذف</Button>}
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent dir="rtl" className="max-h-[88dvh] max-w-3xl gap-3 overflow-y-auto sm:max-w-3xl">
          <DialogTitle>پرامپت نهایی برای یک محصول این دسته</DialogTitle>
          <DialogDescription>همان متنی که به مدل تصویر فرستاده می‌شود ({preview ? toFa(preview.characters) : ''} نویسه). بخش «CATEGORY GUIDANCE» و قاعدهٔ شمارهٔ ۲ از همین دسته می‌آید.</DialogDescription>
          <pre dir="ltr" className="whitespace-pre-wrap rounded-lg bg-surface-soft p-4 text-start text-caption leading-relaxed">{preview?.text}</pre>
        </DialogContent>
      </Dialog>
    </>
  )
}
