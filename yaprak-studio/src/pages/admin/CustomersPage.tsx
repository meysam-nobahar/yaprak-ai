import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LayoutList, Columns3, Search, UsersRound } from 'lucide-react'
import { toast } from 'sonner'
import { AdminPage } from '@/components/Admin/AdminPage'
import { CrmStats } from '@/components/Admin/crm/CrmStats'
import { CrmFilters } from '@/components/Admin/crm/CrmFilters'
import { CustomerCard } from '@/components/Admin/crm/CustomerCard'
import { CustomerList } from '@/components/Admin/crm/CustomerList'
import { CustomerPanel } from '@/components/Admin/crm/CustomerPanel'
import { NewCustomerDialog } from '@/components/Admin/crm/NewCustomerDialog'
import { Card } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { adminMiscService } from '@/services/adminOps.service'
import { crmService } from '@/services/crm.service'
import { useAdminUi } from '@/store/adminUi.store'
import { useAuthStore } from '@/store/auth.store'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { popOnce } from '@/lib/motion'
import { STAGES } from '@/types/admin'
import type { CrmCustomer, Stage, TeamMember } from '@/types/admin'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

const FUNNEL_LABEL: Record<string, string> = { signup: 'ثبت‌نام / ورود به فهرست', preview: 'پیش‌نمایش ساخت', contact: 'با تیم صحبت کرد یا مشاوره خواست', quote: 'پیش‌فاکتور برایش ارسال شد', won: 'پذیرفت یا پرداخت کرد' }

