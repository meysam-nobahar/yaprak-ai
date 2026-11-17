import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { ImageUploader } from '@/components/Admin/ImageUploader'
import { Segmented } from '@/components/Customer/ChoiceChips'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { HANDED, ROLE_LABEL } from '@/lib/modular'
import { moneyText, readMoney, toRial, toToman } from '@/lib/quote'
import type { ModuleRole, ProductModule } from '@/types/models'
import { parseNumber, toFa } from '@/utils/format'

interface Props {
  open: boolean
  module: ProductModule | null
  /** How many arrangements use this module (deleting it takes it out of them). */
  usedIn: number
  onOpenChange: (open: boolean) => void
  onSave: (module: Omit<ProductModule, 'id'>) => void
  onDelete: () => void
}

type Errors = Partial<Record<'name' | 'width' | 'depth', string>>

/** One module of a modular sofa: what it is, its true size, its price and its photos (or the maker's drawing). */
export function ModuleDialog({ open, module, usedIn, onOpenChange, onSave, onDelete }: Props) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [role, setRole] = useState<ModuleRole>('arm')
  const [hand, setHand] = useState<'left' | 'right' | 'none'>('left')
  const [round, setRound] = useState(false)
  const [dims, setDims] = useState({ width: '', depth: '', height: '' })
  const [price, setPrice] = useState('')
  const [meters, setMeters] = useState('')
  const [description, setDescription] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [errors, setErrors] = useState<Errors>({})

  useEffect(() => {
    if (!open) return
    const d = module?.dimensions
    setName(module?.name ?? ''); setCode(module?.code ?? ''); setRole(module?.role ?? 'arm'); setHand(module?.hand ?? (module ? 'none' : 'left'))
    setRound(module?.shape === 'round')
    setDims({ width: d ? toFa(d.width) : '', depth: d ? toFa(d.depth) : '', height: d?.height ? toFa(d.height) : '' })
    setPrice(module?.commercial?.price ? moneyText(toToman(module.commercial.price)) : ''); setMeters(module?.commercial?.fabricMeters ? toFa(module.commercial.fabricMeters) : '')
    setDescription(module?.description ?? ''); setImages(module?.images ?? []); setErrors({})
  }, [open, module])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    // the dialog is portalled out of the product form but React still bubbles its events into it: stop here, or the product is saved too
    e.stopPropagation()
    const w = parseNumber(dims.width)
    const d = parseNumber(dims.depth)
    const next: Errors = {}
    if (!name.trim()) next.name = 'نام قطعه را بنویسید.'
    if (!(w >= 10 && w <= 600)) next.width = 'عرض بین ۱۰ و ۶۰۰ سانت.'
    if (!(d >= 10 && d <= 600)) next.depth = 'عمق بین ۱۰ و ۶۰۰ سانت.'
    if (Object.values(next).some(Boolean)) return setErrors(next)
    const toman = readMoney(price)
    const m = parseNumber(meters)
    const commercial = { ...module?.commercial, price: toman > 0 ? toRial(toman) : undefined, fabricMeters: m > 0 ? m : undefined }
    for (const k of Object.keys(commercial) as (keyof typeof commercial)[]) if (commercial[k] === undefined) delete commercial[k]
    onSave({
      name: name.trim(), code: code.trim(), role, hand: HANDED.includes(role) && hand !== 'none' ? hand : null, shape: round ? 'round' : 'rect',
      dimensions: { width: w, depth: d, height: Math.max(0, parseNumber(dims.height)) }, description: description.trim(), images,
      ...(Object.keys(commercial).length ? { commercial } : {}),
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[90dvh] max-w-2xl gap-5 overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="text-start">
          <DialogTitle>{module ? `ویرایش «${module.name}»` : 'قطعهٔ تازه'}</DialogTitle>
          <DialogDescription className="max-sm:hidden">ابعاد واقعی قطعه، از دید کسی که روبه‌روی مبل ایستاده است.</DialogDescription>
        </DialogHeader>
        <form id="module-form" onSubmit={submit} noValidate className="flex flex-col gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={Boolean(errors.name)}>
              <FieldLabel htmlFor="m-name">نام قطعه</FieldLabel>
              <Input id="m-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً دسته‌دار چپ ۲۱۴" aria-invalid={Boolean(errors.name)} autoFocus={!module} />
              {errors.name && <FieldError>{errors.name}</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor="m-code">کد قطعه</FieldLabel>
              <Input id="m-code" dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder="GDM-ARM-214-SX" className="text-start" maxLength={40} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel>نوع قطعه</FieldLabel>
              <Select value={role} onValueChange={(v) => setRole(v as ModuleRole)} dir="rtl">
                <SelectTrigger className="h-12 w-full"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">
                  {(Object.keys(ROLE_LABEL) as ModuleRole[]).map((r) => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}
                </SelectContent>
              </Select>
              <FieldDescription className="max-sm:hidden">جای پشتی و دسته روی نقشه از همین می‌آید.</FieldDescription>
            </Field>
            {HANDED.includes(role) ? (
              <Field>
                <FieldLabel>{role === 'corner' ? 'پشتی دوم کدام طرف است؟' : 'دسته کدام طرف است؟'}</FieldLabel>
                <Segmented label="سمت دسته" value={hand} onChange={setHand} options={[{ value: 'left', label: 'چپ (SX)' }, { value: 'right', label: 'راست (DX)' }, { value: 'none', label: 'ندارد' }]} />
                <FieldDescription className="max-sm:hidden">از روبه‌روی مبل.</FieldDescription>
              </Field>
            ) : (
              <Field>
                <FieldLabel>شکل از بالا</FieldLabel>
                <Segmented label="شکل از بالا" value={round ? 'round' : 'rect'} onChange={(v) => setRound(v === 'round')} options={[{ value: 'rect', label: 'چهارگوش' }, { value: 'round', label: 'گرد' }]} />
              </Field>
            )}
          </div>
          <div className="grid grid-cols-3 gap-3">
            {(['width', 'depth', 'height'] as const).map((k) => (
              <Field key={k} data-invalid={Boolean(errors[k as keyof Errors])}>
                <FieldLabel htmlFor={`m-${k}`}>{{ width: 'عرض (کنار پشتی)', depth: 'عمق', height: 'ارتفاع' }[k]}</FieldLabel>
                <Input id={`m-${k}`} inputMode="decimal" placeholder="سانتی‌متر" value={dims[k]} onChange={(e) => setDims({ ...dims, [k]: e.target.value })} aria-invalid={Boolean(errors[k as keyof Errors])} />
                {errors[k as keyof Errors] && <FieldError>{errors[k as keyof Errors]}</FieldError>}
              </Field>
            ))}
          </div>
          <div className="grid gap-4 rounded-lg border border-border-soft bg-surface-soft p-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="m-price">قیمت قطعه (تومان)</FieldLabel>
              <Input id="m-price" dir="ltr" inputMode="numeric" value={price} onChange={(e) => setPrice(readMoney(e.target.value) ? moneyText(readMoney(e.target.value)) : '')} className="h-11 text-start" placeholder="0" />
              <FieldDescription className="max-sm:hidden">فقط تیم می‌بیند؛ قیمت چیدمان جمع قطعه‌هاست.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="m-meters">پارچهٔ لازم (متر)</FieldLabel>
              <Input id="m-meters" inputMode="decimal" value={meters} onChange={(e) => setMeters(e.target.value)} className="h-11" placeholder="مثلاً ۶٫۵" />
            </Field>
          </div>
          <ImageUploader label="عکس یا نقشهٔ قطعه" value={images} onChange={setImages} max={4} cover={false} hint="عکس قطعه یا نقشهٔ فنی سازنده؛ برای تیم و مشتری. هوش مصنوعی عکس‌های خود چیدمان را می‌گیرد." />
          <Field>
            <FieldLabel htmlFor="m-desc">توضیح کوتاه</FieldLabel>
            <Textarea id="m-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={400} className="resize-none rounded-sm p-3" />
          </Field>
        </form>
        <DialogFooter className="flex-row items-center gap-3">
          {module && (
            <Button type="button" variant="ghost" className="text-error" onClick={() => { onDelete(); onOpenChange(false) }}>
              <Trash2 aria-hidden /> حذف{usedIn > 0 ? ` (از ${toFa(usedIn)} چیدمان هم برداشته می‌شود)` : ''}
            </Button>
          )}
          <span className="flex-1" />
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>انصراف</Button>
          <Button type="submit" form="module-form">{module ? 'ذخیره' : 'افزودن قطعه'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
