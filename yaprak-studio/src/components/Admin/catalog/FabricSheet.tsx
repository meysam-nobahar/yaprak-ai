import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Pipette, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { ImageUploader } from '@/components/Admin/ImageUploader'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { CommercialFields } from '@/components/Admin/catalog/CommercialFields'
import { DiscardDialog } from '@/components/Admin/catalog/DiscardDialog'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Slider } from '@/components/ui/slider'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { adminCatalogService } from '@/services/adminCatalog.service'
import { averageColor } from '@/lib/color'
import { fabricSwatchStyle } from '@/lib/catalog'
import type { Fabric, FabricCollection } from '@/types/models'
import { toFa } from '@/utils/format'

const HEX = /^#[0-9a-fA-F]{6}$/

const schema = z.object({
  name: z.string().trim().min(2, 'نام پارچه را وارد کنید.'),
  code: z.string().trim().refine((v) => v === '' || /^[A-Za-z0-9-]{3,}$/.test(v), 'کد پارچه فقط حرف انگلیسی، عدد و خط تیره است.'),
  hex: z.string().regex(HEX, 'رنگ را به‌صورت #RRGGBB وارد کنید.'),
})

type Scale = 1 | 2 | 3 | 4 | 5
const SCALES = [
  { key: 'durability', label: 'دوام', low: 'کم', high: 'زیاد' },
  { key: 'lightness', label: 'روشنی رنگ', low: 'تیره', high: 'روشن' },
  { key: 'warmth', label: 'گرمی رنگ', low: 'سرد', high: 'گرم' },
] as const

interface Props {
  open: boolean
  fabric: Fabric | null
  collections: FabricCollection[]
  defaultCollectionId?: string
  onOpenChange: (open: boolean) => void
  onSaved: (fabric: Fabric) => void
  onDeleted: (id: string) => void
}