export function CustomersPage() {
  const user = useAuthStore((s) => s.user) as TeamMember
  const { query, stage, ownerId, view, setQuery, setView, setOwner } = useAdminUi()
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('c')
  const ownerParam = params.get('owner')
  // a dashboard funnel step: /admin/customers?funnel=preview&days=30 lists exactly those people
  const funnelParam = params.get('funnel')
  const funnelDays = Number(params.get('days')) || 30
  const wide = useMediaQuery('(min-width: 1536px)')

  const [customers, setCustomers] = useState<CrmCustomer[] | null>(null)
  const [team, setTeam] = useState<TeamMember[]>([])
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<Stage | null>(null)

  const load = useCallback(() => crmService.list({ query, stage, ownerId, ...(funnelParam ? { funnel: funnelParam, days: funnelDays } : {}) }).then(setCustomers).catch((e) => toast.error('فهرست مشتریان دریافت نشد', { description: e instanceof Error ? e.message : undefined })), [query, stage, ownerId, funnelParam, funnelDays])

  useEffect(() => { void load() }, [load])
  // a link such as /admin/customers?owner=none (from the operations inbox) opens the page already filtered
  useEffect(() => { if (ownerParam) setOwner(ownerParam) }, [ownerParam, setOwner])
  useEffect(() => { adminMiscService.team().then(setTeam) }, [])

  const selected = customers?.find((c) => c.id === selectedId)
  const select = (id: string | null) => setParams(id ? { c: id } : {}, { replace: true })
  const ownerName = (id?: string) => team.find((t) => t.id === id)?.name

  const replace = (next: CrmCustomer) => setCustomers((list) => list?.map((c) => (c.id === next.id ? { ...c, ...next } : c)) ?? list)

  const drop = async (target: Stage) => {
    const id = dragging
    setDragging(null)
    setOver(null)
    const card = customers?.find((c) => c.id === id)
    if (!id || !card || card.stage === target) return
    setCustomers((list) => list?.map((c) => (c.id === id ? { ...c, stage: target, lastActivityAt: new Date().toISOString() } : c)) ?? list)
    try {
      await crmService.moveStage(id, target)
      requestAnimationFrame(() => popOnce(document.querySelector(`[data-card-id="${id}"]`)))
      toast.success(`${card.name} به «${STAGES.find((s) => s.value === target)?.label}» منتقل شد`)
    } catch (e) {
      setCustomers((list) => list?.map((c) => (c.id === id ? card : c)) ?? list)
      toast.error('انتقال انجام نشد', { description: e instanceof Error ? e.message : undefined })
    }
  }

  const hot = customers?.filter((c) => c.badge?.tone === 'red' || c.stage === 'quotation').length ?? 0
  const panel = selected && <CustomerPanel key={selected.id} customer={selected} team={team} currentUser={user} onChange={replace} />

  return (
    <AdminPage
      title="مشتریان"
      description={customers ? `${toFa(customers.length)} مشتری · ${toFa(hot)} سرنخ فعال در مسیر فروش` : 'در حال بارگذاری…'}
      actions={
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-text-muted" aria-hidden />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جستجوی نام، شماره یا برچسب…" aria-label="جستجوی مشتری" className="h-11 w-52 ps-11 sm:w-72" />
          </div>
          <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v as 'board' | 'list')} variant="segment" aria-label="نحوهٔ نمایش" className="h-11">
            <ToggleGroupItem value="board" aria-label="مسیر فروش" className="h-10 gap-2 px-3"><Columns3 className="size-4" aria-hidden /><span className="hidden sm:inline">مسیر فروش</span></ToggleGroupItem>
            <ToggleGroupItem value="list" aria-label="فهرست" className="h-10 gap-2 px-3"><LayoutList className="size-4" aria-hidden /><span className="hidden sm:inline">فهرست</span></ToggleGroupItem>
          </ToggleGroup>
          <CrmFilters />
          <NewCustomerDialog ownerId={user.id} onCreated={(c) => { setCustomers((l) => [c, ...(l ?? [])]); select(c.id) }} />
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {funnelParam && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-brand-green/30 bg-brand-sage/30 px-4 py-3 text-label">
            <span>فقط مشتریانی که در {toFa(funnelDays)} روز اخیر آمده‌اند و به مرحلهٔ «{FUNNEL_LABEL[funnelParam] ?? funnelParam}» رسیده‌اند.</span>
            <Button type="button" variant="outline" size="sm" onClick={() => setParams({}, { replace: true })}>برداشتن فیلتر</Button>
          </div>
        )}
        <CrmStats customers={customers} />

        <div className={cn('grid items-start gap-6', wide && selected && '2xl:grid-cols-[minmax(0,1fr)_430px]')}>
          {view === 'board' ? (
            <div data-anim="block" tabIndex={0} className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0" role="list" aria-label="مسیر فروش">
              {STAGES.map((s) => {
                const rows = customers?.filter((c) => c.stage === s.value) ?? []
                return (
                  <section
                    key={s.value}
                    role="listitem"
                    aria-label={s.label}
                    onDragOver={(e) => { if (dragging) { e.preventDefault(); setOver(s.value) } }}
                    onDragLeave={() => setOver((o) => (o === s.value ? null : o))}
                    onDrop={(e) => { e.preventDefault(); void drop(s.value) }}
                    className={cn(
                      'flex min-h-[28rem] w-[78vw] max-w-72 shrink-0 snap-start flex-col gap-3 rounded-2xl p-3 transition-colors duration-200 motion-reduce:transition-none sm:w-64 2xl:w-auto 2xl:min-w-0 2xl:flex-1',
                      over === s.value ? 'bg-accent ring-2 ring-brand-sage' : 'bg-secondary/80'
                    )}
                  >
                    <header className="flex items-center justify-between gap-2 px-1 py-1">
                      <h2 className="flex items-center gap-2 text-body-lg font-bold"><span className={cn('size-2.5 rounded-full', s.dot)} aria-hidden />{s.label}</h2>
                      <span className="flex size-8 items-center justify-center rounded-full bg-card text-label font-semibold text-text-secondary">{toFa(rows.length)}</span>
                    </header>
                    {customers === null
                      ? Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-44 rounded-xl" />)
                      : rows.map((c) => (
                          <CustomerCard
                            key={c.id}
                            customer={c}
                            ownerName={ownerName(c.ownerId)}
                            selected={c.id === selectedId}
                            onSelect={() => select(c.id === selectedId ? null : c.id)}
                            onDragStart={(e) => { setDragging(c.id); e.dataTransfer.effectAllowed = 'move' }}
                            onDragEnd={() => { setDragging(null); setOver(null) }}
                          />
                        ))}
                    {customers && rows.length === 0 && (
                      <p className="m-auto px-4 py-8 text-center text-caption text-text-muted">{dragging ? 'اینجا رها کنید' : 'مشتری‌ای در این مرحله نیست.'}</p>
                    )}
                  </section>
                )
              })}
            </div>
          ) : (
            <CustomerList customers={customers} team={team} selectedId={selectedId} onSelect={(id) => select(id === selectedId ? null : id)} />
          )}

          {customers && customers.length === 0 && (
            <Card className="col-span-full">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon"><UsersRound aria-hidden /></EmptyMedia>
                  <EmptyTitle>مشتری‌ای پیدا نشد</EmptyTitle>
                  <EmptyDescription>جستجو یا فیلترها را تغییر دهید، یا مشتری جدید اضافه کنید. مشتریانی که در سایت ثبت‌نام می‌کنند خودکار اینجا دیده می‌شوند.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            </Card>
          )}

          {wide && selected && <Card data-anim="aside" className="sticky top-24 max-h-[calc(100dvh-7rem)] gap-0 overflow-y-auto p-5">{panel}</Card>}
        </div>
      </div>

      {!wide && (
        <Sheet open={Boolean(selected)} onOpenChange={(o) => !o && select(null)}>
          <SheetContent side="left" dir="rtl" className="w-full gap-0 overflow-y-auto sm:max-w-md">
            <SheetHeader className="sr-only">
              <SheetTitle>پروندهٔ مشتری</SheetTitle>
              <SheetDescription>اطلاعات، سوابق، تصاویر و یادداشت‌های مشتری</SheetDescription>
            </SheetHeader>
            <div className="p-5 pt-12">{panel}</div>
          </SheetContent>
        </Sheet>
      )}
    </AdminPage>
  )
}
