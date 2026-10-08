import { useState } from 'react'
import type { FormEvent } from 'react'
import { UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { crmService } from '@/services/crm.service'
import { STAGES } from '@/types/admin'
import type { CrmCustomer, Stage } from '@/types/admin'

const schema = z.object({
  name: z.string().trim().min(3, 'نام را کامل بنویسید.'),
  phone: z.string().regex(/^09\d{9}$/, 'شماره‌ی موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.'),
})

const SOURCES = ['سایت', 'اینستاگرام', 'مشاور', 'تماس تلفنی']

interface Props {
  ownerId?: string
  onCreated: (customer: CrmCustomer) => void
}

export function NewCustomerDialog({ ownerId, onCreated }: Props) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [stage, setStage] = useState<Stage>('new')
  const [source, setSource] = useState(SOURCES[0])
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({})
  const [pending, setPending] = useState(false)

  const reset = () => {
    setName(''); setPhone(''); setStage('new'); setSource(SOURCES[0]); setErrors({})
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const digits = phone.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/\D/g, '')
    const parsed = schema.safeParse({ name, phone: digits })
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors
      return setErrors({ name: f.name?.[0], phone: f.phone?.[0] })
    }
    setPending(true)
    try {
      const created = await crmService.create({ name: parsed.data.name, phone: parsed.data.phone, stage, source }, ownerId)
      setOpen(false)
      reset()
      onCreated(created)
      toast.success('مشتری اضافه شد', { description: created.name })
    } catch (err) {
      // e.g. the number already belongs to a customer
      setErrors({ phone: err instanceof Error ? err.message : 'ثبت مشتری انجام نشد.' })
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) reset() }}>
      <DialogTrigger asChild>
        <Button><UserPlus aria-hidden /> افزودن مشتری</Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="max-w-md gap-6">
        <DialogHeader className="text-start">
          <DialogTitle className="text-h3 font-bold">مشتری جدید</DialogTitle>
          <DialogDescription>اطلاعات اولیه را وارد کنید؛ بقیه را بعداً در پرونده‌ی مشتری کامل می‌کنید.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex flex-col gap-6">
          <FieldGroup>
            <Field data-invalid={Boolean(errors.name)}>
              <FieldLabel htmlFor="c-name">نام و نام خانوادگی</FieldLabel>
              <Input id="c-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.name)} autoComplete="off" />
              {errors.name && <FieldError>{errors.name}</FieldError>}
            </Field>
            <Field data-invalid={Boolean(errors.phone)}>
              <FieldLabel htmlFor="c-phone">شماره‌ی موبایل</FieldLabel>
              <Input id="c-phone" inputMode="tel" dir="ltr" placeholder="09123456789" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={Boolean(errors.phone)} className="text-start" />
              {errors.phone && <FieldError>{errors.phone}</FieldError>}
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel>مرحله‌ی فروش</FieldLabel>
                <Select value={stage} onValueChange={(v) => setStage(v as Stage)} dir="rtl">
                  <SelectTrigger className="h-12 w-full"><SelectValue /></SelectTrigger>
                  <SelectContent dir="rtl">{STAGES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel>منبع</FieldLabel>
                <Select value={source} onValueChange={setSource} dir="rtl">
                  <SelectTrigger className="h-12 w-full"><SelectValue /></SelectTrigger>
                  <SelectContent dir="rtl">{SOURCES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            </div>
          </FieldGroup>
          <DialogFooter className="gap-3 sm:justify-start">
            <Button type="submit" size="lg" disabled={pending}>{pending && <Spinner data-icon="inline-start" />} افزودن مشتری</Button>
            <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)}>انصراف</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
