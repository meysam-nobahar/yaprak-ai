import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Package, ShieldAlert, SwatchBook, TriangleAlert } from 'lucide-react'
import { AdminPage } from '@/components/Admin/AdminPage'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { opsService } from '@/services/ops.service'
import type { CatalogHealth } from '@/types/ops'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

/** What in the catalog the AI cannot use faithfully yet, and a button straight to the item that needs completing. */
export function HealthPage() {
  const [health, setHealth] = useState<CatalogHealth | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    opsService.health().then(setHealth).catch(() => setFailed(true))
  }, [])

  const blocked = health ? health.totals.blockedProducts + health.totals.blockedFabrics : 0
  const cards: [string, number, number][] = health
    ? [
        ['محصولات', health.totals.products, health.totals.blockedProducts],
        ['پارچه‌ها', health.totals.fabrics, health.totals.blockedFabrics],
      ]
    : []

  return (
    <AdminPage title="سلامت کاتالوگ" description="هوش مصنوعی فقط وقتی مبل و پارچه را درست بازسازی می‌کند که عکس محصول و عکس بافت پارچه داشته باشد.">
      {failed && <p role="alert" className="rounded-lg bg-error/10 p-4 text-label text-error">اطلاعات دریافت نشد. اتصال به سرور را بررسی کنید.</p>}
      {!health && !failed && <Skeleton className="h-48 rounded-xl" />}

      {health && (
        <>
          <section className="grid gap-4 sm:grid-cols-2" aria-label="خلاصه">
            {cards.map(([label, total, bad]) => (
              <Card key={label} className="gap-2 p-5">
                <span className="text-label text-text-muted">{label}</span>
                <span className="flex items-baseline gap-2"><span className="text-h1 font-extrabold">{toFa(total - bad)}</span><span className="text-label text-text-secondary">از {toFa(total)} آماده است</span></span>
                <span className={cn('flex items-center gap-1.5 text-label font-semibold', bad > 0 ? 'text-error' : 'text-success')}>
                  {bad > 0 ? <ShieldAlert className="size-4" aria-hidden /> : <CheckCircle2 className="size-4" aria-hidden />}
                  {bad > 0 ? `${toFa(bad)} مورد ناقص است و به مشتری نشان داده نمی‌شود` : 'همه کامل‌اند'}
                </span>
              </Card>
            ))}
          </section>

          {health.issues.length === 0 ? (
            <p className="rounded-lg bg-success/10 p-5 text-center text-label font-semibold text-success">کاتالوگ کامل است؛ چیزی برای تکمیل نیست.</p>
          ) : (
            <Card>
              <CardHeader className="px-5">
                <CardTitle className="flex items-center gap-2"><TriangleAlert className="size-5 text-warning" aria-hidden /> موارد ناقص ({toFa(health.issues.length)})</CardTitle>
                <CardDescription>موارد «مانع‌دار» اول آمده‌اند؛ تا کامل نشوند ساخت پیش‌نمایش با آن‌ها ممکن نیست{blocked > 0 ? '' : '.'}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col px-5">
                {health.issues.map((i) => {
                  const Icon = i.kind === 'product' ? Package : SwatchBook
                  return (
                    <div key={`${i.kind}-${i.id}`} className="flex flex-wrap items-center gap-3 border-b border-border-soft py-3 last:border-b-0">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-soft text-text-secondary"><Icon className="size-4" aria-hidden /></span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="flex flex-wrap items-center gap-2"><span className="text-body font-bold">{i.name}</span>{i.blocking && <Badge className="bg-error/10 text-error">مانع</Badge>}</span>
                        <span className="text-caption text-text-secondary">{i.problems.join(' · ')}</span>
                      </span>
                      <Button asChild variant="outline" size="sm"><Link to={i.href}>تکمیل</Link></Button>
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </AdminPage>
  )
}
