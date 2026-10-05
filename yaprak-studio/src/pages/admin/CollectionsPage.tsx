import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Layers, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { AdminPage } from '@/components/Admin/AdminPage'
import { ImageUploader } from '@/components/Admin/ImageUploader'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { adminCatalogService } from '@/services/adminCatalog.service'
import { fabricSwatchStyle } from '@/lib/catalog'
import type { Fabric, FabricCollection } from '@/types/models'
import { toFa } from '@/utils/format'

const schema = z.object({ name: z.string().trim().min(2, 'نام کلکسیون را وارد کنید.') })

export function CollectionsPage() {
  const navigate = useNavigate()
  const [collections, setCollections] = useState<FabricCollection[] | null>(null)
  const [fabrics, setFabrics] = useState<Fabric[]>([])
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<FabricCollection | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [cover, setCover] = useState<string[]>([])
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)

  useEffect(() => {
    adminCatalogService.listCollections().then(setCollections)
    adminCatalogService.listFabrics().then(setFabrics)
  }, [])

  const edit = (c: FabricCollection | null) => {
    setEditing(c); setName(c?.name ?? ''); setDescription(c?.description ?? ''); setCover(c?.cover ? [c.cover] : []); setError(undefined); setOpen(true)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const parsed = schema.safeParse({ name })
    if (!parsed.success) return setError(parsed.error.flatten().fieldErrors.name?.[0])
    setPending(true)
    const saved = await adminCatalogService.saveCollection({ id: editing?.id, name: parsed.data.name, description: description.trim() || undefined, cover: cover[0] })
    setPending(false)
    setCollections((l) => (l?.some((x) => x.id === saved.id) ? l.map((x) => (x.id === saved.id ? saved : x)) : [...(l ?? []), saved]))
    setOpen(false)
    toast.success(editing ? 'کلکسیون به‌روز شد' : 'کلکسیون اضافه شد', { description: saved.name })
  }

  const remove = async () => {
    if (!editing) return
    const res = await adminCatalogService.deleteCollection(editing.id)
    setCollections((l) => l?.filter((c) => c.id !== editing.id) ?? l)
    setFabrics(await adminCatalogService.listFabrics())
    setOpen(false)
    toast.success('کلکسیون حذف شد', { description: res.movedFabrics ? `${toFa(res.movedFabrics)} پارچه به «بدون کلکسیون» رفت.` : undefined })
  }

  const inCollection = (id: string) => fabrics.filter((f) => f.collectionId === id)

  return (
    <AdminPage
      title="کلکسیون پارچه"
      description="پارچه‌ها را در مجموعه‌هایی با ظاهر و حال‌وهوای مشترک دسته‌بندی کنید."
      actions={<Button onClick={() => edit(null)}><Plus aria-hidden /> کلکسیون جدید</Button>}
    >
      <div data-anim="block" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {collections === null && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}
        {collections?.map((c) => {
          const items = inCollection(c.id)
          return (
            <button key={c.id} type="button" onClick={() => edit(c)} className="group flex flex-col overflow-hidden rounded-xl border border-border-soft bg-card text-start shadow-xs transition-shadow hover:shadow-md">
              <span className="relative block h-36 overflow-hidden bg-surface-soft">
                {c.cover ? (
                  <img src={c.cover} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" loading="lazy" />
                ) : (
                  <span className="grid size-full grid-cols-4" aria-hidden>
                    {(items.length ? items : [undefined]).slice(0, 4).map((f, i) => <span key={f?.id ?? i} style={f ? fabricSwatchStyle(f) : undefined} className="bg-border-soft" />)}
                  </span>
                )}
              </span>
              <span className="flex flex-col gap-2 p-4">
                <span className="flex items-baseline justify-between gap-2"><span className="text-body-lg font-bold">{c.name}</span><span className="shrink-0 text-caption text-text-muted">{toFa(items.length)} پارچه</span></span>
                {c.description && <span className="line-clamp-2 text-label leading-relaxed text-text-secondary">{c.description}</span>}
                <span className="flex gap-1.5">{items.slice(0, 6).map((f) => <span key={f.id} title={f.name} className="size-5 rounded-full border border-border" style={fabricSwatchStyle(f)} />)}</span>
              </span>
            </button>
          )
        })}
      </div>

      {collections && collections.length === 0 && (
        <Card>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon"><Layers aria-hidden /></EmptyMedia>
              <EmptyTitle>هنوز کلکسیونی ندارید</EmptyTitle>
              <EmptyDescription>با یک کلکسیون، پارچه‌ها در اپ و پنل مرتب‌تر دیده می‌شوند.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" dir="rtl" className="w-full gap-0 sm:max-w-md">
          <SheetHeader className="border-b border-border-soft p-5 text-start">
            <SheetTitle className="text-h3 font-bold">{editing ? `ویرایش «${editing.name}»` : 'کلکسیون جدید'}</SheetTitle>
            <SheetDescription>نام، توضیح و عکس جلد را مشخص کنید. پارچه‌ها را از صفحه‌ی پارچه‌ها به کلکسیون می‌دهید.</SheetDescription>
          </SheetHeader>
          <form id="collection-form" onSubmit={submit} noValidate className="flex flex-1 flex-col gap-6 overflow-y-auto p-5">
            <FieldGroup className="gap-5">
              <Field data-invalid={Boolean(error)}>
                <FieldLabel htmlFor="c-name">نام کلکسیون</FieldLabel>
                <Input id="c-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(error)} autoFocus={!editing} />
                {error && <FieldError>{error}</FieldError>}
              </Field>
              <Field>
                <FieldLabel htmlFor="c-desc">توضیح</FieldLabel>
                <Textarea id="c-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="resize-none rounded-sm p-4" placeholder="حال‌وهوای این مجموعه را کوتاه بنویسید…" />
              </Field>
            </FieldGroup>
            <ImageUploader label="عکس جلد" value={cover} onChange={setCover} max={1} cover={false} hint="اختیاری. اگر نگذارید، از رنگ پارچه‌ها یک نمای ساده ساخته می‌شود." />
            {editing && (
              <Button type="button" variant="outline" className="w-fit" onClick={() => navigate('/admin/fabrics')}>مشاهده‌ی پارچه‌های این کلکسیون</Button>
            )}
          </form>
          <SheetFooter className="flex-row items-center gap-3 border-t border-border-soft p-4">
            {editing && (
              <AlertDialog>
                <AlertDialogTrigger asChild><Button type="button" variant="ghost" className="text-error hover:text-error"><Trash2 aria-hidden /> حذف</Button></AlertDialogTrigger>
                <AlertDialogContent dir="rtl">
                  <AlertDialogHeader className="text-start">
                    <AlertDialogTitle>کلکسیون «{editing.name}» حذف شود؟</AlertDialogTitle>
                    <AlertDialogDescription>خود پارچه‌ها حذف نمی‌شوند؛ فقط به «بدون کلکسیون» می‌روند.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter className="gap-3 sm:justify-start">
                    <AlertDialogAction onClick={remove} className="bg-error text-white hover:bg-error/90">حذف کلکسیون</AlertDialogAction>
                    <AlertDialogCancel>انصراف</AlertDialogCancel>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            <span className="flex-1" />
            <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)}>انصراف</Button>
            <Button type="submit" form="collection-form" size="lg" disabled={pending}>{pending && <Spinner data-icon="inline-start" />} {editing ? 'ذخیره' : 'افزودن کلکسیون'}</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </AdminPage>
  )
}
