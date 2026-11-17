import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { ImageUploader } from '@/components/Admin/ImageUploader'
import { PlanEditor } from '@/components/Admin/catalog/PlanEditor'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { arrangementTotals, FORM_LABEL, planPieces } from '@/lib/modular'
import { formatToman } from '@/lib/quote'
import type { Arrangement, ArrangementForm, ArrangementItem, Modular } from '@/types/models'
import { toFa } from '@/utils/format'

interface Props {
  open: boolean
  modular: Modular
  arrangement: Arrangement | null
  onOpenChange: (open: boolean) => void
  onSave: (arrangement: Omit<Arrangement, 'id'>) => void
  onDelete: () => void
}

/** One arrangement: its name and outline, the modules on the plan, and photos of it (what the image model copies). */
export function ArrangementDialog({ open, modular, arrangement, onOpenChange, onSave, onDelete }: Props) {
  const [name, setName] = useState('')
  const [form, setForm] = useState<ArrangementForm>('straight')
  const [items, setItems] = useState<ArrangementItem[]>([])
  const [images, setImages] = useState<string[]>([])
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string>()
  // the outline is guessed from the plan until the person chooses one
  const [formChosen, setFormChosen] = useState(false)
  // the editor keeps its own view; a fresh one for each arrangement
  const [session, setSession] = useState(0)

  useEffect(() => {
    if (!open) return
    setName(arrangement?.name ?? ''); setForm(arrangement?.form ?? 'straight'); setFormChosen(Boolean(arrangement)); setItems(arrangement?.items ?? [])
    setImages(arrangement?.images ?? []); setDescription(arrangement?.description ?? ''); setError(undefined)
    setSession((s) => s + 1)
  }, [open, arrangement])

  const totals = arrangementTotals(modular, { items })
  const changeItems = (next: typeof items) => {
    setItems(next)
    if (!formChosen) {
      const joined = planPieces(modular, { items: next }).filter((p) => p.module.role !== 'ottoman')
      const depths = joined.map((p) => p.module.dimensions.depth)
      setForm(joined.length > 1 && Math.max(...depths) - Math.min(...depths) > 20 ? 'L' : 'straight')
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    // the dialog is portalled out of the product form but React still bubbles its events into it: stop here, or the product is saved too
    e.stopPropagation()
    if (!name.trim()) return setError('نام چیدمان را بنویسید.')
    if (!items.length) return setError('دست‌کم یک قطعه روی نقشه بگذارید.')
    onSave({ name: name.trim(), form, items, images, description: description.trim() })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[94dvh] max-w-4xl gap-5 overflow-y-auto sm:max-w-4xl">
        <DialogHeader className="text-start">
          <DialogTitle>{arrangement ? `چیدمان «${arrangement.name}»` : 'چیدمان تازه'}</DialogTitle>
          <DialogDescription className="max-sm:hidden">قطعه‌ها را روی نقشه کنار هم بگذارید؛ لبه‌ها خودشان به هم می‌چسبند. نقشه همراه عکس‌ها به هوش مصنوعی داده می‌شود.</DialogDescription>
        </DialogHeader>
        <form id="arrangement-form" onSubmit={submit} noValidate className="flex flex-col gap-5">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
            <Field data-invalid={Boolean(error && !name.trim())}>
              <FieldLabel htmlFor="a-name">نام چیدمان</FieldLabel>
              <Input id="a-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً ال با شزلون راست" maxLength={60} />
            </Field>
            <Field>
              <FieldLabel>شکل کلی</FieldLabel>
              <Select value={form} onValueChange={(v) => { setFormChosen(true); setForm(v as ArrangementForm) }} dir="rtl">
                <SelectTrigger className="h-12 w-full"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">
                  {(Object.keys(FORM_LABEL) as ArrangementForm[]).map((f) => <SelectItem key={f} value={f}>{FORM_LABEL[f]}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <PlanEditor key={session} modular={modular} items={items} onChange={changeItems} />

          <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-lg bg-surface-soft px-4 py-3 text-caption">
            <span>قیمت چیدمان: <b className="font-bold">{totals.price !== undefined && totals.count ? `${formatToman(totals.price)} تومان` : 'قیمت بعضی قطعه‌ها وارد نشده'}</b></span>
            {totals.fabricMeters > 0 && <span>پارچه: <b className="font-bold">{toFa(Math.round(totals.fabricMeters * 10) / 10)} متر</b></span>}
          </div>

          <ImageUploader label="عکس‌های همین چیدمان" value={images} onChange={setImages} max={4} hint="مهم‌ترین بخش برای هوش مصنوعی: عکسی که فقط همین مبل با همین چیدمان در آن باشد (بی میز و فرش شلوغ). عکس اول به مشتری هم نشان داده می‌شود." />
          <Field>
            <FieldLabel htmlFor="a-desc">توضیح برای مشتری</FieldLabel>
            <Textarea id="a-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} className="resize-none rounded-sm p-3" placeholder="مثلاً مناسب نشیمن‌های بزرگ، با شزلون برای دراز کشیدن" />
            <FieldDescription className="max-sm:hidden">اختیاری.</FieldDescription>
          </Field>
          {error && <FieldError>{error}</FieldError>}
        </form>
        <DialogFooter className="flex-row items-center gap-3">
          {arrangement && <Button type="button" variant="ghost" className="text-error" onClick={() => { onDelete(); onOpenChange(false) }}><Trash2 aria-hidden /> حذف چیدمان</Button>}
          <span className="flex-1" />
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>انصراف</Button>
          <Button type="submit" form="arrangement-form">{arrangement ? 'ذخیره' : 'افزودن چیدمان'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
