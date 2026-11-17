import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Archive, Dices } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { ImageUploader } from '@/components/Admin/ImageUploader'
import { ModelField } from '@/components/Admin/studio/ModelField'
import { TagInput } from '@/components/Admin/TagInput'
import { Segmented } from '@/components/Customer/ChoiceChips'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { CommercialFields } from '@/components/Admin/catalog/CommercialFields'
import { DiscardDialog } from '@/components/Admin/catalog/DiscardDialog'
import { ModularEditor } from '@/components/Admin/catalog/ModularEditor'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { adminCatalogService, DuplicateSkuError } from '@/services/adminCatalog.service'
import { arrangementSize } from '@/lib/modular'
import { cn } from '@/lib/utils'
import { autoSku } from '@/lib/catalog'
import { tagsService } from '@/services/tags.service'
import type { AdminCategory, Fabric, FabricCollection, Modular, Product } from '@/types/models'
import { parseNumber, toFa } from '@/utils/format'

export const CATEGORY_LABEL: Record<Product['category'], string> = { sofa: 'مبل', chair: 'صندلی', table: 'میز', storage: 'ذخیره‌سازی' }
export const STATUS_LABEL: Record<Product['status'], string> = { active: 'فعال', draft: 'پیش‌نویس', archived: 'بایگانی' }

const TAG_SUGGESTIONS = ['مینیمال', 'مدرن', 'کلاسیک', 'اسکاندیناوی', 'ژاپندی', 'روستیک', 'دونفره', 'سه‌نفره', 'ال‌شکل', 'قابل‌حمل در آسانسور', 'مناسب خانواده']

const optionalDim = z.string().refine((v) => v.trim() === '' || parseNumber(v) > 0, 'عدد باید بیشتر از صفر باشد.')

const schema = z.object({
  name: z.string().trim().min(2, 'نام محصول را وارد کنید.'),
  sku: z.string().trim().refine((v) => v === '' || /^[A-Za-z0-9-]{3,}$/.test(v), 'کد کالا فقط حرف انگلیسی، عدد و خط تیره و دست‌کم ۳ نویسه است.'),
  width: optionalDim,
  depth: optionalDim,
  height: optionalDim,
})

/** "مبلمان › پاف": a category with its parents, so the picker is unambiguous. */
const pathOf = (all: AdminCategory[], c: AdminCategory): string => {
  const parent = c.parentId ? all.find((x) => x.id === c.parentId) : undefined
  return parent ? `${pathOf(all, parent)} › ${c.name}` : c.name
}

type TabId = 'info' | 'photos' | 'modular' | 'fabric'
const TABS: { id: TabId; label: string }[] = [
  { id: 'info', label: 'مشخصات' },
  { id: 'photos', label: 'عکس‌ها' },
  { id: 'modular', label: 'ماژولار' },
  { id: 'fabric', label: 'پارچه و قیمت' },
]

type Errors = Partial<Record<'name' | 'sku' | 'width' | 'depth' | 'height' | 'fabrics', string>>

interface Props {
  open: boolean
  product: Product | null
  fabrics: Fabric[]
  categories: AdminCategory[]
  collections: FabricCollection[]
  productCollections: string[]
  existingSkus: string[]
  onOpenChange: (open: boolean) => void
  onSaved: (product: Product) => void
}

