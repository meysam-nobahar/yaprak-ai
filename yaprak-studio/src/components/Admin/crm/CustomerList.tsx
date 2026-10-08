import { Flame } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToneBadge } from '@/components/Admin/ToneBadge'
import { avatarTint } from '@/components/Admin/crm/crm-utils'
import { STAGES } from '@/types/admin'
import type { CrmCustomer, TeamMember } from '@/types/admin'
import { formatPhoneFa, toFa } from '@/utils/format'
import { timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

interface Props {
  customers: CrmCustomer[] | null
  team: TeamMember[]
  selectedId: string | null
  onSelect: (id: string) => void
}

/** The same customers as a table: easier to scan by eye when there are many. */
export function CustomerList({ customers, team, selectedId, onSelect }: Props) {
  return (
    <div className="overflow-hidden rounded-xl border border-border-soft bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>مشتری</TableHead>
            <TableHead>مرحله</TableHead>
            <TableHead className="hidden md:table-cell">محصول و پارچه</TableHead>
            <TableHead className="hidden lg:table-cell">مسئول</TableHead>
            <TableHead className="hidden sm:table-cell">پیش‌نمایش</TableHead>
            <TableHead>آخرین فعالیت</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {customers === null &&
            Array.from({ length: 4 }, (_, i) => (
              <TableRow key={i}><TableCell colSpan={6}><Skeleton className="h-10" /></TableCell></TableRow>
            ))}
          {customers?.map((c) => {
            const stage = STAGES.find((s) => s.value === c.stage)
            const owner = team.find((t) => t.id === c.ownerId)
            return (
              <TableRow
                key={c.id}
                tabIndex={0}
                aria-selected={c.id === selectedId}
                onClick={() => onSelect(c.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(c.id) } }}
                className={cn('cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-green', c.id === selectedId && 'bg-accent')}
              >
                <TableCell>
                  <span className="flex items-center gap-3">
                    <Avatar className="size-9"><AvatarFallback className={cn('text-label font-bold', avatarTint(c.name))}>{c.name.charAt(0)}</AvatarFallback></Avatar>
                    <span className="flex min-w-0 flex-col leading-tight">
                      <span className="flex items-center gap-1.5 font-bold">{c.name}{c.badge?.tone === 'red' && <Flame className="size-4 text-error" aria-label="سرنخ داغ" />}</span>
                      <bdi dir="ltr" className="text-start text-caption text-text-muted">{formatPhoneFa(c.phone)}</bdi>
                    </span>
                  </span>
                </TableCell>
                <TableCell><span className="flex items-center gap-2 whitespace-nowrap"><span className={cn('size-2.5 rounded-full', stage?.dot)} aria-hidden />{stage?.label}</span></TableCell>
                <TableCell className="hidden md:table-cell">
                  {c.product ? (
                    <span className="flex items-center gap-2 text-label text-text-secondary">
                      {c.fabric && <span className="size-3.5 shrink-0 rounded-full border border-border" style={{ backgroundColor: c.fabric.hex }} aria-hidden />}
                      {c.product}{c.fabric ? ` · ${c.fabric.name}` : ''}
                    </span>
                  ) : <span className="text-text-muted">—</span>}
                </TableCell>
                <TableCell className="hidden lg:table-cell">{owner ? owner.name : <ToneBadge tone="amber">بدون مسئول</ToneBadge>}</TableCell>
                <TableCell className="hidden sm:table-cell">{toFa(c.previews ?? c.images.length)}</TableCell>
                <TableCell className="whitespace-nowrap text-text-secondary">{timeAgoFa(c.lastActivityAt)}</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