export function FabricSheet({ open, fabric, collections, defaultCollectionId, onOpenChange, onSaved, onDeleted }: Props) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [hex, setHex] = useState('#B9B58B')
  const [collectionId, setCollectionId] = useState('none')
  const [tagline, setTagline] = useState('')
  const [textures, setTextures] = useState<string[]>([])
  const [scales, setScales] = useState<Record<'durability' | 'lightness' | 'warmth', Scale>>({ durability: 3, lightness: 3, warmth: 3 })
  const [flags, setFlags] = useState({ antiStain: false, petFriendly: false, waterResistant: false })
  const [errors, setErrors] = useState<Partial<Record<'name' | 'code' | 'hex', string>>>({})
  const [pending, setPending] = useState(false)
  const [picking, setPicking] = useState(false)

  const [asking, setAsking] = useState(false)
  const [commercial, setCommercial] = useState<NonNullable<Fabric['commercial']>>({})
  const baseline = JSON.stringify([fabric?.name ?? '', fabric?.code ?? '', fabric?.hex ?? '#B9B58B', fabric ? fabric.collectionId || 'none' : defaultCollectionId || 'none', fabric?.tagline ?? '', fabric?.textures ?? (fabric?.texture ? [fabric.texture] : []), fabric?.properties.durability ?? 3, fabric?.properties.lightness ?? 3, fabric?.properties.warmth ?? 3, Boolean(fabric?.properties.antiStain), Boolean(fabric?.properties.petFriendly), Boolean(fabric?.properties.waterResistant), fabric?.commercial ?? {}])
  const dirty = open && JSON.stringify([name, code, hex, collectionId, tagline, textures, scales.durability, scales.lightness, scales.warmth, flags.antiStain, flags.petFriendly, flags.waterResistant, commercial]) !== baseline
  const requestOpen = (next: boolean) => { if (!next && dirty && !pending) setAsking(true); else onOpenChange(next) }

  useEffect(() => {
    if (!open) return
    setName(fabric?.name ?? ''); setCode(fabric?.code ?? ''); setHex(fabric?.hex ?? '#B9B58B')
    setCollectionId(fabric ? fabric.collectionId || 'none' : defaultCollectionId || 'none')
    setTagline(fabric?.tagline ?? ''); setTextures(fabric?.textures ?? (fabric?.texture ? [fabric.texture] : []))
    setScales({ durability: fabric?.properties.durability ?? 3, lightness: fabric?.properties.lightness ?? 3, warmth: fabric?.properties.warmth ?? 3 })
    setFlags({ antiStain: Boolean(fabric?.properties.antiStain), petFriendly: Boolean(fabric?.properties.petFriendly), waterResistant: Boolean(fabric?.properties.waterResistant) })
    setCommercial(fabric?.commercial ?? {})
    setErrors({})
  }, [open, fabric, defaultCollectionId])

  const pickFromTexture = async () => {
    if (!textures[0]) return
    setPicking(true)
    const found = await averageColor(textures[0])
    setPicking(false)
    if (found) { setHex(found); toast.success('رنگ از روی بافت گرفته شد', { description: found }) }
    else toast.error('رنگ از این تصویر خوانده نشد؛ آن را دستی وارد کنید.')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const parsed = schema.safeParse({ name, code, hex })
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors
      return setErrors({ name: f.name?.[0], code: f.code?.[0], hex: f.hex?.[0] })
    }
    setPending(true)
    const saved = await adminCatalogService.saveFabric({
      id: fabric?.id, name: parsed.data.name, code: parsed.data.code || undefined, hex: parsed.data.hex.toUpperCase(),
      collectionId: collectionId === 'none' ? '' : collectionId, tagline: tagline.trim() || undefined, textures,
      palette: fabric?.palette, properties: { ...scales, ...flags }, commercial: Object.keys(commercial).length ? commercial : undefined,
    })
    setPending(false)
    onSaved(saved)
    onOpenChange(false)
    toast.success(fabric ? 'پارچه به‌روز شد' : 'پارچه اضافه شد', { description: saved.name })
  }

  const remove = async () => {
    if (!fabric) return
    await adminCatalogService.deleteFabric(fabric.id)
    onDeleted(fabric.id)
    onOpenChange(false)
    toast.success('پارچه حذف شد')
  }

  const valid = HEX.test(hex)

  return (
    <>
    <Sheet open={open} onOpenChange={requestOpen}>
      <SheetContent side="left" dir="rtl" className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b border-border-soft p-5 text-start">
          <SheetTitle className="text-h3 font-bold">{fabric ? `ویرایش «${fabric.name}»` : 'پارچه‌ی جدید'}</SheetTitle>
          <SheetDescription>عکس بافت، تصویر اصلی‌ای است که هوش مصنوعی روی مبل می‌اندازد؛ هرچه واضح‌تر، نتیجه واقعی‌تر.</SheetDescription>
        </SheetHeader>

        <form id="fabric-form" onSubmit={submit} noValidate className="flex flex-1 flex-col gap-8 overflow-y-auto p-5">
          <ImageUploader label="تصاویر بافت" value={textures} onChange={setTextures} max={5} coverLabel="اصلی" hint="نزدیک و از روبه‌رو عکس بگیرید، با نور یکنواخت و بدون سایه. عکس اول بافت اصلی است." />

          <div className="flex items-center gap-4 rounded-lg bg-surface-soft p-4">
            <span className="size-16 shrink-0 rounded-full border border-border shadow-xs" style={valid ? fabricSwatchStyle({ hex, textures }) : undefined} aria-hidden />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-label font-bold">{name || 'نام پارچه'}</span>
              <span className="text-caption text-text-muted">پیش‌نمایش نشانه‌ی پارچه برای مشتری</span>
            </div>
          </div>

          <FieldGroup className="gap-5">
            <Field data-invalid={Boolean(errors.name)}>
              <FieldLabel htmlFor="f-name">نام پارچه</FieldLabel>
              <Input id="f-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.name)} autoFocus={!fabric} />
              {errors.name && <FieldError>{errors.name}</FieldError>}
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel>کلکسیون</FieldLabel>
                <Select value={collectionId} onValueChange={setCollectionId} dir="rtl">
                  <SelectTrigger className="h-12 w-full"><SelectValue /></SelectTrigger>
                  <SelectContent dir="rtl">
                    <SelectItem value="none">بدون کلکسیون</SelectItem>
                    {collections.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field data-invalid={Boolean(errors.code)}>
                <FieldLabel htmlFor="f-code">کد پارچه</FieldLabel>
                <Input id="f-code" dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder="خودکار" aria-invalid={Boolean(errors.code)} className="text-start" />
                {errors.code && <FieldError>{errors.code}</FieldError>}
              </Field>
            </div>
            <Field data-invalid={Boolean(errors.hex)}>
              <FieldLabel htmlFor="f-hex">رنگ اصلی</FieldLabel>
              <div className="flex gap-2">
                <input type="color" aria-label="انتخاب رنگ" value={valid ? hex : '#000000'} onChange={(e) => setHex(e.target.value)} className="h-12 w-12 shrink-0 cursor-pointer rounded-sm border border-border bg-card p-1" />
                <Input id="f-hex" dir="ltr" value={hex} onChange={(e) => setHex(e.target.value)} aria-invalid={Boolean(errors.hex)} className="text-start" />
                <Button type="button" variant="outline" disabled={!textures[0] || picking} onClick={pickFromTexture} aria-label="گرفتن رنگ از بافت">{picking ? <Spinner /> : <Pipette aria-hidden />}<span className="hidden sm:inline">از بافت</span></Button>
              </div>
              {errors.hex ? <FieldError>{errors.hex}</FieldError> : <FieldDescription>برای فیلتر رنگ و جستجوی پارچه استفاده می‌شود.</FieldDescription>}
            </Field>
            <Field>
              <FieldLabel htmlFor="f-tag">توضیح کوتاه برای مشتری</FieldLabel>
              <Input id="f-tag" value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="مثلاً هماهنگ با نور طبیعی اتاق" />
            </Field>
          </FieldGroup>

          <Separator />

          <section className="flex flex-col gap-5" aria-label="ویژگی‌ها">
            {SCALES.map((s) => (
              <Field key={s.key}>
                <div className="flex items-center justify-between">
                  <FieldLabel>{s.label}</FieldLabel>
                  <span className="text-label font-bold">{toFa(scales[s.key])} از {toFa(5)}</span>
                </div>
                <Slider min={1} max={5} step={1} dir="rtl" value={[scales[s.key]]} onValueChange={([v]) => setScales({ ...scales, [s.key]: v as Scale })} aria-label={s.label} />
                <div className="flex justify-between text-caption text-text-muted"><span>{s.low}</span><span>{s.high}</span></div>
              </Field>
            ))}
            <div className="flex flex-col gap-2">
              {([['antiStain', 'ضد لک'], ['petFriendly', 'مناسب حیوان خانگی'], ['waterResistant', 'مقاوم در برابر آب']] as const).map(([k, l]) => (
                <label key={k} className="flex min-h-12 cursor-pointer items-center justify-between rounded-sm border border-border-soft px-4 text-label font-semibold">
                  {l}
                  <Switch checked={flags[k]} onCheckedChange={(v) => setFlags({ ...flags, [k]: v })} />
                </label>
              ))}
            </div>
          </section>
          <CommercialFields value={commercial} onChange={setCommercial} priceLabel="قیمت هر متر" priceHint="در پیش‌فاکتور برای «قیمت هر متر × متراژ» پر می‌شود." />
        </form>

        <SheetFooter className="flex-row items-center gap-3 border-t border-border-soft p-4">
          {fabric && (
            <AlertDialog>
              <AlertDialogTrigger asChild><Button type="button" variant="ghost" className="text-error hover:text-error"><Trash2 aria-hidden /> حذف</Button></AlertDialogTrigger>
              <AlertDialogContent dir="rtl">
                <AlertDialogHeader className="text-start">
                  <AlertDialogTitle>«{fabric.name}» حذف شود؟</AlertDialogTitle>
                  <AlertDialogDescription>پارچه از کاتالوگ و از فهرست پارچه‌ی همه‌ی مبل‌ها برداشته می‌شود و دیگر در اپ مشتری دیده نمی‌شود. این کار قابل بازگشت نیست.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="gap-3 sm:justify-start">
                  <AlertDialogAction onClick={remove} className="bg-error text-white hover:bg-error/90">حذف پارچه</AlertDialogAction>
                  <AlertDialogCancel>انصراف</AlertDialogCancel>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          <span className="flex-1" />
          <Button type="button" variant="outline" size="lg" onClick={() => requestOpen(false)}>انصراف</Button>
          <Button type="submit" form="fabric-form" size="lg" disabled={pending}>{pending && <Spinner data-icon="inline-start" />} {fabric ? 'ذخیره' : 'افزودن پارچه'}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
    <DiscardDialog open={asking} onKeep={() => setAsking(false)} onDiscard={() => { setAsking(false); onOpenChange(false) }} />
    </>
  )
}