export function ProductSheet({ open, product, fabrics, categories, collections, productCollections, existingSkus, onOpenChange, onSaved }: Props) {
  // tags the team keeps (and already uses) come first, then the built-in ideas
  const [known, setKnown] = useState<string[]>([])
  useEffect(() => { tagsService.list().then((l) => setKnown(l.map((t) => t.name))).catch(() => undefined) }, [])
  const suggestions = useMemo(() => [...new Set([...known, ...TAG_SUGGESTIONS])], [known])
  const [name, setName] = useState('')
  const [sku, setSku] = useState('')
  const [category, setCategory] = useState<Product['category']>('sofa')
  const [categoryId, setCategoryId] = useState('')
  const [collection, setCollection] = useState('')
  const [seats, setSeats] = useState('')
  const [description, setDescription] = useState('')
  const [aiNotes, setAiNotes] = useState('')
  const [chaiseSide, setChaiseSide] = useState<'' | 'left' | 'right'>('')
  const [dims, setDims] = useState({ width: '', depth: '', height: '' })
  const [tags, setTags] = useState<string[]>([])
  const [published, setPublished] = useState<'active' | 'draft'>('draft')
  const [allFabrics, setAllFabrics] = useState(true)
  const [compatible, setCompatible] = useState<string[]>([])
  const [images, setImages] = useState<string[]>([])
  const [refs, setRefs] = useState<string[]>([])
  const [model3d, setModel3d] = useState('')
  const [modular, setModular] = useState<Modular | undefined>()
  const [errors, setErrors] = useState<Errors>({})
  const [tab, setTab] = useState<TabId>('info')
  const [pending, setPending] = useState(false)

  const [asking, setAsking] = useState(false)
  const [commercial, setCommercial] = useState<NonNullable<Product['commercial']>>({})
  const baseline = useMemo(() => {
    const d = product?.dimensions
    return JSON.stringify([product?.name ?? '', product?.sku ?? '', product?.category ?? 'sofa', product?.categoryId ?? '', product?.collection ?? '', product?.seats ?? '', product?.description ?? '', product?.aiNotes ?? '', product?.chaiseSide ?? '', d?.width ? toFa(d.width) : '', d?.depth ? toFa(d.depth) : '', d?.height ? toFa(d.height) : '', product?.tags ?? [], product?.status === 'active' ? 'active' : 'draft', !product || product.compatibleFabrics.length === 0, product?.compatibleFabrics ?? [], product?.images ?? [], product?.referenceImages ?? [], product?.commercial ?? {}, product?.model3d?.url ?? '', product?.modular ?? null])
  }, [product])
  const dirty = open && JSON.stringify([name, sku, category, categoryId, collection, seats, description, aiNotes, chaiseSide, dims.width, dims.depth, dims.height, tags, published, allFabrics, compatible, images, refs, commercial, model3d, modular ?? null]) !== baseline
  const requestOpen = (next: boolean) => { if (!next && dirty && !pending) setAsking(true); else onOpenChange(next) }

  useEffect(() => {
    if (!open) return
    const d = product?.dimensions
    setName(product?.name ?? ''); setSku(product?.sku ?? ''); setCategory(product?.category ?? 'sofa'); setCategoryId(product?.categoryId ?? ''); setCollection(product?.collection ?? '')
    setSeats(product?.seats ?? ''); setDescription(product?.description ?? ''); setAiNotes(product?.aiNotes ?? ''); setChaiseSide(product?.chaiseSide ?? '')
    setDims({ width: d?.width ? toFa(d.width) : '', depth: d?.depth ? toFa(d.depth) : '', height: d?.height ? toFa(d.height) : '' })
    setTags(product?.tags ?? []); setPublished(product?.status === 'active' ? 'active' : 'draft')
    setAllFabrics(!product || product.compatibleFabrics.length === 0); setCompatible(product?.compatibleFabrics ?? [])
    setImages(product?.images ?? []); setRefs(product?.referenceImages ?? []); setCommercial(product?.commercial ?? {}); setModel3d(product?.model3d?.url ?? ''); setModular(product?.modular); setErrors({}); setTab('info')
  }, [open, product])

  const byCollection = useMemo(() => {
    const groups = collections.map((c) => ({ id: c.id, name: c.name, items: fabrics.filter((f) => f.collectionId === c.id) }))
    const loose = fabrics.filter((f) => !collections.some((c) => c.id === f.collectionId))
    return (loose.length ? [...groups, { id: '', name: 'بدون کلکسیون', items: loose }] : groups).filter((g) => g.items.length)
  }, [collections, fabrics])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const parsed = schema.safeParse({ name, sku, width: dims.width, depth: dims.depth, height: dims.height })
    const next: Errors = {}
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors
      Object.assign(next, { name: f.name?.[0], sku: f.sku?.[0], width: f.width?.[0], depth: f.depth?.[0], height: f.height?.[0] })
    }
    if (!allFabrics && compatible.length === 0) next.fabrics = 'دست‌کم یک پارچه انتخاب کنید یا «همه‌ی پارچه‌ها» را روشن بگذارید.'
    if (Object.values(next).some(Boolean)) {
      // show the tab that holds the first problem
      setTab(next.name || next.sku || next.width || next.depth || next.height ? 'info' : 'fabric')
      return setErrors(next)
    }

    let w = parseNumber(dims.width)
    let depth = parseNumber(dims.depth)
    let height = parseNumber(dims.height)
    // a modular sofa without its own size takes the one of its first arrangement (cards, fit and the studio use it)
    const first = modular?.arrangements[0]
    if (modular && first && !(w > 0)) {
      const size = arrangementSize(modular, first)
      if (size.width > 0) { w = size.width; depth = size.depth; height = size.height }
    }
    // the cover and the quality gate look at the product's own photos: an arrangement photo stands in when there is none
    const cover = modular?.arrangements.flatMap((a) => a.images)[0]
    const shownImages = images.length === 0 && cover ? [cover] : images
    const shownRefs = refs.length === 0 && cover ? [cover] : refs
    setPending(true)
    try {
      const saved = await adminCatalogService.saveProduct({
        id: product?.id, name: name.trim(), sku: sku.trim() || undefined, category, categoryId: categoryId || null, collection: collection.trim() || 'بدون مجموعه',
        seats: seats.trim(), description: description.trim(), aiNotes: aiNotes.trim(), chaiseSide: chaiseSide || undefined, tags,
        dimensions: w > 0 ? { width: w, depth, height } : undefined,
        status: product?.status === 'archived' ? 'archived' : published,
        compatibleFabrics: allFabrics ? [] : compatible, images: shownImages, referenceImages: shownRefs, commercial: Object.keys(commercial).length ? commercial : undefined,
        model3d: model3d ? { url: model3d } : undefined,
        modular,
      })
      onSaved(saved)
      onOpenChange(false)
      toast.success(product ? 'محصول به‌روز شد' : 'محصول اضافه شد', { description: saved.name })
    } catch (err) {
      if (err instanceof DuplicateSkuError) setErrors({ sku: err.message })
      else toast.error('ذخیره انجام نشد. دوباره تلاش کنید.')
    } finally {
      setPending(false)
    }
  }

  const archive = async () => {
    if (!product) return
    const saved = await adminCatalogService.setProductStatus(product.id, product.status === 'archived' ? 'draft' : 'archived')
    onSaved(saved)
    onOpenChange(false)
    toast.success(saved.status === 'archived' ? 'محصول بایگانی شد' : 'محصول به پیش‌نویس برگشت')
  }

  const toggleFabric = (id: string, on: boolean) => setCompatible(on ? [...compatible, id] : compatible.filter((x) => x !== id))

  return (
    <>
    <Sheet open={open} onOpenChange={requestOpen}>
      <SheetContent side="left" dir="rtl" className="w-full gap-0 sm:max-w-2xl">
        <SheetHeader className="border-b border-border-soft p-5 text-start">
          <SheetTitle className="text-h3 font-bold">{product ? `ویرایش «${product.name}»` : 'محصول جدید'}</SheetTitle>
          <SheetDescription className="max-sm:hidden">{product ? 'تغییرات بعد از ذخیره در اپ مشتری دیده می‌شود.' : 'فقط نام لازم است؛ بقیه را می‌توانید بعداً کامل کنید.'}</SheetDescription>
        </SheetHeader>

        <nav aria-label="بخش‌های فرم محصول" className="flex shrink-0 gap-2 overflow-x-auto border-b border-border-soft bg-background px-5 py-3 scrollbar-none">
          {TABS.map((t) => {
            const on = tab === t.id
            const bad = (t.id === 'info' && (errors.name || errors.sku || errors.width || errors.depth || errors.height)) || (t.id === 'fabric' && errors.fabrics)
            const count = t.id === 'modular' && modular ? modular.modules.length : 0
            return (
              <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => setTab(t.id)} className={cn('press relative inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-4 text-label font-semibold', on ? 'bg-brand-green text-white' : 'bg-black/[0.05] text-text-secondary hover:text-text-primary')}>
                {t.label}{count > 0 && <span className="text-caption opacity-80">· {toFa(count)}</span>}
                {bad && <span aria-label="خطا" className="absolute -end-0.5 -top-0.5 size-3 rounded-full bg-error" />}
              </button>
            )
          })}
        </nav>

        <form id="product-form" onSubmit={submit} noValidate className="flex flex-1 flex-col gap-6 overflow-y-auto p-5">
          <div hidden={tab !== 'info'} className="flex shrink-0 flex-col gap-8">
          <FieldGroup className="gap-5">
            <Field data-invalid={Boolean(errors.name)}>
              <FieldLabel htmlFor="p-name">نام محصول</FieldLabel>
              <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.name)} autoFocus={!product} />
              {errors.name && <FieldError>{errors.name}</FieldError>}
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel>دسته‌بندی</FieldLabel>
                <Select value={categoryId || 'none'} onValueChange={(v) => setCategoryId(v === 'none' ? '' : v)} dir="rtl">
                  <SelectTrigger className="h-12 w-full"><SelectValue /></SelectTrigger>
                  <SelectContent dir="rtl">
                    <SelectItem value="none">بدون دسته</SelectItem>
                    {categories.map((c) => <SelectItem key={c.id} value={c.id}>{pathOf(categories, c)}</SelectItem>)}
                  </SelectContent>
                </Select>
                <FieldDescription className="max-sm:hidden">مشتری بر اساس دسته محصول را می‌بیند و راهنمای هوش مصنوعی دسته روی تصویر اعمال می‌شود.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="p-col">مجموعه‌ی محصول</FieldLabel>
                <Input id="p-col" list="product-collections" value={collection} onChange={(e) => setCollection(e.target.value)} placeholder="مثلاً آتلیه ۱۴۰۵" />
                <datalist id="product-collections">{productCollections.map((c) => <option key={c} value={c} />)}</datalist>
              </Field>
            </div>
            <Field>
              <FieldLabel>وضعیت انتشار</FieldLabel>
              <Segmented label="وضعیت انتشار" value={published} onChange={setPublished} options={[{ value: 'draft', label: 'پیش‌نویس' }, { value: 'active', label: 'فعال در اپ مشتری' }]} />
              {product?.status === 'archived' && <FieldDescription className="max-sm:hidden">این محصول بایگانی است. با ذخیره، بایگانی می‌ماند؛ برای بازگرداندن از دکمه‌ی پایین استفاده کنید.</FieldDescription>}
            </Field>
          </FieldGroup>

          <Separator />

          <TagInput label="برچسب‌ها" value={tags} onChange={setTags} suggestions={suggestions} hint="برای فیلتر سبک و جستجو در اپ مشتری استفاده می‌شود؛ هر برچسبی که بخواهید اضافه کنید." />

          <Separator />

          <section className="flex flex-col gap-4" aria-label="ابعاد">
            <div className="flex flex-col gap-1">
              <h3 className="text-label font-semibold">ابعاد <span className="font-normal text-text-muted">(اختیاری)</span></h3>
              <p className="text-caption text-text-muted max-sm:hidden">اگر خالی بگذارید مشکلی پیش نمی‌آید؛ فقط اندازه به مشتری نشان داده نمی‌شود.</p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {(['width', 'depth', 'height'] as const).map((k) => (
                <Field key={k} data-invalid={Boolean(errors[k])}>
                  <FieldLabel htmlFor={`p-${k}`}>{{ width: 'عرض', depth: 'عمق', height: 'ارتفاع' }[k]}</FieldLabel>
                  <Input id={`p-${k}`} inputMode="decimal" placeholder="سانتی‌متر" value={dims[k]} onChange={(e) => setDims({ ...dims, [k]: e.target.value })} aria-invalid={Boolean(errors[k])} />
                  {errors[k] && <FieldError>{errors[k]}</FieldError>}
                </Field>
              ))}
            </div>
          </section>

          <Separator />

          <FieldGroup className="gap-5">
            <Field>
              <FieldLabel htmlFor="p-desc">توضیح کوتاه</FieldLabel>
              <Textarea id="p-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="resize-none rounded-sm p-4" placeholder="یک یا دو جمله برای مشتری…" />
            </Field>
            <Field>
              <FieldLabel htmlFor="p-ai">مشخصات ظاهری برای هوش مصنوعی</FieldLabel>
              <Textarea id="p-ai" rows={4} dir="ltr" value={aiNotes} onChange={(e) => setAiNotes(e.target.value)} className="resize-none rounded-sm p-4 text-start" placeholder="English, visual only: shape, arms, back and seat cushions, legs and their material, upholstery in the photo…" />
              <FieldDescription className="max-sm:hidden">اختیاری. پرامپت پیش‌فرض این متن را نمی‌فرستد، چون شکل مبل را از عکس‌ها برمی‌دارد و متنی که با عکس نخواند (مثل سمت شزلون) مدل را گمراه می‌کند. فقط پرامپتی که خودتان با {'{{model_details}}'} نوشته باشید از آن استفاده می‌کند. مهم‌تر از این متن: ۲ تا ۳ عکس تمیز (پس‌زمینهٔ ساده، کل مبل در قاب) و ابعاد واقعی.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel>سمت شزلون در عکس</FieldLabel>
              <Select value={chaiseSide || 'none'} onValueChange={(v) => setChaiseSide(v === 'none' ? '' : (v as 'left' | 'right'))} dir="rtl">
                <SelectTrigger className="h-12 w-full"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">
                  <SelectItem value="none">شزلون ندارد</SelectItem>
                  <SelectItem value="left">سمت چپ عکس</SelectItem>
                  <SelectItem value="right">سمت راست عکس</SelectItem>
                </SelectContent>
              </Select>
              <FieldDescription className="max-sm:hidden">همان‌طور که در عکس محصول دیده می‌شود. با این مقدار مشتری می‌تواند شزلون را سمت دیگر هم ببیند؛ عکس آینه‌ای برگردانده می‌شود.</FieldDescription>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="p-seats">ظرفیت نشستن</FieldLabel>
                <Input id="p-seats" value={seats} onChange={(e) => setSeats(e.target.value)} placeholder="مثلاً ۳ تا ۴ نفر" />
              </Field>
              <Field data-invalid={Boolean(errors.sku)}>
                <FieldLabel htmlFor="p-sku">کد کالا</FieldLabel>
                <div className="flex gap-2">
                  <Input id="p-sku" dir="ltr" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="خودکار" aria-invalid={Boolean(errors.sku)} className="text-start" />
                  <Button type="button" variant="outline" size="icon" aria-label="ساخت کد کالای خودکار" onClick={() => setSku(autoSku(category, existingSkus))}><Dices aria-hidden /></Button>
                </div>
                {errors.sku ? <FieldError>{errors.sku}</FieldError> : <FieldDescription className="max-sm:hidden">خالی بماند، سامانه یک کد می‌سازد.</FieldDescription>}
              </Field>
            </div>
          </FieldGroup>
          </div>
          <div hidden={tab !== 'photos'} className="flex shrink-0 flex-col gap-8">
          <section className="flex flex-col gap-6" aria-label="تصاویر">
            <ImageUploader label="گالری محصول" value={images} onChange={setImages} max={10} hint="عکس اول در کارت محصول نمایش داده می‌شود. عکس‌ها را می‌کشید و رها می‌کنید یا انتخاب می‌کنید." />
            <ImageUploader label="تصاویر مرجع برای تولید تصویر" value={refs} onChange={setRefs} max={6} cover={false} hint="مبل از روبه‌رو و از یک زاویه‌ی کمی کج، با پس‌زمینه‌ی ساده و نور یکنواخت. هرچه واضح‌تر باشد، مبل در عکس اتاق دقیق‌تر ساخته می‌شود." />
            <ModelField value={model3d} onChange={setModel3d} />
          </section>
          </div>
          <div hidden={tab !== 'modular'} className="flex shrink-0 flex-col gap-8">
          <ModularEditor value={modular} onChange={setModular} />
          </div>
          <div hidden={tab !== 'fabric'} className="flex shrink-0 flex-col gap-8">
          <section className="flex flex-col gap-4" aria-label="پارچه‌های سازگار">
            <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-sm border border-input bg-card px-4">
              <span className="flex flex-col"><span className="text-label font-semibold">همه‌ی پارچه‌ها</span><span className="text-caption text-text-muted">مشتری می‌تواند هر پارچه‌ای را روی این مبل ببیند. پارچه‌ی جدید خودکار اضافه می‌شود.</span></span>
              <Switch checked={allFabrics} onCheckedChange={setAllFabrics} />
            </label>
            {!allFabrics && (
              <div className="flex flex-col gap-4">
                {byCollection.map((g) => {
                  const ids = g.items.map((f) => f.id)
                  const all = ids.every((id) => compatible.includes(id))
                  return (
                    <div key={g.id || 'none'} className="flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-label font-semibold">{g.name}</span>
                        <Button type="button" variant="ghost" size="xs" onClick={() => setCompatible(all ? compatible.filter((c) => !ids.includes(c)) : [...new Set([...compatible, ...ids])])}>{all ? 'برداشتن همه' : 'انتخاب همه'}</Button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {g.items.map((f) => (
                          <label key={f.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-sm border border-input bg-card px-3 text-label hover:bg-surface-soft">
                            <Checkbox checked={compatible.includes(f.id)} onCheckedChange={(c) => toggleFabric(f.id, Boolean(c))} />
                            <span className="size-5 shrink-0 rounded-full border border-border" style={{ backgroundColor: f.hex }} aria-hidden />
                            <span className="truncate">{f.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )
                })}
                {errors.fabrics && <p role="alert" className="text-caption text-error">{errors.fabrics}</p>}
              </div>
            )}
          </section>

          <Separator />

          <CommercialFields value={commercial} onChange={setCommercial} priceLabel="قیمت پایه‌ی مبل" priceHint="بدون پارچه؛ در پیش‌فاکتور به‌عنوان قیمت واحد پر می‌شود." />
          </div>
        </form>

        <SheetFooter className="flex-row flex-wrap items-center gap-3 border-t border-border-soft p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {product && (
            <Button type="button" variant="ghost" onClick={archive} className="order-3 h-11 w-full text-text-secondary sm:order-none sm:w-auto"><Archive aria-hidden /> {product.status === 'archived' ? 'بازگرداندن' : 'بایگانی'}</Button>
          )}
          <span className="hidden flex-1 sm:block" />
          <Button type="button" variant="outline" size="lg" className="flex-1 sm:flex-none" onClick={() => requestOpen(false)}>انصراف</Button>
          <Button type="submit" form="product-form" size="lg" className="flex-1 sm:flex-none" disabled={pending}>{pending && <Spinner data-icon="inline-start" />} {product ? 'ذخیره‌ی تغییرات' : 'افزودن محصول'}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
    <DiscardDialog open={asking} onKeep={() => setAsking(false)} onDiscard={() => { setAsking(false); onOpenChange(false) }} />
    </>
  )
}
