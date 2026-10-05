import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Archive, Layers, PenLine, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { AdminPage } from '@/components/Admin/AdminPage'
import { ToneBadge } from '@/components/Admin/ToneBadge'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { projectAdminService } from '@/services/adminOps.service'
import type { AdminProject, Tone } from '@/types/admin'
import { toFa } from '@/utils/format'
import { timeAgoFa } from '@/utils/time'

const STATUS: Record<AdminProject['status'], { label: string; tone: Tone }> = {
  draft: { label: 'پیش‌نویس', tone: 'amber' },
  'in-progress': { label: 'در حال انجام', tone: 'blue' },
  completed: { label: 'تکمیل‌شده', tone: 'green' },
  archived: { label: 'بایگانی', tone: 'gray' },
}

type Filter = AdminProject['status'] | 'all'

export function ProjectsPage() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<AdminProject[] | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => { projectAdminService.list().then(setProjects) }, [])

  const rows = useMemo(() => (projects ?? []).filter((p) => filter === 'all' || p.status === filter), [projects, filter])
  const open = projects?.find((p) => p.id === openId)

  const archive = async (p: AdminProject) => {
    await projectAdminService.archive(p.id)
    setProjects((l) => l?.map((x) => (x.id === p.id ? { ...x, status: 'archived' } : x)) ?? l)
    setOpenId(null)
    toast.success('پروژه بایگانی شد', { description: p.title })
  }

  return (
    <AdminPage title="پروژه‌های طراحی" description="همه‌ی پروژه‌هایی که مشتریان با عکس اتاق خود ساخته‌اند.">
      <ToggleGroup data-anim="block" type="single" value={filter} onValueChange={(v) => v && setFilter(v as Filter)} spacing={2} aria-label="فیلتر وضعیت پروژه" className="w-full flex-wrap">
        {([['all', 'همه'], ['in-progress', 'در حال انجام'], ['completed', 'تکمیل‌شده'], ['draft', 'پیش‌نویس'], ['archived', 'بایگانی']] as const).map(([v, l]) => (
          <ToggleGroupItem key={v} value={v} variant="chip">{l}</ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div data-anim="block" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {projects === null && Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-72 rounded-xl" />)}
        {rows.map((p) => (
          <button key={p.id} type="button" onClick={() => setOpenId(p.id)} className="group flex flex-col overflow-hidden rounded-xl border border-border-soft bg-card text-start shadow-xs transition-shadow hover:shadow-md">
            <span className="relative block aspect-[16/10] overflow-hidden bg-surface-soft">
              <img src={p.image} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" loading="lazy" />
              <ToneBadge tone={STATUS[p.status].tone} className="absolute start-3 top-3 bg-card/90">{STATUS[p.status].label}</ToneBadge>
            </span>
            <span className="flex flex-col gap-3 p-4">
              <span className="flex flex-col gap-1">
                <span className="text-body-lg font-bold">{p.title}</span>
                <span className="flex items-center gap-2 text-label text-text-secondary"><UserRound className="size-4" aria-hidden /> {p.customerName} · {p.roomType}</span>
              </span>
              <span className="flex items-center justify-between gap-3 text-label">
                <span className="flex items-center gap-2"><span className="size-4 rounded-full border border-border" style={{ backgroundColor: p.fabricHex }} aria-hidden />{p.productName} · {p.fabricName}</span>
                <span className="flex items-center gap-1 text-text-muted"><Layers className="size-4" aria-hidden />{toFa(p.versions)}</span>
              </span>
              <span className="text-caption text-text-muted">آخرین تغییر: {timeAgoFa(p.updatedAt)}</span>
            </span>
          </button>
        ))}
      </div>

      {projects && rows.length === 0 && (
        <Card>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon"><PenLine aria-hidden /></EmptyMedia>
              <EmptyTitle>پروژه‌ای با این وضعیت نیست</EmptyTitle>
              <EmptyDescription>فیلتر دیگری را امتحان کنید.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      )}

      <Dialog open={Boolean(open)} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent dir="rtl" className="max-w-2xl gap-0 overflow-hidden p-0 sm:max-w-2xl">
          {open && (
            <>
              <img src={open.image} alt={open.title} className="aspect-[16/9] w-full object-cover" />
              <div className="flex flex-col gap-5 p-6">
                <div className="flex flex-col gap-1 text-start">
                  <DialogTitle className="text-h3 font-bold">{open.title}</DialogTitle>
                  <DialogDescription>{open.customerName} · {open.roomType}</DialogDescription>
                </div>
                <dl className="grid grid-cols-2 gap-4 text-label">
                  <div className="flex flex-col gap-1"><dt className="text-text-muted">مبل</dt><dd className="font-bold">{open.productName}</dd></div>
                  <div className="flex flex-col gap-1"><dt className="text-text-muted">پارچه</dt><dd className="flex items-center gap-2 font-bold"><span className="size-4 rounded-full border border-border" style={{ backgroundColor: open.fabricHex }} aria-hidden />{open.fabricName}</dd></div>
                  <div className="flex flex-col gap-1"><dt className="text-text-muted">نسخه‌های ساخته‌شده</dt><dd className="font-bold">{toFa(open.versions)}</dd></div>
                  <div className="flex flex-col gap-1"><dt className="text-text-muted">وضعیت</dt><dd><ToneBadge tone={STATUS[open.status].tone}>{STATUS[open.status].label}</ToneBadge></dd></div>
                </dl>
                <div className="flex flex-wrap gap-3">
                  <Button onClick={() => navigate(`/admin/customers?c=${open.customerId}`)}>پرونده‌ی مشتری</Button>
                  {open.status !== 'archived' && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild><Button variant="outline"><Archive aria-hidden /> بایگانی</Button></AlertDialogTrigger>
                      <AlertDialogContent dir="rtl">
                        <AlertDialogHeader className="text-start">
                          <AlertDialogTitle>این پروژه بایگانی شود؟</AlertDialogTitle>
                          <AlertDialogDescription>پروژه از فهرست فعال خارج می‌شود؛ هر زمان می‌توانید آن را دوباره ببینید.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter className="gap-3 sm:justify-start">
                          <AlertDialogAction onClick={() => archive(open)}>بایگانی</AlertDialogAction>
                          <AlertDialogCancel>انصراف</AlertDialogCancel>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </AdminPage>
  )
}
