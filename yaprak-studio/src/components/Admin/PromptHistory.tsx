import { useCallback, useEffect, useMemo, useState } from 'react'
import { GitCompare, History, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { lineDiff } from '@/lib/lineDiff'
import { cn } from '@/lib/utils'
import { adminAuditService } from '@/services/adminAudit.service'
import type { PromptVersionRow } from '@/services/adminAudit.service'
import { toFa } from '@/utils/format'

const when = (iso: string) => new Date(iso).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })

/** Every saved state of the image prompt: who changed it and when, a line-by-line comparison with the live one, and a restore button. */
export function PromptHistory({ onRestored }: { onRestored: () => void }) {
  const [rows, setRows] = useState<PromptVersionRow[] | null>(null)
  const [live, setLive] = useState('')
  const [compare, setCompare] = useState<{ row: PromptVersionRow; old: string; live: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(() => adminAuditService.promptHistory().then((h) => { setRows(h.items); setLive(h.live) }).catch(() => setRows([])), [])
  useEffect(() => { void load() }, [load])

  const open = async (row: PromptVersionRow) => {
    setBusy(row.id)
    try {
      const old = await adminAuditService.promptVersion(row.id)
      setCompare({ row, old: old.template, live })
    } catch (e) {
      toast.error('نسخه باز نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(null)
    }
  }

  const restore = async (row: PromptVersionRow) => {
    setBusy(row.id)
    try {
      await adminAuditService.restorePrompt(row.id)
      toast.success('نسخهٔ قدیمی برگشت و از ساخت بعدی اعمال می‌شود')
      setCompare(null)
      await load()
      onRestored()
    } catch (e) {
      toast.error('برنگشت', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(null)
    }
  }

  const diff = useMemo(() => (compare ? lineDiff(compare.old, compare.live) : []), [compare])
  const changed = diff.filter((d) => d.kind !== 'same').length

  if (!rows || rows.length === 0) return null

  return (
    <Card data-anim="block">
      <CardHeader className="px-6">
        <CardTitle className="flex items-center gap-2"><History className="size-5 text-brand-green" aria-hidden />تاریخچهٔ پرامپت</CardTitle>
        <CardDescription>هر بار که پرامپت را ذخیره می‌کنید یک نسخه ثبت می‌شود. هر نسخه را با نسخهٔ فعال مقایسه کنید یا برگردانید؛ چیزی هرگز گم نمی‌شود.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col px-6">
        {rows.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-3 border-b border-border-soft py-3 last:border-b-0">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex flex-wrap items-center gap-2 text-body font-semibold"><bdi dir="ltr">{r.version}</bdi>{r.current && <Badge>فعال</Badge>}</span>
              <span className="text-caption text-text-secondary">{r.by} · {when(r.at)} · {toFa(r.characters)} نویسه</span>
            </span>
            {!r.current && (
              <Button type="button" variant="outline" size="sm" disabled={busy === r.id} onClick={() => open(r)}>
                {busy === r.id ? <Spinner data-icon="inline-start" /> : <GitCompare data-icon="inline-start" aria-hidden />} مقایسه
              </Button>
            )}
          </div>
        ))}
      </CardContent>

      <Dialog open={Boolean(compare)} onOpenChange={(o) => !o && setCompare(null)}>
        <DialogContent dir="rtl" className="max-w-4xl gap-4">
          <DialogTitle>مقایسه با نسخهٔ فعال</DialogTitle>
          <DialogDescription>
            {compare && <>نسخهٔ <bdi dir="ltr">{compare.row.version}</bdi> ({when(compare.row.at)}) در برابر نسخهٔ فعال. {changed === 0 ? 'تفاوتی نیست.' : <>خط‌های قرمز در نسخهٔ قدیمی بوده و حذف شده‌اند، خط‌های سبز بعداً اضافه شده‌اند ({toFa(changed)} خط تفاوت).</>}</>}
          </DialogDescription>
          <pre dir="ltr" className="max-h-[55dvh] overflow-auto rounded-sm bg-surface-soft p-0 text-start font-mono text-[12.5px] leading-relaxed">
            {diff.map((d, i) => (
              <span key={i} className={cn('block whitespace-pre-wrap px-3 py-0.5', d.kind === 'add' && 'bg-success/15', d.kind === 'del' && 'bg-error/15 line-through decoration-error/40')}>
                {d.kind === 'add' ? '+ ' : d.kind === 'del' ? '− ' : '  '}{d.text || ' '}
              </span>
            ))}
          </pre>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCompare(null)}>بستن</Button>
            {compare && (
              <Button type="button" disabled={busy === compare.row.id} onClick={() => restore(compare.row)}>
                {busy === compare.row.id ? <Spinner data-icon="inline-start" /> : <Undo2 data-icon="inline-start" aria-hidden />} برگرداندن این نسخه
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
