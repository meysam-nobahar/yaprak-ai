import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, UsersRound } from 'lucide-react'
import { toast } from 'sonner'
import { AdminPage } from '@/components/Admin/AdminPage'
import { CustomerCard } from '@/components/Admin/crm/CustomerCard'
import { CustomerPanel } from '@/components/Admin/crm/CustomerPanel'
import { NewCustomerDialog } from '@/components/Admin/crm/NewCustomerDialog'
import { Card } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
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

export function CustomersPage() {
  const user = useAuthStore((s) => s.user) as TeamMember
  const { query, stage, ownerId, setQuery } = useAdminUi()
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('c')
  const wide = useMediaQuery('(min-width: 1536px)')

  const [customers, setCustomers] = useState<CrmCustomer[] | null>(null)
  const [team, setTeam] = useState<TeamMember[]>([])
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<Stage | null>(null)

  const load = useCallback(() => crmService.list({ query, stage, ownerId }).then(setCustomers), [query, stage, ownerId])

  useEffect(() => { load() }, [load])
  useEffect(() => { adminMiscService.team().then(setTeam) }, [])

  const selected = customers?.find((c) => c.id === selectedId)
  const select = (id: string | null) => setParams(id ? { c: id } : {}, { replace: true })

  const replace = (next: CrmCustomer) => setCustomers((list) => list?.map((c) => (c.id === next.id ? next : c)) ?? list)

  const drop = async (target: Stage) => {
    const id = dragging
    setDragging(null); setOver(null)
    const card = customers?.find((c) => c.id === id)
    if (!id || !card || card.stage === target) return
    setCustomers((list) => list?.map((c) => (c.id === id ? { ...c, stage: target, lastActivityAt: new Date().toISOString() } : c)) ?? list)
    await crmService.moveStage(id, target)
    requestAnimationFrame(() => popOnce(document.querySelector(`[data-card-id="${id}"]`)))
    toast.success(`${card.name} به «${STAGES.find((s) => s.value === target)?.label}» منتقل شد`)
  }

  const hot = customers?.filter((c) => c.badge?.tone === 'red' || c.stage === 'quotation').length ?? 0
  const panel = selected && <CustomerPanel customer={selected} team={team} currentUser={user} onChange={replace} />

  return (
    <AdminPage
      title="مشتریان"
      description={customers ? `${toFa(customers.length)} مشتری · ${toFa(hot)} سرنخ فعال در مسیر فروش` : 'در حال بارگذاری…'}
      actions={
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-text-muted" aria-hidden />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جستجوی مشتری…" aria-label="جستجوی مشتری" className="h-11 w-52 ps-11 sm:w-64" />
          </div>
          <NewCustomerDialog ownerId={user.id} onCreated={(c) => { setCustomers((l) => [c, ...(l ?? [])]); select(c.id) }} />
        </>
      }
    >
      <div className={cn('grid items-start gap-6', wide && selected && '2xl:grid-cols-[minmax(0,1fr)_410px]')}>
        <div data-anim="block" className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0" role="list" aria-label="مسیر فروش">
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
                  'flex min-h-[28rem] w-[78vw] max-w-72 shrink-0 snap-start flex-col gap-3 rounded-xl p-3 transition-colors sm:w-64 xl:min-w-0 xl:flex-1',
                  over === s.value ? 'bg-accent ring-2 ring-brand-sage' : 'bg-secondary/80'
                )}
              >
                <header className="flex items-center justify-between gap-2 px-1 py-1">
                  <h2 className="text-body-lg font-bold">{s.label}</h2>
                  <span className="flex size-8 items-center justify-center rounded-full bg-card text-label font-semibold text-text-secondary">{toFa(rows.length)}</span>
                </header>
                {customers === null
                  ? Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-36 rounded-lg" />)
                  : rows.map((c) => (
                      <CustomerCard
                        key={c.id}
                        customer={c}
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

        {customers && customers.length === 0 && (
          <Card className="col-span-full">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon"><UsersRound aria-hidden /></EmptyMedia>
                <EmptyTitle>مشتری‌ای پیدا نشد</EmptyTitle>
                <EmptyDescription>جستجو یا فیلترها را تغییر دهید، یا مشتری جدید اضافه کنید.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </Card>
        )}

        {wide && selected && (
          <Card data-anim="aside" className="sticky top-24 gap-0 p-5">{panel}</Card>
        )}
      </div>

      {!wide && (
        <Sheet open={Boolean(selected)} onOpenChange={(o) => !o && select(null)}>
          <SheetContent side="left" dir="rtl" className="w-full gap-0 overflow-y-auto sm:max-w-md">
            <SheetHeader className="sr-only">
              <SheetTitle>پرونده‌ی مشتری</SheetTitle>
              <SheetDescription>اطلاعات، برچسب‌ها و یادداشت‌های مشتری</SheetDescription>
            </SheetHeader>
            <div className="p-5 pt-12">{panel}</div>
          </SheetContent>
        </Sheet>
      )}
    </AdminPage>
  )
}
