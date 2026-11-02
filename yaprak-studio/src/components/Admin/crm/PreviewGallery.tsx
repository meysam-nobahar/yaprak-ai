import { useState } from 'react'
import { ImageOff, Loader2, MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useWhatsAppEnabled, whatsappService } from '@/services/whatsapp.service'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { dateTimeFa } from '@/components/Admin/crm/crm-utils'
import type { PreviewItem } from '@/types/admin'
import { timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

const STATUS: Record<PreviewItem['status'], { label: string; tone: string }> = {
  succeeded: { label: 'ساخته شد', tone: 'bg-success/10 text-success' },
  failed: { label: 'ناموفق', tone: 'bg-error/10 text-error' },
  running: { label: 'در حال ساخت', tone: 'bg-info/10 text-info' },
  queued: { label: 'در صف', tone: 'bg-info/10 text-info' },
}

function Frame({ src, label, className }: { src: string | null; label: string; className?: string }) {
  return (
    <span className={cn('relative block aspect-[4/3] overflow-hidden bg-surface-soft', className)}>
      {src ? <img src={src} alt={label} loading="lazy" className="size-full object-cover" /> : <span className="flex size-full items-center justify-center text-text-muted"><ImageOff className="size-5" aria-hidden /></span>}
      <span className="absolute start-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-caption font-semibold text-white backdrop-blur-sm">{label}</span>
    </span>
  )
}

/** The room photo next to what the customer got, one pair per preview. */
export function PreviewGallery({ items, customerId }: { items: PreviewItem[]; customerId?: string }) {
  const [open, setOpen] = useState<PreviewItem | null>(null)
  const waOn = useWhatsAppEnabled()
  const [sending, setSending] = useState(false)
  const sendWa = async (p: PreviewItem) => {
    if (!customerId) return
    setSending(true)
    try {
      await whatsappService.sendPreview(p.id, customerId)
      toast.success('تصویر در صف واتس‌اپ قرار گرفت')
      setOpen(null)
    } catch (e) {
      toast.error('ارسال نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setSending(false)
    }
  }
  if (items.length === 0) return <p className="rounded-lg bg-surface-soft p-4 text-label text-text-secondary">این مشتری هنوز پیش‌نمایشی نساخته است.</p>
  return (
    <>
      <ul className="grid gap-3">
        {items.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => setOpen(p)}
              className="group flex w-full cursor-pointer flex-col overflow-hidden rounded-xl border border-border-soft bg-card text-start transition-[border-color,box-shadow] duration-200 hover:border-brand-sage hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green motion-reduce:transition-none"
            >
              <span className="grid grid-cols-2 gap-px bg-border-soft">
                <Frame src={p.before} label="قبل" />
                <Frame src={p.after} label="بعد" />
              </span>
              <span className="flex items-center justify-between gap-3 p-3">
                <span className="flex min-w-0 items-center gap-2 text-label">
                  <span className="size-3.5 shrink-0 rounded-full border border-border" style={{ backgroundColor: p.hex }} aria-hidden />
                  <span className="truncate font-semibold">{p.product} · {p.fabric}</span>
                </span>
                <span className={cn('flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-caption font-semibold', STATUS[p.status].tone)}>
                  {(p.status === 'running' || p.status === 'queued') && <Loader2 className="size-3 animate-spin motion-reduce:animate-none" aria-hidden />}
                  {STATUS[p.status].label}
                </span>
              </span>
              <span className="px-3 pb-3 text-caption text-text-muted" title={dateTimeFa(p.at)}>{p.room} · {timeAgoFa(p.at)}</span>
            </button>
          </li>
        ))}
      </ul>

      <Dialog open={Boolean(open)} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent dir="rtl" className="max-w-[min(96vw,1000px)] gap-3 sm:max-w-[min(96vw,1000px)]">
          <DialogTitle className="text-body-lg font-bold">{open?.product} · {open?.fabric}</DialogTitle>
          <DialogDescription className="sr-only">مقایسهٔ عکس اتاق و پیش‌نمایش ساخته‌شده</DialogDescription>
          {open && (
            <div className="grid gap-2 sm:grid-cols-2">
              <Frame src={open.before} label="قبل" className="rounded-lg" />
              <Frame src={open.after} label="بعد" className="rounded-lg" />
            </div>
          )}
          {open && waOn && customerId && open.status === 'succeeded' && open.after && (
            <div className="flex justify-end">
              <Button disabled={sending} onClick={() => void sendWa(open)}>{sending ? <Spinner data-icon="inline-start" /> : <MessageCircle data-icon="inline-start" aria-hidden />} ارسال این تصویر با واتس‌اپ</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
