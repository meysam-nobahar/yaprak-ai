import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pencil, Plus, Search, Tag, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { tagsService } from '@/services/tags.service'
import type { TagUsage } from '@/services/tags.service'
import { toFa } from '@/utils/format'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

/** Every tag in use on products and customers, with how many each touches. The team adds, renames, merges and removes them here. */
export function TagsPanel() {
  const [tags, setTags] = useState<TagUsage[] | null>(null)
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState('')
  const [renaming, setRenaming] = useState<{ tag: TagUsage; to: string } | null>(null)
  const [deleting, setDeleting] = useState<TagUsage | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => tagsService.list().then(setTags).catch(() => setTags([])), [])
  useEffect(() => { void load() }, [load])

  const shown = useMemo(() => {
    const q = query.trim()
    return (tags ?? []).filter((t) => !q || t.name.includes(q))
  }, [tags, query])

  const act = async (fn: () => Promise<TagUsage[]>, ok: string, done: () => void) => {
    setBusy(true)
    try {
      setTags(await fn())
      toast.success(ok)
      done()
    } catch (e) {
      toast.error('انجام نشد', { description: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  const merge = renaming !== null && renaming.to.trim() !== renaming.tag.name && (tags ?? []).some((t) => t.name === renaming.to.trim())

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-2xl text-label leading-relaxed text-text-secondary">
        برچسب‌ها کلمه‌هایی هستند که روی محصول و مشتری می‌گذارید (مثل «مینیمال» یا «VIP»). تغییر نام، ادغام و حذف همین‌جا روی همهٔ محصولات و مشتریان اثر می‌کند.
      </p>

      <form className="flex flex-wrap items-center gap-3" onSubmit={(e) => { e.preventDefault(); const name = adding.trim(); if (name) void act(() => tagsService.add(name), `برچسب «${name}» اضافه شد`, () => setAdding('')) }}>
        <Input aria-label="برچسب تازه" value={adding} maxLength={40} placeholder="برچسب تازه، مثلاً «ویژهٔ نوروز»" onChange={(e) => setAdding(e.target.value)} className="h-11 max-w-xs flex-1" />
        <Button type="submit" disabled={busy || adding.trim() === ''}>{busy ? <Spinner data-icon="inline-start" /> : <Plus data-icon="inline-start" aria-hidden />} افزودن</Button>
        <span className="relative ms-auto min-w-48 flex-1 sm:max-w-64 sm:flex-none">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden />
          <Input aria-label="جستجوی برچسب" value={query} placeholder="جستجو" onChange={(e) => setQuery(e.target.value)} className="h-11 ps-9" />
        </span>
      </form>

      {tags === null && Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}

      {tags && shown.length === 0 && (
        <Card>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon"><Tag aria-hidden /></EmptyMedia>
              <EmptyTitle>{query ? 'برچسبی با این نام نیست' : 'هنوز برچسبی ندارید'}</EmptyTitle>
              <EmptyDescription>{query ? 'جستجو را کوتاه‌تر کنید.' : 'بالا یک برچسب بنویسید یا هنگام ویرایش محصول و مشتری برچسب بگذارید.'}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      )}

      <ul className="grid gap-2 md:grid-cols-2">
        {shown.map((t) => (
          <li key={t.name}>
            <Card className="flex-row items-center gap-3 p-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-accent text-brand-green"><Tag className="size-5" aria-hidden /></span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-body font-bold">{t.name}</span>
                <span className="text-caption text-text-muted">{t.products + t.customers === 0 ? 'هنوز جایی استفاده نشده' : `${toFa(t.products)} محصول · ${toFa(t.customers)} مشتری`}</span>
              </span>
              <Button variant="ghost" size="icon-sm" aria-label={`تغییر نام ${t.name}`} onClick={() => setRenaming({ tag: t, to: t.name })}><Pencil aria-hidden /></Button>
              <Button variant="ghost" size="icon-sm" className="text-error hover:text-error" aria-label={`حذف ${t.name}`} onClick={() => setDeleting(t)}><Trash2 aria-hidden /></Button>
            </Card>
          </li>
        ))}
      </ul>

      <Dialog open={renaming !== null} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent dir="rtl" className="max-w-sm gap-4">
          <DialogTitle>تغییر نام برچسب</DialogTitle>
          <DialogDescription>{renaming && `«${renaming.tag.name}» روی ${toFa(renaming.tag.products)} محصول و ${toFa(renaming.tag.customers)} مشتری هست.`}</DialogDescription>
          <Input aria-label="نام تازه" value={renaming?.to ?? ''} maxLength={40} onChange={(e) => renaming && setRenaming({ ...renaming, to: e.target.value })} className="h-12" />
          {merge && <p className="text-caption leading-relaxed text-warning-strong">این نام از قبل هست؛ دو برچسب در هم ادغام می‌شوند.</p>}
          <Button size="lg" disabled={busy || !renaming || renaming.to.trim() === '' || renaming.to.trim() === renaming.tag.name} onClick={() => renaming && void act(() => tagsService.rename(renaming.tag.name, renaming.to.trim()), merge ? 'ادغام شد' : 'نام عوض شد', () => setRenaming(null))}>
            {busy && <Spinner data-icon="inline-start" />} {merge ? 'ادغام کن' : 'ذخیره'}
          </Button>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader className="text-start">
            <AlertDialogTitle>برچسب «{deleting?.name}» حذف شود؟</AlertDialogTitle>
            <AlertDialogDescription>{deleting && deleting.products + deleting.customers > 0 ? `از ${toFa(deleting.products)} محصول و ${toFa(deleting.customers)} مشتری برداشته می‌شود. خود محصول‌ها و مشتری‌ها می‌مانند.` : 'هیچ‌جا استفاده نشده است.'}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:justify-start">
            <AlertDialogAction onClick={() => deleting && void act(() => tagsService.remove(deleting.name), 'حذف شد', () => setDeleting(null))}>حذف</AlertDialogAction>
            <AlertDialogCancel>انصراف</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
