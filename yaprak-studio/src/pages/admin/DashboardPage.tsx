import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, CircleCheckBig, Flame, MessageSquare, Minus, PenLine, ShoppingBag, Sparkles, TrendingUp, UserPlus, Users } from 'lucide-react'
import { AdminPage } from '@/components/Admin/AdminPage'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import type { ChartConfig } from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
import { adminAiService, dashboardService } from '@/services/adminOps.service'
import type { ActivityItem, Kpi } from '@/types/admin'
import type { AdminAiSuggestion } from '@/types/models'
import { toFa } from '@/utils/format'
import { timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

const KPI_ICON = { new: UserPlus, hot: Flame, handoff: MessageSquare, done: CircleCheckBig, jobs: PenLine } as const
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
  const navigate = useNavigate()
  const [kpis, setKpis] = useState<Kpi[] | null>(null)
  const [weekly, setWeekly] = useState<{ day: string; projects: number; customers: number }[]>([])
  const [funnel, setFunnel] = useState<{ stage: string; count: number }[]>([])
  const [activity, setActivity] = useState<ActivityItem[]>([])
  const [fabrics, setFabrics] = useState<{ name: string; hex: string; share: number }[]>([])
  const [suggestions, setSuggestions] = useState<AdminAiSuggestion[]>([])

  useEffect(() => {
    dashboardService.kpis().then(setKpis)
    dashboardService.weekly().then(setWeekly)
    dashboardService.funnel().then(setFunnel)
    dashboardService.activities().then(setActivity)
    dashboardService.topFabrics().then(setFabrics)
    adminAiService.suggestions().then(setSuggestions)
  }, [])

  const open = (s: AdminAiSuggestion) => {
    if (!s.targetId) return
    navigate(s.targetId.startsWith('con-') ? `/admin/conversations?c=${s.targetId}` : `/admin/customers?c=${s.targetId}`)
  }

  return (
    <AdminPage title="داشبورد" description="خلاصه‌ی امروز: چه چیزی منتظر شماست و کسب‌وکار چطور پیش می‌رود.">
      <section data-anim="block" aria-label="شاخص‌ها" className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {kpis === null
          ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)
          : kpis.map((k) => {
              const Icon = KPI_ICON[k.id as keyof typeof KPI_ICON]
              return (
                <Card key={k.id} className="gap-3 p-4 sm:p-5">
                  <div className="flex items-center justify-between">
                    <span className="flex size-10 items-center justify-center rounded-sm bg-accent text-brand-green"><Icon className="size-5" aria-hidden /></span>
                    <Delta value={k.delta} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-h1 font-extrabold leading-none">{toFa(k.value)}</span>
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
            <CardTitle>فعالیت هفته‌ی گذشته</CardTitle>
            <CardDescription>پروژه‌های ساخته‌شده و مشتریان تازه‌وارد</CardDescription>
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
            <CardDescription>تعداد مشتری در هر مرحله</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 px-5">
            {funnel.map((f) => {
              const max = Math.max(...funnel.map((x) => x.count), 1)
              return (
                <div key={f.stage} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between text-label">
                    <span className="font-semibold">{f.stage}</span>
                    <span className="text-text-secondary">{toFa(f.count)} مشتری</span>
                  </div>
                  <div className="h-3 rounded-full bg-border-soft" role="progressbar" aria-valuenow={f.count} aria-valuemin={0} aria-valuemax={max} aria-label={f.stage}>
                    <div className="h-3 rounded-full bg-chart-2" style={{ width: `${(f.count / max) * 100}%` }} />
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>

      <div data-anim="block" className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="px-5">
            <CardTitle className="flex items-center gap-2"><Sparkles className="size-5 text-brand-green" aria-hidden /> پیشنهادهای دستیار</CardTitle>
            <CardDescription>فقط پیشنهاد و پیش‌نویس؛ هیچ پیامی خودکار ارسال نمی‌شود.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 px-5">
            {suggestions.length === 0 && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-20 rounded-lg" />)}
            {suggestions.map((s) => (
              <div key={s.id} className="flex flex-col gap-3 rounded-lg border border-border-soft bg-surface-soft p-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-body font-bold">{s.title}</h3>
                    <Badge variant="outline" className="shrink-0">{toFa(Math.round(s.confidence * 100))}٪ اطمینان</Badge>
                  </div>
                  <p className="text-label text-text-secondary">{s.description}</p>
                </div>
                {s.actionText && s.targetId && <Button variant="outline" size="sm" onClick={() => open(s)}>{s.actionText}</Button>}
              </div>
            ))}
          </CardContent>
        </Card>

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
                        <span className="text-[11px] text-text-muted">{timeAgoFa(a.at)}</span>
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
