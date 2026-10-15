import { useEffect, useState } from 'react'
import { MessageCircle, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { WA_STATUS_LABEL, useWhatsAppEnabled, whatsappService } from '@/services/whatsapp.service'
import type { WaOutboxRow } from '@/services/whatsapp.service'
import type { CrmCustomer } from '@/types/admin'
import { formatPhoneFa, toFa } from '@/utils/format'
import { timeAgoFa } from '@/utils/time'

const TEMPLATES = [
  'سلام، پیش‌نمایش مبل شما آماده است. اگر نظری دارید همین‌جا بفرمایید.',
  'سلام، مبل مورد نظر شما در شعبه آماده بازدید است. هر زمان مناسب است تشریف بیاورید.',
  'سلام، برای نهایی‌کردن انتخاب پارچه و ابعاد، یک مشاوره کوتاه هماهنگ کنیم؟',
]

/** Sends one WhatsApp message to this customer (through the outbox). Shows nothing unless sending is switched on. */
export function SendWhatsAppDialog({ customer, onSent }: { customer: CrmCustomer; onSent: () => void }) {
  const enabled = useWhatsAppEnabled()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [pending, setPending] = useState(false)
  const [recent, setRecent] = useState<WaOutboxRow[]>([])

  useEffect(() => {
    if (open) void whatsappService.outbox({ customerId: customer.id, limit: 5 }).then(setRecent).catch(() => undefined)
  }, [open, customer.id])

  if (!enabled) return null

  const send = async () => {
    setPending(true)
    try {
      await whatsappService.send(customer.id, text.trim())
      toast.success('پیام در صف واتس‌اپ قرار گرفت', { description: customer.name })
      setText('')
      setOpen(false)
      onSent()
    } catch (e) {
      toast.error('ارسال نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="flex-1"><MessageCircle data-icon="inline-start" aria-hidden /> واتس‌اپ</Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="max-w-md gap-5">
        <DialogHeader className="text-start">
          <DialogTitle className="text-h3 font-bold">واتس‌اپ به {customer.name}</DialogTitle>
          <DialogDescription>به شمارهٔ <bdi dir="ltr">{formatPhoneFa(customer.phone)}</bdi> فرستاده می‌شود؛ چند ثانیه بعد از صف می‌رود.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {TEMPLATES.map((t, i) => (
            <button key={i} type="button" onClick={() => setText(t)} className="cursor-pointer rounded-full border border-border-soft bg-surface-soft px-3 py-1.5 text-caption text-text-secondary transition-colors hover:border-brand-sage hover:text-text-primary">پیام آماده {toFa(i + 1)}</button>
          ))}
        </div>
        <Field>
          <FieldLabel htmlFor="wa-text">متن پیام</FieldLabel>
          <Textarea id="wa-text" value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={1000} autoFocus />
          <FieldDescription>{toFa(text.length)} از {toFa(1000)} نویسه</FieldDescription>
        </Field>
        {recent.length > 0 && (
          <ul className="flex flex-col gap-1.5 text-caption text-text-secondary" aria-label="آخرین پیام‌ها">
            {recent.map((m) => <li key={m.id} className="flex items-center justify-between gap-2"><span className="truncate">{m.kind === 'image' ? '🖼 ' : ''}{m.text || '(تصویر)'}</span><span className="flex shrink-0 items-center gap-1.5"><Badge variant="secondary">{WA_STATUS_LABEL[m.status]}</Badge>{timeAgoFa(m.createdAt)}</span></li>)}
          </ul>
        )}
        <Button onClick={() => void send()} disabled={text.trim().length < 2 || pending}>{pending ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" aria-hidden />} ارسال</Button>
      </DialogContent>
    </Dialog>
  )
}
