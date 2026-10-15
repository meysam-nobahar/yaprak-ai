import { useEffect, useState } from 'react'
import { BarChart3 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { aiSystemService } from '@/services/aiSystem.service'
import type { AiStats } from '@/services/aiSystem.service'
import { FAIL_LABEL } from '@/lib/aiFailures'
import { toFa } from '@/utils/format'

const usd = (n: number) => `$${toFa(n.toFixed(n < 1 ? 3 : 2))}`
const RANGES = [['7', '۷ روز'], ['30', '۳۰ روز'], ['90', '۹۰ روز']] as const

/** Cost, speed and failures of picture-making over a chosen period: by model and by reason, all from real jobs. */
export function AiStatsCard() {
  const [days, setDays] = useState('30')
  const [stats, setStats] = useState<AiStats | null | undefined>(undefined)

  useEffect(() => {
    let alive = true
    aiSystemService.stats(Number(days)).then((s) => alive && setStats(s)).catch(() => alive && setStats(null))
    return () => { alive = false }
  }, [days])

  if (stats === undefined) return <Skeleton className="h-56 rounded-xl" />
  if (stats === null) return null
  const t = stats.totals
  const peak = Math.max(1, ...stats.daily.map((d) => d.jobs))
  const tiles: [string, string][] = [
    ['ساخت‌ها', toFa(t.jobs)],
    ['نرخ موفقیت', `${toFa(t.successRate)}٪`],
    ['زمان معمول (میانه)', `${toFa(t.p50Seconds)} ثانیه`],
    ['کندترین ۵٪', `${toFa(t.p95Seconds)} ثانیه`],
    ['هزینهٔ کل', usd(t.costUsd)],
    ['هزینهٔ هر تصویر', usd(t.avgCostUsd)],
  ]

  return (
    <Card data-anim="block">
      <CardHeader className="px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2"><BarChart3 className="size-5 text-brand-green" aria-hidden />هزینه و کیفیت تصویرسازی</CardTitle>
          <ToggleGroup type="single" value={days} onValueChange={(v) => v && setDays(v)} variant="outline" size="sm" aria-label="بازه">
            {RANGES.map(([v, l]) => <ToggleGroupItem key={v} value={v} className="h-9 px-3">{l}</ToggleGroupItem>)}
          </ToggleGroup>
        </div>
        <CardDescription>هزینه را خود OpenRouter برای هر تصویر اعلام می‌کند (به دلار){t.withoutCost > 0 ? `؛ برای ${toFa(t.withoutCost)} تصویر قدیمی‌تر هزینه ثبت نشده بود و در جمع نیامده.` : '.'}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5 px-6">
        {t.jobs === 0 ? (
          <p className="rounded-lg bg-surface-soft p-5 text-center text-label text-text-secondary">در این بازه تصویری ساخته نشده است.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {tiles.map(([l, v]) => (
                <div key={l} className="flex flex-col gap-1 rounded-lg border border-border-soft p-3"><span className="text-caption text-text-muted">{l}</span><span className="text-h3 font-bold">{v}</span></div>
              ))}
            </div>

            <div className="flex h-24 items-end gap-1" role="img" aria-label="تعداد ساخت در هر روز">
              {stats.daily.map((d) => (
                <div key={d.day} title={`${new Date(d.day).toLocaleDateString('fa-IR')}: ${toFa(d.jobs)} تصویر · ${usd(d.costUsd)}`} className="flex-1 rounded-t-sm bg-brand-green/70" style={{ height: `${Math.max(d.jobs ? 6 : 2, (d.jobs / peak) * 100)}%`, opacity: d.jobs ? 1 : 0.2 }} />
              ))}
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-surface-soft hover:bg-surface-soft">
                    <TableHead className="h-11 px-4">مدل</TableHead><TableHead>ساخت</TableHead><TableHead>موفقیت</TableHead><TableHead>میانه / ۹۵٪</TableHead><TableHead>هزینه</TableHead><TableHead>هر تصویر</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.models.map((m) => (
                    <TableRow key={m.model}>
                      <TableCell className="px-4"><bdi dir="ltr" className="text-label font-semibold">{m.model}</bdi></TableCell>
                      <TableCell>{toFa(m.jobs)}</TableCell>
                      <TableCell>{toFa(m.successRate)}٪{m.failed > 0 && <span className="text-caption text-error"> ({toFa(m.failed)} ناموفق)</span>}</TableCell>
                      <TableCell>{toFa(m.p50Seconds)} / {toFa(m.p95Seconds)} ثانیه</TableCell>
                      <TableCell>{usd(m.costUsd)}</TableCell>
                      <TableCell>{usd(m.avgCostUsd)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {stats.failures.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-label font-semibold">چرا ناموفق شد؟</span>
                <div className="flex flex-wrap gap-2">
                  {stats.failures.map((f) => <span key={f.code} className="rounded-full bg-error/10 px-3 py-1.5 text-caption text-error">{FAIL_LABEL[f.code] ?? f.code}: {toFa(f.count)}</span>)}
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
