import { useEffect, useState } from 'react'
import { MessageSquarePlus, Search, UserRound, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { conversationService } from '@/services/conversation.service'
import { crmService } from '@/services/crm.service'
import type { CrmCustomer } from '@/types/admin'
import { formatPhoneFa } from '@/utils/format'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Starts with this customer chosen (opened from their file). */
  customer?: { id: string; name: string; registered?: boolean }
  canned?: string[]
  /** Called with the conversation's id once it exists. */
  onStarted: (conversationId: string) => void
}

/** The team writes first: pick any customer, optionally type the first message, and the conversation opens. */
export function NewChatDialog({ open, onOpenChange, customer: initial, canned = [], onStarted }: Props) {
  const [customer, setCustomer] = useState<{ id: string; name: string; registered?: boolean } | null>(null)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<CrmCustomer[] | null>(null)
  const [text, setText] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (!open) return
    setCustomer(initial ?? null); setQuery(''); setMatches(null); setText('')
  }, [open, initial])

  // the list of people: recent first when the box is empty, then narrowed as the team types
  useEffect(() => {
    if (!open || customer) return
    const t = setTimeout(() => crmService.list({ query: query.trim() || undefined }).then((r) => setMatches(r.slice(0, 8))).catch(() => setMatches([])), query ? 250 : 0)
    return () => clearTimeout(t)
  }, [open, customer, query])

  const start = async () => {
    if (!customer) return
    setPending(true)
    try {
      const r = await conversationService.start(customer.id, text.trim() || undefined)
      onOpenChange(false)
      onStarted(r.conversation.id)
      toast.success(r.created ? 'گفتگو شروع شد' : 'گفتگوی قبلی این مشتری باز شد')
    } catch (e) {
      toast.error('گفتگو شروع نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" lang="fa" className="flex max-h-[92dvh] flex-col gap-5 overflow-y-auto sm:max-w-lg">
        <DialogHeader className="text-start">
          <DialogTitle>گفتگوی تازه با مشتری</DialogTitle>
          <DialogDescription>هر مشتری را که بخواهید انتخاب کنید، حتی اگر هنوز پیامی نفرستاده باشد.</DialogDescription>
        </DialogHeader>

        <Field>
          <FieldLabel>مشتری</FieldLabel>
          {customer ? (
            <div className="flex h-12 items-center gap-2 rounded-lg border border-border-soft bg-surface-soft px-3 text-label">
              <UserRound className="size-4 text-brand-green" aria-hidden />
              <span className="flex-1 font-semibold">{customer.name}</span>
              <button type="button" onClick={() => setCustomer(null)} aria-label="انتخاب مشتری دیگر" className="flex size-8 items-center justify-center rounded-md hover:bg-accent"><X className="size-4" aria-hidden /></button>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-text-muted" aria-hidden />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="نام یا شمارهٔ مشتری…" className="h-12 ps-9" aria-label="جستجوی مشتری" autoFocus />
              </div>
              <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto" aria-label="مشتریان">
                {matches === null && <li className="p-3 text-center text-caption text-text-muted">در حال جستجو…</li>}
                {matches?.length === 0 && <li className="p-3 text-center text-caption text-text-muted">مشتری‌ای پیدا نشد. اول او را در بخش مشتریان اضافه کنید.</li>}
                {matches?.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => setCustomer({ id: c.id, name: c.name, registered: c.registered })} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-3 text-start transition-colors hover:bg-accent">
                      <span className="flex flex-col"><span className="text-label font-semibold">{c.name}</span>{!c.registered && <span className="text-caption text-text-muted">ثبت‌شده توسط تیم</span>}</span>
                      <bdi dir="ltr" className="text-caption text-text-muted">{formatPhoneFa(c.phone)}</bdi>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Field>

        {customer?.registered === false && (
          <p className="rounded-lg bg-leaf-soft p-3 text-caption leading-relaxed text-text-secondary">این مشتری هنوز در سایت ثبت‌نام نکرده است. پیام شما ذخیره می‌شود و بعد از ورود او دیده می‌شود. برای رسیدن فوری، از پروندهٔ او با واتس‌اپ یا پیامک هم بفرستید.</p>
        )}

        <Field>
          <FieldLabel htmlFor="nc-text">پیام اول (اختیاری)</FieldLabel>
          <Textarea id="nc-text" value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={1000} placeholder="مثلاً: سلام، از یاپراک تماس می‌گیرم دربارهٔ مبلی که دیده بودید…" className="resize-none" />
          {canned.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {canned.slice(0, 4).map((c) => <button key={c} type="button" onClick={() => setText(c)} className="inline-flex min-h-9 max-w-full items-center truncate rounded-full border border-border-soft bg-surface px-3 text-caption font-semibold text-text-secondary transition-colors hover:border-brand-green/40 hover:text-text-primary">{c}</button>)}
            </div>
          )}
        </Field>

        <Button size="lg" onClick={() => void start()} disabled={!customer || pending}>
          {pending ? <Spinner data-icon="inline-start" /> : <MessageSquarePlus data-icon="inline-start" aria-hidden />} {text.trim() ? 'شروع و فرستادن پیام' : 'شروع گفتگو'}
        </Button>
      </DialogContent>
    </Dialog>
  )
}
