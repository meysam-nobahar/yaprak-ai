import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Cpu, KeyRound, MessageCircle, RotateCw, Timer } from 'lucide-react'
import { toast } from 'sonner'
import { AiStatsCard } from '@/components/Admin/AiStatsCard'
import { FAIL_LABEL } from '@/lib/aiFailures'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { aiSystemService } from '@/services/aiSystem.service'
import type { AiJobRow, AiSystemInfo } from '@/services/aiSystem.service'
import { toFa } from '@/utils/format'

const PROVIDER_LABEL = { openrouter: 'OpenRouter', mock: 'حالت آفلاین (بدون هوش مصنوعی)' } as const
const STATUS: Record<AiJobRow['status'], { label: string; tone: string }> = {
  queued: { label: 'در صف', tone: 'bg-surface-soft text-text-secondary' },
  running: { label: 'در حال ساخت', tone: 'bg-brand-sage/60 text-brand-green' },
  succeeded: { label: 'موفق', tone: 'bg-brand-sage/60 text-brand-green' },
  failed: { label: 'ناموفق', tone: 'bg-error/10 text-error' },
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 border-b border-border-soft py-2 last:border-0">
      <span className="text-label text-text-muted">{label}</span>
      <span className="text-body font-semibold">{children}</span>
    </div>
  )
}

