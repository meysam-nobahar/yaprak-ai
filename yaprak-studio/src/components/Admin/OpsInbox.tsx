import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CalendarClock, Database, Flame, ImageOff, MessageSquare, ReceiptText, RefreshCw, UserX } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { opsService } from '@/services/ops.service'
import type { OpsInbox as Inbox, OpsKind, OpsSeverity } from '@/types/ops'
import { toFa } from '@/utils/format'
import { timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

const ICON: Record<OpsKind, LucideIcon> = { sla: MessageSquare, hot: Flame, unowned: UserX, failed: ImageOff, quote: ReceiptText, data: Database, booking: CalendarClock }
const TONE: Record<OpsSeverity, { bar: string; chip: string; label: string }> = {
  critical: { bar: 'bg-error', chip: 'bg-error text-white', label: 'بحرانی' },
  high: { bar: 'bg-warning', chip: 'bg-warning/15 text-warning', label: 'مهم' },
  normal: { bar: 'bg-info', chip: 'bg-info/10 text-info', label: 'عادی' },
  info: { bar: 'bg-border', chip: 'bg-border-soft text-text-secondary', label: 'اطلاع' },
}

/** Digits in the server's texts ("45 دقیقه") become Persian digits. */
const fa = (s: string) => s.replace(/\d+/g, (d) => toFa(d))

/** "What needs a person today", built on the server from real records only; each row opens the page that fixes it. */
export function OpsInbox({ limit, className }: { limit?: number; className?: string }) {
  const [inbox, setInbox] = useState<Inbox | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    opsService.inbox().then((i) => { setInbox(i); setFailed(false) }).catch(() => setFailed(true))
  }, [])

  useEffect(() => {
    load()
    const t = setInterval(() => { if (!document.hidden) load() }, 60_000)
    return () => clearInterval(t)
  }, [load])

  const items = inbox ? (limit ? inbox.items.slice(0, limit) : inbox.items) : []

  return (
    <Card className={className}>
      <CardHeader className="px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex flex-wrap items-center gap-2">
            امروز چه چیزی منتظر شماست
            {inbox && inbox.counts.critical > 0 && <Badge className="bg-error text-white">{toFa(inbox.counts.critical)} بحرانی</Badge>}
            {inbox?.sample && <Badge variant="outline">نمونه</Badge>}
          </CardTitle>
          <Button variant="ghost" size="icon-sm" aria-label="تازه‌سازی" onClick={load}><RefreshCw aria-hidden /></Button>
        </div>
        <CardDescription>فقط از رکوردهای واقعی ساخته می‌شود؛ هر مورد به صفحه‌ی رفع آن می‌رود.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 px-5">
        {!inbox && !failed && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-16 rounded-lg" />)}
        {failed && <p role="alert" className="rounded-lg bg-error/10 p-3 text-label text-error">فهرست دریافت نشد؛ دوباره تلاش کنید.</p>}
        {inbox && items.length === 0 && <p className="rounded-lg bg-success/10 p-4 text-center text-label font-semibold text-success">همه‌چیز سر جایش است؛ چیزی منتظر شما نیست.</p>}
        {items.map((it) => {
          const Icon = ICON[it.kind]
          const tone = TONE[it.severity]
          return (
            <Link key={it.id} to={it.href} className="group flex items-stretch gap-3 overflow-hidden rounded-lg border border-border-soft bg-surface-soft transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-brand-green">
              <span className={cn('w-1 shrink-0', tone.bar)} aria-hidden />
              <span className="flex min-w-0 flex-1 items-start gap-3 py-3 pe-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-card text-text-secondary"><Icon className="size-4" aria-hidden /></span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-label font-bold">{fa(it.title)}</span>
                    <span className={cn('rounded-full px-2 text-caption leading-5 font-semibold', tone.chip)}>{tone.label}</span>
                  </span>
                  <span className="text-caption leading-relaxed text-text-secondary">{fa(it.detail)}</span>
                  <span className="text-caption text-text-muted">{timeAgoFa(it.at)}</span>
                </span>
                <ArrowLeft className="mt-2 size-4 shrink-0 text-text-muted transition-transform group-hover:-translate-x-1" aria-hidden />
              </span>
            </Link>
          )
        })}
        {limit && inbox && inbox.items.length > limit && <p className="text-center text-caption text-text-muted">و {toFa(inbox.items.length - limit)} مورد دیگر در دستیار هوشمند</p>}
      </CardContent>
    </Card>
  )
}
