import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ImagePlus, Search, UserRound, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { crmService } from '@/services/crm.service'
import { studioService } from '@/services/studio.service'
import type { StageTone, StudioUpload } from '@/services/studio.service'
import type { CrmCustomer } from '@/types/admin'
import { cn } from '@/lib/utils'

type Source = 'upload' | 'customer' | 'stage'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Starts with this customer chosen (opened from their file in the CRM). */
  customer?: { id: string; name: string }
}

const SOURCES: { value: Source; label: string; hint: string }[] = [
  { value: 'upload', label: 'عکس اتاق', hint: 'یک عکس تازه بارگذاری کنید' },
  { value: 'customer', label: 'اتاق مشتری', hint: 'از عکس‌هایی که مشتری فرستاده' },
  { value: 'stage', label: 'استودیوی خالی', hint: 'برای عکس تبلیغاتی و گالری' },
]

/** A new scene: a name, an optional customer, and what the pieces stand on. */
export function NewSceneDialog({ open, onOpenChange, customer: initial }: Props) {
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [source, setSource] = useState<Source>('upload')
  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<CrmCustomer[]>([])
  const [rooms, setRooms] = useState<StudioUpload[]>([])
  const [room, setRoom] = useState<StudioUpload | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setTitle(''); setSource(initial ? 'customer' : 'upload'); setCustomer(initial ?? null); setQuery(''); setRoom(null); setFile(null); setPreview(null)
  }, [open, initial])

  useEffect(() => {
    const q = query.trim()
    if (!q) { setMatches([]); return }
    const t = setTimeout(() => crmService.list({ query: q }).then((r) => setMatches(r.slice(0, 6))).catch(() => undefined), 250)
    return () => clearTimeout(t)
  }, [query])

  useEffect(() => {
    setRooms([]); setRoom(null)
    if (customer) studioService.customerRooms(customer.id).then(setRooms).catch(() => undefined)
  }, [customer])

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const ready = title.trim().length > 0 && (source === 'stage' || (source === 'upload' ? Boolean(file) : Boolean(room)))

  const create = async () => {
    if (!ready) return
    setPending(true)
    try {
      let background
      if (source === 'stage') background = { kind: 'stage' as const, tone: 'light' as StageTone }
      else {
        const up = source === 'upload' ? await studioService.upload(file!, file!.name) : room!
        background = { kind: 'room' as const, uploadId: up.id, url: up.url, width: up.width, height: up.height }
      }
      const scene = await studioService.createScene({ title: title.trim(), background, customerId: customer?.id ?? null })
      onOpenChange(false)
      navigate(`/admin/studio/${scene.id}`)
    } catch (e) {
      toast.error('صحنه ساخته نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" lang="fa" className="flex max-h-[92dvh] flex-col gap-5 overflow-y-auto sm:max-w-xl">
        <DialogHeader className="text-start">
          <DialogTitle>صحنهٔ تازه</DialogTitle>
          <DialogDescription>قطعه‌ها را روی عکس اتاق یا یک استودیوی خالی می‌چینید و بعد با هوش مصنوعی رندر می‌گیرید.</DialogDescription>
        </DialogHeader>

        <Field>
          <FieldLabel htmlFor="scene-title">نام صحنه</FieldLabel>
          <Input id="scene-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً نشیمن خانم احمدی" autoFocus />
        </Field>

        <Field>
          <FieldLabel>مشتری (اختیاری)</FieldLabel>
          {customer ? (
            <div className="flex h-11 items-center gap-2 rounded-lg border border-border-soft bg-surface-soft px-3 text-label">
              <UserRound className="size-4 text-brand-green" aria-hidden /> <span className="flex-1 font-semibold">{customer.name}</span>
              <button type="button" onClick={() => { setCustomer(null); if (source === 'customer') setSource('upload') }} aria-label="برداشتن مشتری" className="rounded p-1 hover:bg-accent"><X className="size-4" aria-hidden /></button>
            </div>
          ) : (
            <div className="relative">
              <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-text-muted" aria-hidden />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="نام یا شمارهٔ مشتری…" className="ps-9" aria-label="جستجوی مشتری" />
              {matches.length > 0 && (
                <ul className="absolute inset-x-0 top-full z-10 mt-1 flex flex-col overflow-hidden rounded-lg border border-border-soft bg-popover shadow-lg">
                  {matches.map((c) => (
                    <li key={c.id}><button type="button" onClick={() => { setCustomer({ id: c.id, name: c.name }); setQuery(''); setMatches([]) }} className="flex w-full items-center justify-between px-3 py-2 text-start text-label hover:bg-accent"><span className="font-semibold">{c.name}</span><bdi dir="ltr" className="text-caption text-text-muted">{c.phone}</bdi></button></li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Field>

        <div className="flex flex-col gap-2">
          <span className="text-label font-semibold">زمینه</span>
          <div className="grid grid-cols-3 gap-2">
            {SOURCES.map((s) => {
              const disabled = s.value === 'customer' && !customer
              return (
                <button key={s.value} type="button" disabled={disabled} onClick={() => setSource(s.value)} aria-pressed={source === s.value} className={cn('flex flex-col gap-1 rounded-xl border p-3 text-start transition-colors disabled:opacity-40', source === s.value ? 'border-brand-green bg-leaf-soft' : 'border-border-soft hover:bg-accent')}>
                  <span className="text-label font-bold">{s.label}</span>
                  <span className="text-caption text-text-secondary">{s.hint}</span>
                </button>
              )
            })}
          </div>
        </div>

        {source === 'upload' && (
          <>
            <input ref={input} type="file" accept="image/*" className="sr-only" aria-label="عکس اتاق" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); setPreview(URL.createObjectURL(f)) } }} />
            <button type="button" onClick={() => input.current?.click()} className="flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-border-default bg-surface-soft text-text-secondary transition-colors hover:bg-accent">
              {preview ? <img src={preview} alt="عکس اتاق" className="size-full object-cover" /> : <span className="flex flex-col items-center gap-2 text-label"><ImagePlus className="size-7" aria-hidden /> انتخاب عکس اتاق</span>}
            </button>
          </>
        )}
        {source === 'customer' && (
          rooms.length ? (
            <div className="grid grid-cols-3 gap-2">
              {rooms.map((r) => (
                <button key={r.id} type="button" onClick={() => setRoom(r)} aria-pressed={room?.id === r.id} className={cn('aspect-[4/3] overflow-hidden rounded-lg border-2 transition-colors', room?.id === r.id ? 'border-brand-green' : 'border-transparent')}>
                  <img src={r.url} alt="عکس اتاق مشتری" className="size-full object-cover" />
                </button>
              ))}
            </div>
          ) : <p className="rounded-xl border border-dashed border-border-default p-4 text-center text-label text-text-secondary">این مشتری هنوز عکسی از اتاقش نفرستاده است.</p>
        )}

        <Button size="lg" onClick={() => void create()} disabled={!ready || pending}>
          {pending && <Spinner data-icon="inline-start" />} ساختن صحنه
        </Button>
      </DialogContent>
    </Dialog>
  )
}
