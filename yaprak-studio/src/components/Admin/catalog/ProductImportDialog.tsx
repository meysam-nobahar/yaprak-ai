import { useRef, useState } from 'react'
import { CheckCircle2, CircleAlert, Download, FileSpreadsheet, ImagePlus, Images, Upload, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { adminCatalogService } from '@/services/adminCatalog.service'
import { UploadError, uploadService } from '@/services/upload.service'
import { parseProductCsv, TEMPLATE_CSV } from '@/lib/productImport'
import type { ImportRow } from '@/lib/productImport'
import type { Product } from '@/types/models'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImported: (created: Product[]) => void
}

interface PhotoItem {
  id: string
  url: string
  name: string
}

const nameFromFile = (file: string) => file.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim()

export function ProductImportDialog({ open, onOpenChange, onImported }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const photoRef = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<ImportRow[]>([])
  const [headerError, setHeaderError] = useState<string>()
  const [fileName, setFileName] = useState('')
  const [photos, setPhotos] = useState<PhotoItem[]>([])
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)

  const valid = rows.filter((r) => r.input)
  const invalid = rows.length - valid.length

  const reset = () => { setRows([]); setHeaderError(undefined); setFileName(''); setPhotos([]) }

  const readCsv = async (file: File | undefined) => {
    if (!file) return
    setFileName(file.name)
    const result = parseProductCsv(await file.text())
    setRows(result.rows)
    setHeaderError(result.headerError)
  }

  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([TEMPLATE_CSV], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'yaprak-products-template.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const finish = (created: Product[], skipped: number) => {
    onImported(created)
    onOpenChange(false)
    reset()
    toast.success(`${toFa(created.length)} محصول اضافه شد`, { description: skipped ? `${toFa(skipped)} مورد به‌خاطر کد تکراری رد شد.` : undefined })
  }

  const importCsv = async () => {
    setBusy(true)
    const res = await adminCatalogService.bulkSaveProducts(valid.map((r) => r.input!))
    setBusy(false)
    finish(res.created, res.skipped.length)
  }

  const addPhotos = async (files: FileList | File[]) => {
    const list = Array.from(files)
    setBusy(true)
    const added: PhotoItem[] = []
    for (const file of list) {
      try {
        const up = await uploadService.upload(file)
        added.push({ id: up.id, url: up.url, name: nameFromFile(file.name) || 'محصول جدید' })
      } catch (e) {
        toast.error(e instanceof UploadError ? e.message : 'بارگذاری عکس انجام نشد.')
      }
    }
    setPhotos((p) => [...p, ...added])
    setBusy(false)
  }

  const importPhotos = async () => {
    setBusy(true)
    const res = await adminCatalogService.bulkSaveProducts(
      photos.map((p) => ({ name: p.name.trim() || 'محصول جدید', category: 'sofa' as const, collection: 'بدون مجموعه', seats: '', description: '', tags: [], status: 'draft' as const, compatibleFabrics: [], images: [p.url], referenceImages: [] }))
    )
    setBusy(false)
    finish(res.created, res.skipped.length)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset() }}>
      <DialogContent dir="rtl" className="max-h-[90dvh] max-w-3xl gap-5 overflow-y-auto sm:max-w-3xl">
        <DialogHeader className="text-start">
          <DialogTitle className="text-h3 font-bold">افزودن چند محصول با هم</DialogTitle>
          <DialogDescription>از روی فایل اکسل (CSV) یا فقط با چند عکس. کد کالا و ابعاد اختیاری‌اند.</DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="csv" dir="rtl" className="gap-5" onValueChange={reset}>
          <TabsList variant="line" className="w-full justify-start border-b border-border-soft p-0 group-data-horizontal/tabs:h-12">
            <TabsTrigger value="csv" className="h-12 gap-2 px-5"><FileSpreadsheet className="size-4" aria-hidden /> فایل CSV</TabsTrigger>
            <TabsTrigger value="photos" className="h-12 gap-2 px-5"><Images className="size-4" aria-hidden /> از روی عکس‌ها</TabsTrigger>
          </TabsList>

          <TabsContent value="csv" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" onClick={() => fileRef.current?.click()}><Upload aria-hidden /> {fileName || 'انتخاب فایل CSV'}</Button>
              <Button variant="ghost" onClick={downloadTemplate}><Download aria-hidden /> دانلود قالب نمونه</Button>
              <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" aria-label="فایل CSV" onChange={(e) => { void readCsv(e.target.files?.[0]); e.target.value = '' }} />
            </div>
            <p className="text-caption leading-relaxed text-text-muted">ستون‌ها: نام (الزامی)، کد کالا، دسته، مجموعه، ظرفیت، عرض، عمق، ارتفاع، برچسب‌ها (با | جدا کنید)، وضعیت، توضیحات. هر ستونی که نخواهید می‌تواند خالی بماند.</p>

            {headerError && <p role="alert" className="rounded-sm bg-error/10 p-3 text-label text-error">{headerError}</p>}

            {rows.length > 0 && (
              <>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary" className="bg-success/10 text-success">{toFa(valid.length)} سطر آماده</Badge>
                  {invalid > 0 && <Badge variant="secondary" className="bg-error/10 text-error">{toFa(invalid)} سطر دارای خطا (نادیده گرفته می‌شود)</Badge>}
                </div>
                <div className="max-h-72 overflow-y-auto rounded-sm border border-border-soft">
                  <Table>
                    <TableHeader><TableRow className="bg-surface-soft hover:bg-surface-soft"><TableHead className="w-14">سطر</TableHead><TableHead>محصول</TableHead><TableHead>وضعیت</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {rows.slice(0, 100).map((r) => (
                        <TableRow key={r.row}>
                          <TableCell className="text-caption text-text-muted">{toFa(r.row)}</TableCell>
                          <TableCell className="font-semibold">{r.label}</TableCell>
                          <TableCell>
                            {r.input
                              ? <span className="inline-flex items-center gap-1 text-label text-success"><CheckCircle2 className="size-4" aria-hidden /> آماده</span>
                              : <span className="inline-flex items-start gap-1 text-label text-error"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {r.errors.join(' ')}</span>}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}

            <DialogFooter className="gap-3 sm:justify-start">
              <Button size="lg" onClick={importCsv} disabled={valid.length === 0 || busy}>{busy && <Spinner data-icon="inline-start" />} {valid.length ? `افزودن ${toFa(valid.length)} محصول` : 'افزودن محصولات'}</Button>
              <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>انصراف</Button>
            </DialogFooter>
          </TabsContent>

          <TabsContent value="photos" className="flex flex-col gap-4">
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); void addPhotos(e.dataTransfer.files) }}
              className={cn('flex flex-col items-center gap-3 rounded-lg border-2 border-dashed p-8 text-center transition-colors', dragging ? 'border-brand-green bg-accent' : 'border-border bg-surface-soft')}
            >
              <ImagePlus className="size-8 text-text-secondary" aria-hidden />
              <p className="text-label font-semibold">عکس مبل‌ها را اینجا رها کنید</p>
              <p className="max-w-sm text-caption leading-relaxed text-text-muted">هر عکس یک محصول پیش‌نویس می‌شود. نام را از نام فایل می‌گیریم و بعداً می‌توانید همه‌چیز را کامل کنید.</p>
              <Button variant="outline" onClick={() => photoRef.current?.click()} disabled={busy}>{busy ? <Spinner data-icon="inline-start" /> : <ImagePlus aria-hidden />} انتخاب عکس‌ها</Button>
              <input ref={photoRef} type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="عکس محصولات" onChange={(e) => { if (e.target.files) void addPhotos(e.target.files); e.target.value = '' }} />
            </div>

            {photos.length > 0 && (
              <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto">
                {photos.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 rounded-sm border border-border-soft p-2">
                    <img src={p.url} alt="" className="size-14 shrink-0 rounded-xs object-cover" />
                    <Input value={p.name} onChange={(e) => setPhotos((l) => l.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)))} aria-label="نام محصول" className="h-11" />
                    <Button variant="ghost" size="icon-sm" aria-label="حذف" onClick={() => setPhotos((l) => l.filter((x) => x.id !== p.id))}><X aria-hidden /></Button>
                  </li>
                ))}
              </ul>
            )}

            <DialogFooter className="gap-3 sm:justify-start">
              <Button size="lg" onClick={importPhotos} disabled={photos.length === 0 || busy}>{busy && <Spinner data-icon="inline-start" />} {photos.length ? `ساخت ${toFa(photos.length)} پیش‌نویس` : 'ساخت پیش‌نویس‌ها'}</Button>
              <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>انصراف</Button>
            </DialogFooter>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
