import { useCallback, useEffect, useState } from 'react'
import { Archive, ArchiveRestore, BadgeCheck, ChevronDown, Copy, FilePenLine, FileText, Link2, MessageCircle, MessageSquareText, Printer, ReceiptText, RotateCcw, Send, Share2, Trash2, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { ToneBadge } from '@/components/Admin/ToneBadge'
import { FitSheet } from '@/components/Quotes/FitSheet'
import { QuoteEditor } from '@/components/Quotes/QuoteEditor'
import { useWhatsAppEnabled } from '@/services/whatsapp.service'
import { QuoteSchedule } from '@/components/Quotes/QuoteSchedule'
import { QuotePayments } from '@/components/Quotes/QuotePayments'
import { QuotePrintCopy, QuoteSheet, printQuote } from '@/components/Quotes/QuoteSheet'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { STATUS_LABEL, STATUS_TONE, docTitle } from '@/lib/quote'
import { quotesService } from '@/services/quotes.service'
import type { ShareChannel } from '@/services/quotes.service'
import type { Quote, QuoteSettings, QuoteStatus } from '@/types/quotes'
import { toFa } from '@/utils/format'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

interface Props {
  quoteId: string | null
  onClose: () => void
  /** Called after anything changed (status, copy, delete) so lists can reload. */
  onChanged: () => void
  /** Opens another quote (after "copy"). */
  onOpen: (id: string) => void
}

/** One quote: the A5 sheet and what can be done with it in its current state. */
export function QuoteViewer({ quoteId, onClose, onChanged, onOpen }: Props) {
  const [quote, setQuote] = useState<Quote | null>(null)
  const [settings, setSettings] = useState<QuoteSettings | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmInvoice, setConfirmInvoice] = useState(false)
  const waOn = useWhatsAppEnabled()

  const load = useCallback(async (id: string) => {
    try {
      const [q, s] = await Promise.all([quotesService.get(id), quotesService.settings()])
      setQuote(q)
      setSettings(s)
      setFailed(null)
    } catch (e) {
      setFailed(errorText(e))
    }
  }, [])

  useEffect(() => {
    setQuote(null)
    setFailed(null)
    if (quoteId) void load(quoteId)
  }, [quoteId, load])

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key)
    try {
      await fn()
    } catch (e) {
      toast.error('انجام نشد', { description: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  const setStatus = (status: Exclude<QuoteStatus, 'viewed' | 'expired'>, done: string) =>
    run(status, async () => {
      if (!quote) return
      setQuote(await quotesService.setStatus(quote.id, status))
      onChanged()
      toast.success(done)
    })

  const share = (channel: ShareChannel) =>
    run('share', async () => {
      if (!quote) return
      const r = await quotesService.share(quote.id, channel)
      setQuote(r.quote)
      onChanged()
      if (channel === 'whatsapp') {
        const intl = quote.customer.phone.replace(/\D/g, '').replace(/^0/, '98')
        window.open(`https://wa.me/${intl}?text=${encodeURIComponent(r.text)}`, '_blank', 'noopener')
        toast.success('واتس‌اپ باز شد؛ پیام را بفرستید')
      } else if (channel === 'rubika' || channel === 'link') {
        try {
          await navigator.clipboard.writeText(channel === 'link' ? r.url : r.text)
          toast.success(channel === 'link' ? 'لینک کپی شد' : 'متن پیام کپی شد؛ در روبیکا بچسبانید')
        } catch {
          toast.message('کپی خودکار نشد', { description: r.url })
        }
      } else if (channel === 'wa') {
        toast.success('در صف واتس‌اپ قرار گرفت', { description: 'چند ثانیه بعد برای مشتری می‌رود.' })
      } else {
        toast.success(channel === 'sms' ? 'پیامک ارسال شد' : 'با بله ارسال شد')
      }
    })

  const open = Boolean(quoteId)
  const status = quote?.status
  const invoice = quote?.invoice
  const canEdit = status === 'draft' && !invoice
  // an invoice is final; money received keeps a quote from being deleted (it can be archived instead)
  const canDelete = !invoice && (quote?.payment?.paid ?? 0) === 0
  const canInvoice = !invoice && (status === 'sent' || status === 'viewed' || status === 'accepted')

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
        <DialogContent dir="rtl" lang="fa" className="flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-3xl">
          <DialogHeader className="gap-1 border-b border-border-soft px-6 py-4 text-start">
            <DialogTitle className="flex flex-wrap items-center gap-3">
              {quote ? <bdi dir="ltr">{toFa(invoice?.number ?? quote.number)}</bdi> : 'پیش‌فاکتور'}
              {invoice ? <ToneBadge tone="green">فاکتور فروش</ToneBadge> : status && <ToneBadge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</ToneBadge>}
              {quote?.archived && <ToneBadge tone="gray">بایگانی</ToneBadge>}
            </DialogTitle>
            <DialogDescription>{quote ? `${docTitle(quote)} · ${quote.customer.name} · نوشته‌ی ${quote.createdBy.name}${invoice ? ` · از پیش‌فاکتور ${toFa(quote.number)}` : ''}` : 'در حال بارگذاری…'}</DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-auto bg-surface-soft p-4 sm:p-6">
            {failed && <p role="alert" className="rounded-lg bg-error/10 p-4 text-label text-error">{failed}</p>}
            {!quote && !failed && <Skeleton className="mx-auto h-[420px] w-full max-w-[148mm] rounded-lg" />}
            {quote && settings && <FitSheet><QuoteSheet quote={quote} template={settings.template} className="max-w-none" /></FitSheet>}
            {quote && <QuotePayments quote={quote} onChange={(q) => { setQuote(q); onChanged() }} />}
            {quote && <QuoteSchedule quote={quote} onChange={(q) => { setQuote(q); onChanged() }} />}
          </div>

          {quote && settings && (
            <div className="grid grid-cols-2 gap-2 border-t border-border-soft bg-surface px-4 py-4 sm:flex sm:flex-wrap sm:px-6 [&>*]:min-w-0 max-sm:[&>*]:w-full">
              {canInvoice && <Button disabled={busy !== null} onClick={() => setConfirmInvoice(true)}>{busy === 'invoice' ? <Spinner data-icon="inline-start" /> : <ReceiptText data-icon="inline-start" aria-hidden />} تبدیل به فاکتور</Button>}
              {canEdit && <Button onClick={() => setEditing(true)}><FilePenLine data-icon="inline-start" aria-hidden /> ویرایش</Button>}
              {canEdit && <Button variant="outline" disabled={busy !== null} onClick={() => void setStatus('sent', 'به‌عنوان ارسال‌شده ثبت شد')}>{busy === 'sent' ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" aria-hidden />} ثبت به‌عنوان ارسال‌شده</Button>}
              {!invoice && (status === 'sent' || status === 'viewed') && (
                <>
                  <Button variant="outline" disabled={busy !== null} onClick={() => void setStatus('accepted', 'پیش‌فاکتور پذیرفته شد')}>{busy === 'accepted' ? <Spinner data-icon="inline-start" /> : <BadgeCheck data-icon="inline-start" aria-hidden />} مشتری پذیرفت</Button>
                  <Button variant="outline" disabled={busy !== null} onClick={() => void setStatus('rejected', 'رد شد')}><XCircle data-icon="inline-start" aria-hidden /> مشتری رد کرد</Button>
                </>
              )}
              {!invoice && (status === 'sent' || status === 'viewed' || status === 'expired' || status === 'rejected') && (
                <Button variant="outline" disabled={busy !== null} onClick={() => void setStatus('draft', 'به پیش‌نویس برگشت')}><RotateCcw data-icon="inline-start" aria-hidden /> برگشت به پیش‌نویس{status === 'expired' ? ' و تمدید' : ''}</Button>
              )}
              {(status === 'draft' || status === 'sent' || status === 'viewed' || status === 'accepted') && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant={status === 'draft' ? 'default' : 'outline'} disabled={busy !== null}>{busy === 'share' ? <Spinner data-icon="inline-start" /> : <Share2 data-icon="inline-start" aria-hidden />} ارسال برای مشتری <ChevronDown data-icon="inline-end" aria-hidden /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-60">
                    <DropdownMenuItem onSelect={() => void share('sms')}><MessageSquareText aria-hidden /> پیامک به {toFa(quote.customer.phone)}</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void share('bale')}><MessageCircle aria-hidden /> بله (اگر ربات را وصل کرده)</DropdownMenuItem>
                    {waOn && <DropdownMenuItem onSelect={() => void share('wa')}><MessageCircle aria-hidden /> واتس‌اپ (ارسال خودکار)</DropdownMenuItem>}
                    <DropdownMenuItem onSelect={() => void share('whatsapp')}><MessageCircle aria-hidden /> واتس‌اپ</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void share('rubika')}><Send aria-hidden /> روبیکا (کپی متن)</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => void share('link')}><Link2 aria-hidden /> کپی لینک</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <Button variant="outline" onClick={() => printQuote(settings.template.orientation)}><Printer data-icon="inline-start" aria-hidden /> چاپ</Button>
              <Button variant="outline" disabled={busy !== null} onClick={() => void run('copy', async () => { const c = await quotesService.duplicate(quote.id); onChanged(); toast.success(`کپی ساخته شد: ${toFa(c.number)}`); onOpen(c.id) })}>
                {busy === 'copy' ? <Spinner data-icon="inline-start" /> : <Copy data-icon="inline-start" aria-hidden />} کپی
              </Button>
              <Button variant="ghost" className="sm:ms-auto" disabled={busy !== null} onClick={() => void run('archive', async () => { const q = await quotesService.archive(quote.id, !quote.archived); setQuote(q); onChanged(); toast.success(q.archived ? 'بایگانی شد' : 'از بایگانی درآمد') })}>
                {quote.archived ? <ArchiveRestore data-icon="inline-start" aria-hidden /> : <Archive data-icon="inline-start" aria-hidden />} {quote.archived ? 'خروج از بایگانی' : 'بایگانی'}
              </Button>
              {canDelete && <Button variant="ghost" className="text-error hover:text-error" onClick={() => setConfirmDelete(true)}><Trash2 data-icon="inline-start" aria-hidden /> حذف</Button>}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {quote && settings && open && <QuotePrintCopy quote={quote} template={settings.template} />}

      {quote && (
        <QuoteEditor
          open={editing}
          onOpenChange={setEditing}
          customer={{ id: quote.customerId, name: quote.customer.name, phone: quote.customer.phone }}
          quote={quote}
          onSaved={(q) => { setQuote(q); onChanged() }}
        />
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader className="text-start">
            <AlertDialogTitle>این پیش‌فاکتور حذف شود؟</AlertDialogTitle>
            <AlertDialogDescription>شماره‌ی پیش‌فاکتور دوباره استفاده نمی‌شود و حذف قابل بازگشت نیست. اگر فقط نمی‌خواهید در فهرست دیده شود، «بایگانی» بهتر است.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:justify-start">
            <AlertDialogAction onClick={() => void run('delete', async () => { if (!quote) return; await quotesService.remove(quote.id); setConfirmDelete(false); onChanged(); onClose(); toast.success('حذف شد') })}>حذف</AlertDialogAction>
            <AlertDialogCancel>انصراف</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmInvoice} onOpenChange={setConfirmInvoice}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader className="text-start">
            <AlertDialogTitle>این پیش‌فاکتور به فاکتور فروش تبدیل شود؟</AlertDialogTitle>
            <AlertDialogDescription>یک شمارهٔ فاکتور تازه می‌گیرد و پذیرفته‌شده حساب می‌شود. بعد از تبدیل، فاکتور قفل است: ویرایش، حذف و برگشت به پیش‌نویس ندارد (برای تغییر، از آن کپی بگیرید). پرداخت‌ها همچنان روی آن ثبت می‌شوند.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:justify-start">
            <AlertDialogAction onClick={() => void run('invoice', async () => { if (!quote) return; const q = await quotesService.toInvoice(quote.id); setQuote(q); setConfirmInvoice(false); onChanged(); toast.success(`فاکتور ${toFa(q.invoice?.number ?? '')} صادر شد`) })}><FileText data-icon="inline-start" aria-hidden /> تبدیل کن</AlertDialogAction>
            <AlertDialogCancel>انصراف</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
