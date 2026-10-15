import { useEffect, useState } from 'react'
import { Check, ClipboardList, Search, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ROLE_LABEL } from '@/lib/adminAccess'
import type { AdminRole } from '@/lib/adminAccess'
import { cn } from '@/lib/utils'
import { adminAuditService } from '@/services/adminAudit.service'
import type { AuditRow, PermissionMatrix } from '@/services/adminAudit.service'

const when = (iso: string) => new Date(iso).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })

/** Who may do what (the table the server enforces), and a written record of who changed what. Values are never stored in the record. */
export function PermissionTable() {
  const [m, setM] = useState<PermissionMatrix | null>(null)
  useEffect(() => { adminAuditService.permissions().then(setM).catch(() => setM(null)) }, [])
  if (!m) return null
  return (
    <Card data-anim="block" className="gap-0 overflow-hidden py-0">
      <CardHeader className="px-6 py-5">
        <CardTitle>هر نقش چه کارهایی می‌تواند بکند</CardTitle>
        <CardDescription>همین جدول در سرور اجرا می‌شود. نقش هر عضو را در تب «تیم» تعیین می‌کنید.</CardDescription>
      </CardHeader>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-surface-soft hover:bg-surface-soft">
              <TableHead className="h-11 px-6">بخش</TableHead>
              {m.roles.map((r) => <TableHead key={r.id} className="text-center">{ROLE_LABEL[r.id as AdminRole] ?? r.label}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {m.rows.map((row) => (
              <TableRow key={row.label}>
                <TableCell className="px-6 text-label font-semibold">{row.label}</TableCell>
                {m.roles.map((r) => (
                  <TableCell key={r.id} className="text-center">
                    {row.allowed.includes(r.id)
                      ? <Check className="mx-auto size-4 text-success" aria-label="مجاز" />
                      : <X className="mx-auto size-4 text-text-muted" aria-label="غیرمجاز" />}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Card>
  )
}

export function AuditPanel() {
  const [rows, setRows] = useState<AuditRow[] | null>(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    let alive = true
    const t = setTimeout(() => { adminAuditService.audit({ query: query.trim() || undefined }).then((r) => alive && setRows(r)).catch(() => alive && setRows([])) }, 250)
    return () => { alive = false; clearTimeout(t) }
  }, [query])

  return (
    <div className="flex flex-col gap-4">
      <PermissionTable />
      <Card data-anim="block" className="gap-0 overflow-hidden py-0">
        <CardHeader className="px-6 py-5">
          <CardTitle className="flex items-center gap-2"><ClipboardList className="size-5 text-brand-green" aria-hidden />گزارش تغییرات</CardTitle>
          <CardDescription>هر تغییر و هر ورود به پنل: چه کسی، چه چیزی، کی و با چه نتیجه‌ای. فقط نام فیلدها ثبت می‌شود، نه مقدارشان (رمز و کلید هرگز).</CardDescription>
          <div className="relative mt-2 max-w-sm">
            <Search className="pointer-events-none absolute inset-s-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جست‌وجو در نام یا نوع تغییر" className="h-11 ps-10" aria-label="جست‌وجو در گزارش" />
          </div>
        </CardHeader>
        {rows === null ? (
          <CardContent className="px-6 pb-6"><Skeleton className="h-40" /></CardContent>
        ) : rows.length === 0 ? (
          <CardContent className="px-6 pb-6"><Empty><EmptyHeader><EmptyTitle>موردی پیدا نشد</EmptyTitle><EmptyDescription>تغییرات تیم از این به بعد اینجا ثبت می‌شود.</EmptyDescription></EmptyHeader></Empty></CardContent>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-soft hover:bg-surface-soft">
                  <TableHead className="h-11 px-6">چه کسی</TableHead><TableHead>چه کرد</TableHead><TableHead>نتیجه</TableHead><TableHead>زمان</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="px-6"><span className="flex flex-col"><span className="text-label font-semibold">{r.by.name}</span><span className="text-caption text-text-muted">{ROLE_LABEL[r.by.role as AdminRole] ?? ''}</span></span></TableCell>
                    <TableCell className="max-w-md"><span className="text-body">{r.summary}</span>{r.fields && <span className="block text-caption text-text-muted"><bdi dir="ltr">{r.fields.join(', ')}</bdi></span>}</TableCell>
                    <TableCell><Badge className={cn(r.status < 400 ? 'bg-success/10 text-success' : 'bg-error/10 text-error')}>{r.status < 400 ? 'انجام شد' : r.status === 403 ? 'اجازه نداشت' : 'ناموفق'}</Badge></TableCell>
                    <TableCell className="whitespace-nowrap text-label text-text-secondary">{when(r.at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  )
}
