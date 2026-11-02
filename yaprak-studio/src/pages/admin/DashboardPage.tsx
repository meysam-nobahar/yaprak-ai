import { useEffect, useState } from 'react'
import { InstallAppCard } from '@/components/Common/InstallApp'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowLeft, ArrowUpRight, Banknote, CalendarClock, CircleCheckBig, Flame, MessageSquare, Minus, PenLine, ShoppingBag, TrendingUp, UserPlus, Users } from 'lucide-react'
import { AdminPage } from '@/components/Admin/AdminPage'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import type { ChartConfig } from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { OpsInbox } from '@/components/Admin/OpsInbox'
import { RemindersCard } from '@/components/Admin/RemindersCard'
import { dashboardService } from '@/services/adminOps.service'
import type { DashboardData } from '@/services/adminOps.service'
import { toFa } from '@/utils/format'
import { timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

const KPI_ICON = { new: UserPlus, hot: Flame, handoff: MessageSquare, done: CircleCheckBig, jobs: PenLine, booking: CalendarClock, sales: Banknote } as const
const RANGES = [['7', '۷ روز'], ['30', '۳۰ روز'], ['90', '۹۰ روز']] as const
const ACTIVITY_ICON = { customer: Users, project: PenLine, conversation: MessageSquare, order: ShoppingBag } as const

const weeklyConfig = {
  projects: { label: 'پروژه‌ی طراحی', color: 'var(--chart-1)' },
  customers: { label: 'مشتری جدید', color: 'var(--chart-3)' },
} satisfies ChartConfig

function Delta({ value }: { value: number }) {
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus
  return (
    <Badge variant="secondary" className={cn('h-6 gap-1 rounded-full px-2 text-caption', value > 0 ? 'bg-success/10 text-success' : value < 0 ? 'bg-error/10 text-error' : 'bg-border-soft text-text-secondary')}>
      <Icon data-icon="inline-start" aria-hidden /> {toFa(Math.abs(value))}٪
    </Badge>
  )
}

export function DashboardPage() {
  const [days, setDays] = useState('7')
  const [data, setData] = useState<DashboardData | null>(null)

  useEffect(() => {
    let alive = true
    dashboardService.load(Number(days)).then((d) => alive && setData(d))
    return () => { alive = false }
  }, [days])

  const kpis = data?.kpis ?? null
  const weekly = data?.weekly ?? []
  const funnel = data?.funnel ?? []
  const activity = data?.activities ?? []
  const fabrics = data?.topFabrics ?? []
  const label = RANGES.find(([v]) => v === days)?.[1] ?? ''

  return (
    <AdminPage
      title="داشبورد"
      description="خلاصه‌ی امروز: چه چیزی منتظر شماست و کسب‌وکار چطور پیش می‌رود."
      actions={
        <ToggleGroup type="single" value={days} onValueChange={(v) => v && setDays(v)} variant="outline" aria-label="بازهٔ گزارش">
          {RANGES.map(([v, l]) => <ToggleGroupItem key={v} value={v} className="h-10 px-4">{l} اخیر</ToggleGroupItem>)}
        </ToggleGroup>
      }
    >
      <InstallAppCard audience="team" className="lg:hidden" />
      <section data-anim="block" aria-label="شاخص‌ها" className="grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        {kpis === null
          ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)
          : kpis.map((k) => {
              const Icon = KPI_ICON[k.id as keyof typeof KPI_ICON] ?? PenLine
              return (
                <Card key={k.id} className="gap-3 p-4 sm:p-5">
                  <div className="flex items-center justify-between">
                    <span className="flex size-10 items-center justify-center rounded-sm bg-accent text-brand-green"><Icon className="size-5" aria-hidden /></span>
                    {k.delta !== 0 || ['new', 'done', 'booking', 'sales'].includes(k.id) ? <Delta value={k.delta} /> : null}
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5"><span className={cn('font-extrabold leading-none', k.unit ? 'text-h2' : 'text-h1')}>{k.unit ? k.value.toLocaleString('fa-IR') : toFa(k.value)}</span>{k.unit && <span className="text-caption text-text-muted">{k.unit}</span>}</span>
                    <span className="text-label font-semibold">{k.label}</span>
                    <span className="text-caption text-text-muted">{k.hint}</span>
                  </div>
                </Card>
              )
            })}
      </section>

      <div data-anim="block" className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="px-5">
            <CardTitle>فعالیت {label}</CardTitle>
            <CardDescription>پروژه‌های ساخته‌شده و مشتریان تازه‌وارد{days === '90' ? ' (هفتگی)' : ''}</CardDescription>
          </CardHeader>
          <CardContent className="px-3 sm:px-5">
            <ChartContainer config={weeklyConfig} className="aspect-auto h-64 w-full">
              <AreaChart data={weekly} margin={{ left: 8, right: 8, top: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="day" reversed tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis orientation="right" tickLine={false} axisLine={false} width={28} tickFormatter={(v: number) => toFa(v)} />
                <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                <Area dataKey="projects" type="monotone" fill="var(--color-projects)" fillOpacity={0.18} stroke="var(--color-projects)" strokeWidth={2} />
                <Area dataKey="customers" type="monotone" fill="var(--color-customers)" fillOpacity={0.18} stroke="var(--color-customers)" strokeWidth={2} />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="px-5">
            <CardTitle>قیف فروش</CardTitle>
            <CardDescription>مشتریانی که در {label} اخیر آمده‌اند و تا کجا پیش رفته‌اند. روی هر مرحله بزنید تا همان افراد را ببینید.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 px-5">
            {data === null && <Skeleton className="h-52" />}
            {funnel.map((f, i) => {
              const max = Math.max(funnel[0]?.count ?? 0, 1)
              return (
                <Link key={f.id} to={f.href} className="group flex flex-col gap-1.5 rounded-lg p-2 -mx-2 transition-colors hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-brand-green">
                  <div className="flex items-start justify-between gap-3 text-label">
                    <span className="flex min-w-0 flex-col">
                      <span className="font-semibold">{f.label}</span>
                      {i > 0 && <span className="text-caption text-text-muted">{toFa(f.stepRate)}٪ از مرحلهٔ قبل</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-text-secondary">
                      <span className="text-body font-bold text-text-primary">{toFa(f.count)}</span>
                      <ArrowLeft className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-border-soft" role="progressbar" aria-valuenow={f.count} aria-valuemin={0} aria-valuemax={max} aria-label={f.label}>
                    <div className="h-3 rounded-full bg-chart-2 transition-[width]" style={{ width: `${(f.count / max) * 100}%` }} />
                  </div>
                </Link>
              )
            })}
            {funnel.length > 0 && funnel[0]!.count === 0 && <p className="text-caption text-text-muted">در این بازه مشتری تازه‌ای نیامده است.</p>}
          </CardContent>
        </Card>
      </div>

      <div data-anim="block" className="grid gap-4 xl:grid-cols-3">
        <div className="flex flex-col gap-4 xl:col-span-2">
          <RemindersCard />
          <OpsInbox limit={6} />
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader className="px-5"><CardTitle className="flex items-center gap-2"><TrendingUp className="size-5 text-brand-green" aria-hidden /> محبوب‌ترین پارچه‌ها</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-4 px-5">
              {fabrics.map((f) => (
                <div key={f.name} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between text-label">
                    <span className="flex items-center gap-2"><span className="size-4 rounded-full border border-border" style={{ backgroundColor: f.hex }} aria-hidden />{f.name}</span>
                    <span className="font-semibold">{toFa(f.share)}٪</span>
                  </div>
                  <div className="h-2 rounded-full bg-border-soft" role="progressbar" aria-valuenow={f.share} aria-valuemin={0} aria-valuemax={100} aria-label={f.name}>
                    <div className="h-2 rounded-full bg-brand-green-secondary" style={{ width: `${f.share}%` }} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="px-5"><CardTitle>فعالیت‌های اخیر</CardTitle></CardHeader>
            <CardContent className="px-5">
              <ul className="flex flex-col">
                {activity.map((a) => {
                  const Icon = ACTIVITY_ICON[a.kind]
                  return (
                    <li key={a.id} className="flex items-start gap-3 border-b border-border-soft py-3 last:border-b-0">
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-soft text-text-secondary"><Icon className="size-4" aria-hidden /></span>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-label leading-relaxed">{a.text}</span>
                        <span className="text-caption text-text-muted">{timeAgoFa(a.at)}</span>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminPage>
  )
}