export function AiSettings() {
  const [info, setInfo] = useState<AiSystemInfo | null | undefined>(undefined)
  const [jobs, setJobs] = useState<AiJobRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [rerunning, setRerunning] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    Promise.all([aiSystemService.info(), aiSystemService.jobs()])
      .then(([i, j]) => { if (alive) { setInfo(i); setJobs(j) } })
      .catch((e: unknown) => { if (alive) setError(e instanceof Error ? e.message : 'اطلاعات خوانده نشد.') })
    return () => { alive = false }
  }, [])

  const rerun = async (id: string) => {
    setRerunning(id)
    try {
      await aiSystemService.rerun(id)
      toast.success('ساخت دوباره در صف قرار گرفت', { description: 'چند لحظه بعد در همین فهرست دیده می‌شود.' })
      setTimeout(() => void aiSystemService.jobs().then(setJobs), 1500)
    } catch (e) {
      toast.error('اجرا نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setRerunning(null)
    }
  }

  if (error) return <Card><CardContent className="flex items-center gap-3 px-6 text-error"><AlertTriangle className="size-5" aria-hidden />{error}</CardContent></Card>
  if (info === undefined) return <div className="grid gap-4 xl:grid-cols-2"><Skeleton className="h-64" /><Skeleton className="h-64" /></div>
  if (info === null) {
    return (
      <Card><CardContent className="px-6"><Empty><EmptyHeader><EmptyTitle>سرور ساخت تصویر وصل نیست</EmptyTitle><EmptyDescription>برای دیدن تنظیمات هوش مصنوعی، برنامه باید به سرور متصل باشد.</EmptyDescription></EmptyHeader></Empty></CardContent></Card>
    )
  }

  const { provider, limits, stats, prompt } = info
  const finished = stats.succeeded + stats.failed
  const successRate = finished ? Math.round((stats.succeeded / finished) * 100) : 0

  const cards: [string, string][] = [
    ['کل ساخت‌ها', toFa(stats.total)],
    ['۲۴ ساعت اخیر', toFa(stats.last24h)],
    ['نرخ موفقیت', `${toFa(successRate)}٪`],
    ['میانگین زمان', `${toFa(stats.avgSeconds)} ثانیه`],
    ['در حال انجام', toFa(stats.active)],
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 xl:grid-cols-2">
        <Card data-anim="block">
          <CardHeader className="px-6">
            <CardTitle className="flex items-center gap-2"><Cpu className="size-5 text-brand-green" aria-hidden />سرویس ساخت تصویر</CardTitle>
            <CardDescription>مدل و کلید را در تب «مدل‌ها و پرامپت» تغییر دهید؛ بدون راه‌اندازی دوباره‌ی سرور اعمال می‌شود.</CardDescription>
          </CardHeader>
          <CardContent className="px-6">
            <Row label="سرویس‌دهنده">{PROVIDER_LABEL[provider.name]}</Row>
            <Row label="مدل"><bdi dir="ltr">{provider.model}</bdi></Row>
            <Row label="مدل جایگزین">{provider.fallbackModel ? <bdi dir="ltr">{provider.fallbackModel}</bdi> : '—'}</Row>
            <Row label="کلید API">
              {provider.keyConfigured
                ? <span className="flex items-center gap-2 text-brand-green"><KeyRound className="size-4" aria-hidden /><bdi dir="ltr">{provider.keyHint}</bdi></span>
                : <span className="text-error">تنظیم نشده</span>}
            </Row>
            <Row label="نسخه‌ی دستور ساخت"><bdi dir="ltr">{prompt.version}</bdi></Row>
            <Row label="محیط اجرا"><bdi dir="ltr">{info.server.environment}</bdi></Row>
          </CardContent>
        </Card>

        <Card data-anim="block">
          <CardHeader className="px-6">
            <CardTitle className="flex items-center gap-2"><Timer className="size-5 text-brand-green" aria-hidden />محدودیت‌ها</CardTitle>
            <CardDescription>برای کنترل هزینه و جلوگیری از سوءاستفاده.</CardDescription>
          </CardHeader>
          <CardContent className="px-6">
            <Row label="ساخت هم‌زمان">{toFa(limits.concurrency)}</Row>
            <Row label="حداکثر زمان هر ساخت">{toFa(limits.timeoutSeconds)} ثانیه</Row>
            <Row label="تعداد تلاش مجدد">{toFa(limits.maxAttempts)}</Row>
            {limits.budgetSeconds !== undefined && <Row label="سقف زمان همهٔ تلاش‌ها">{toFa(limits.budgetSeconds)} ثانیه</Row>}
            <Row label="سقف روزانه برای هر بازدیدکننده">{toFa(limits.dailyPerClient)} تصویر</Row>
          </CardContent>
        </Card>
      </div>

      <Card data-anim="block">
        <CardHeader className="px-6">
          <CardTitle className="flex items-center gap-2"><MessageCircle className="size-5 text-brand-green" aria-hidden />گفتگوی هوشمند</CardTitle>
          <CardDescription>دستیار مشتری در صفحه‌ی نتیجه و دستیار پنل مدیریت از این سرویس پاسخ می‌گیرند. اگر در دسترس نباشد، پاسخ‌های ساده‌ی آفلاین نمایش داده می‌شود.</CardDescription>
        </CardHeader>
        <CardContent className="px-6">
          <Row label="سرویس‌دهنده">{info.chat.provider === 'openrouter' ? 'OpenRouter' : 'حالت آفلاین (قانون‌محور)'}</Row>
          <Row label="مدل اصلی"><bdi dir="ltr">{info.chat.model}</bdi></Row>
          <Row label="مدل جایگزین">{info.chat.fallbackModel ? <bdi dir="ltr">{info.chat.fallbackModel}</bdi> : '—'}</Row>
          <Row label="تحلیل عکس اتاق">{info.analysis.enabled ? <bdi dir="ltr">{info.analysis.model}</bdi> : 'خاموش'}</Row>
          <Row label="گفتگوی صوتی">با موتور گفتار مرورگر (فارسی)</Row>
          <Row label="مشتریان ثبت‌نام‌شده">{toFa(info.customers)}</Row>
        </CardContent>
      </Card>

      <AiStatsCard />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {cards.map(([l, v]) => (
          <Card key={l} data-anim="block" className="py-4"><CardContent className="flex flex-col gap-1 px-4"><span className="text-caption text-text-muted">{l}</span><span className="text-h3 font-bold">{v}</span></CardContent></Card>
        ))}
      </div>

      <Card data-anim="block" className="gap-0 overflow-hidden py-0">
        <CardHeader className="px-6 py-5"><CardTitle>تاریخچه‌ی ساخت‌ها</CardTitle><CardDescription>۲۰۰ مورد آخر، به همراه علت خطا در صورت ناموفق بودن.</CardDescription></CardHeader>
        {jobs && jobs.length === 0 ? (
          <CardContent className="px-6 pb-6"><Empty><EmptyHeader><EmptyTitle>هنوز تصویری ساخته نشده</EmptyTitle><EmptyDescription>بعد از اولین ساخت مشتری، اینجا نمایش داده می‌شود.</EmptyDescription></EmptyHeader></Empty></CardContent>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-surface-soft hover:bg-surface-soft">
                <TableHead className="h-12 px-5">نتیجه</TableHead>
                <TableHead>مبل و پارچه</TableHead>
                <TableHead>وضعیت</TableHead>
                <TableHead className="hidden sm:table-cell">زمان</TableHead>
                <TableHead className="hidden lg:table-cell">هزینه</TableHead>
                <TableHead className="hidden md:table-cell">تاریخ</TableHead>
                <TableHead className="w-12"><span className="sr-only">اجرای دوباره</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(jobs ?? []).map((j) => (
                <TableRow key={j.id}>
                  <TableCell className="px-5 py-3">
                    {j.result
                      ? <a href={j.result.imageUrl} target="_blank" rel="noreferrer"><img src={j.result.imageUrl} alt="" className="h-12 w-20 rounded-sm object-cover" loading="lazy" /></a>
                      : <img src={j.roomPhotoUrl} alt="" className="h-12 w-20 rounded-sm object-cover opacity-50" loading="lazy" />}
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-col"><span className="text-body font-semibold">{j.snapshot.product.name}</span><span className="text-caption text-text-muted">{j.snapshot.fabric.name}</span></span>
                  </TableCell>
                  <TableCell>
                    <Badge className={STATUS[j.status].tone}>{j.status === 'succeeded' && <CheckCircle2 className="size-3.5" aria-hidden />}{STATUS[j.status].label}</Badge>
                    {j.error && <p className="mt-1 max-w-56 text-caption text-error">{FAIL_LABEL[j.error.code] ?? j.error.message}{j.error.detail && <bdi dir="ltr" className="mt-1 block text-caption opacity-80">{j.error.detail}</bdi>}</p>}
                  </TableCell>
                  <TableCell className="hidden text-label text-text-secondary sm:table-cell">{j.result ? `${toFa(Math.max(1, Math.round(j.result.durationMs / 1000)))} ثانیه` : '—'}</TableCell>
                  <TableCell className="hidden text-label text-text-secondary lg:table-cell">{j.result?.costUsd !== undefined ? <bdi dir="ltr">${j.result.costUsd.toFixed(3)}</bdi> : '—'}</TableCell>
                  <TableCell className="hidden text-label text-text-secondary md:table-cell">{new Date(j.createdAt).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })}{j.rerunOf && <span className="block text-caption text-text-muted">اجرای دوباره</span>}</TableCell>
                  <TableCell className="pe-3">
                    {(j.status === 'failed' || j.status === 'succeeded') && (
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="ساخت دوباره با همین ورودی" title="ساخت دوباره با همین عکس، مبل و پارچه" disabled={rerunning === j.id} onClick={() => rerun(j.id)}><RotateCw aria-hidden /></Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  )
}
