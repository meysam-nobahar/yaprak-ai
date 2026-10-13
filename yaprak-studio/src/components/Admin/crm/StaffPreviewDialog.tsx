import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { adminCatalogService } from '@/services/adminCatalog.service'
import { staffPreviewService } from '@/services/staffPreview.service'
import type { StaffPreviewJob } from '@/services/staffPreview.service'
import type { Fabric, Product } from '@/types/models'
import { toFa } from '@/utils/format'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  customer: { id: string; name: string }
  /** Called when a preview finished, so the customer's file reloads. */
  onDone: () => void
}

/** A team member builds the "sofa in your room" preview for a customer who is in the shop: photo, sofa, fabric, go. */
export function StaffPreviewDialog({ open, onOpenChange, customer, onDone }: Props) {
  const [products, setProducts] = useState<Product[]>([])
  const [fabrics, setFabrics] = useState<Fabric[]>([])
  const [file, setFile] = useState<File | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [productId, setProductId] = useState('')
  const [fabricId, setFabricId] = useState('')
  const [notes, setNotes] = useState('')
  const [job, setJob] = useState<StaffPreviewJob | null>(null)
  const [starting, setStarting] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setFile(null); setPhotoUrl(null); setJob(null); setNotes('')
    void Promise.all([adminCatalogService.listProducts(), adminCatalogService.listFabrics()]).then(([p, f]) => {
      setProducts(p.filter((x) => x.status === 'active'))
      setFabrics(f)
    }).catch(() => undefined)
  }, [open])

  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl) }, [photoUrl])

  const product = products.find((p) => p.id === productId)
  const fabricChoices = product && product.compatibleFabrics.length > 0 ? fabrics.filter((f) => product.compatibleFabrics.includes(f.id)) : fabrics

  // follow the job until it ends
  useEffect(() => {
    if (!job || job.status === 'succeeded' || job.status === 'failed') return
    const t = setInterval(() => {
      staffPreviewService.status(job.id).then((j) => {
        setJob(j)
        if (j.status === 'succeeded') { onDone(); toast.success('پیش‌نمایش آماده شد') }
        if (j.status === 'failed') toast.error('ساخت پیش‌نمایش ناموفق بود', { description: j.error?.message })
      }).catch(() => undefined)
    }, 2000)
    return () => clearInterval(t)
  }, [job, onDone])

  const pick = (f: File | undefined) => {
    if (!f) return
    setFile(f)
    setPhotoUrl(URL.createObjectURL(f))
  }

  const start = async () => {
    if (!file || !productId || !fabricId) return
    setStarting(true)
    try {
      const up = await staffPreviewService.uploadRoomPhoto(customer.id, file)
      setJob(await staffPreviewService.create(customer.id, { roomPhotoId: up.id, productId, fabricId, notes: notes.trim() || undefined }))
    } catch (e) {
      toast.error('شروع نشد', { description: errorText(e) })
    } finally {
      setStarting(false)
    }
  }

  const running = job && (job.status === 'queued' || job.status === 'running')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" lang="fa" className="flex max-h-[92dvh] flex-col gap-0 overflow-y-auto sm:max-w-xl">
        <DialogHeader className="text-start">
          <DialogTitle>پیش‌نمایش برای {customer.name}</DialogTitle>
          <DialogDescription>عکس اتاق مشتری را بگیرید یا انتخاب کنید، مبل و پارچه را بزنید؛ نتیجه در پرونده‌ی همین مشتری می‌ماند.</DialogDescription>
        </DialogHeader>

        {job?.status === 'succeeded' && job.result ? (
          <div className="flex flex-col gap-3 pt-4">
            <img src={job.result.imageUrl} alt="نتیجه‌ی پیش‌نمایش" className="w-full rounded-lg" />
            <div className="flex gap-2">
              <Button asChild className="flex-1"><a href={job.result.imageUrl} target="_blank" rel="noreferrer">باز کردن تصویر کامل</a></Button>
              <Button variant="outline" onClick={() => { setJob(null); setFile(null); setPhotoUrl(null) }}>پیش‌نمایش دیگر</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4 pt-4">
            <input ref={input} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} aria-label="عکس اتاق" />
            <button type="button" onClick={() => input.current?.click()} disabled={Boolean(running)} className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-surface-soft text-text-secondary transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-brand-green">
              {photoUrl ? <img src={photoUrl} alt="عکس اتاق" className="size-full object-cover" /> : <span className="flex flex-col items-center gap-2"><ImagePlus className="size-8" aria-hidden /> عکس اتاق (دوربین یا گالری)</span>}
            </button>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel>مبل</FieldLabel>
                <Select value={productId} onValueChange={(v) => { setProductId(v); setFabricId('') }} dir="rtl">
                  <SelectTrigger className="h-12 w-full"><SelectValue placeholder="انتخاب مبل…" /></SelectTrigger>
                  <SelectContent dir="rtl">{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel>پارچه</FieldLabel>
                <Select value={fabricId} onValueChange={setFabricId} dir="rtl" disabled={!productId}>
                  <SelectTrigger className="h-12 w-full"><SelectValue placeholder="انتخاب پارچه…" /></SelectTrigger>
                  <SelectContent dir="rtl">{fabricChoices.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="sp-notes">توضیح برای هوش مصنوعی (اختیاری)</FieldLabel>
              <Textarea id="sp-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="مثلاً مبل کنار پنجره، سمت چپ" />
            </Field>
            {running && (
              <div className="flex flex-col gap-2" role="status" aria-live="polite">
                <Progress value={job?.progress ?? 0} />
                <p className="text-caption text-text-secondary">در حال ساخت… {toFa(Math.round(job?.progress ?? 0))}٪ — معمولاً کمتر از یک دقیقه</p>
              </div>
            )}
            {job?.status === 'failed' && <p role="alert" className="rounded-lg bg-error/10 p-3 text-label text-error">{job.error?.message ?? 'ساخت پیش‌نمایش ناموفق بود.'}</p>}
            <Button size="lg" onClick={() => void start()} disabled={!file || !productId || !fabricId || starting || Boolean(running)}>
              {starting || running ? <Spinner data-icon="inline-start" /> : <Sparkles data-icon="inline-start" aria-hidden />} ساخت پیش‌نمایش
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
