import { useState } from 'react'
import { MessageSquareText, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { adminSettingsService } from '@/services/adminSettings.service'
import type { CrmCustomer } from '@/types/admin'
import { formatPhoneFa, toFa } from '@/utils/format'

const TEMPLATES = [
  'سلام، پیش‌نمایش مبل شما آماده است. برای مشاوره رایگان با ما تماس بگیرید.',
  'سلام، مبل مورد نظر شما در شعبه آماده بازدید است. هر زمان مناسب است تشریف بیاورید.',
  'سلام، برای نهایی‌کردن انتخاب پارچه و ابعاد، یک مشاوره کوتاه هماهنگ کنیم؟',
]

interface Props {
  customer: CrmCustomer
  onSent: () => void
}

/** Sends one message to this customer; it is also written to their history. */
export function SendSmsDialog({ customer, onSent }: Props) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [pending, setPending] = useState(false)

  const send = async () => {
    setPending(true)
    try {
      await adminSettingsService.sendSms({ audience: 'numbers', mobiles: [customer.phone], text: text.trim(), customerId: customer.id })
      toast.success('پیامک ارسال شد', { description: customer.name })
      setOpen(false)
      setText('')
      onSent()
    } catch (e) {
      toast.error('ارسال نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setText('') }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="flex-1"><MessageSquareText data-icon="inline-start" aria-hidden /> پیامک</Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="max-w-md gap-5">
        <DialogHeader className="text-start">
          <DialogTitle className="text-h3 font-bold">پیامک به {customer.name}</DialogTitle>
          <DialogDescription>به شمارهٔ <bdi dir="ltr">{formatPhoneFa(customer.phone)}</bdi> ارسال می‌شود.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {TEMPLATES.map((t, i) => (
            <button key={i} type="button" onClick={() => setText(t)} className="cursor-pointer rounded-full border border-border-soft bg-surface-soft px-3 py-1.5 text-caption text-text-secondary transition-colors duration-150 hover:border-brand-sage hover:text-text-primary">
              پیام آماده {toFa(i + 1)}
            </button>
          ))}
        </div>
        <Field>
          <FieldLabel htmlFor="crm-sms">متن پیام</FieldLabel>
          <Textarea id="crm-sms" value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={600} autoFocus />
          <FieldDescription>{toFa(text.length)} از {toFa(600)} نویسه</FieldDescription>
        </Field>
        <DialogFooter className="gap-2 sm:justify-start">
          <Button onClick={send} disabled={text.trim().length < 2 || pending}>
            {pending ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" aria-hidden />} ارسال
          </Button>
          <Button variant="outline" onClick={() => setOpen(false)}>انصراف</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
