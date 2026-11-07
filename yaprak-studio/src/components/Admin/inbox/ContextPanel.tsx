import { Link } from 'react-router-dom'
import { Bot, ExternalLink, UserRound } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Field, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToneBadge } from '@/components/Admin/ToneBadge'
import { avatarTint, dateTimeFa } from '@/components/Admin/crm/crm-utils'
import { MemoryEditor } from '@/components/Admin/inbox/MemoryEditor'
import { REASON, displayName } from '@/components/Admin/inbox/inbox-utils'
import { STAGES } from '@/types/admin'
import type { AssistantMemoryView, InboxDetail, TeamMember } from '@/types/admin'
import { formatPhoneFa, toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

interface Props {
  detail: InboxDetail
  team: TeamMember[]
  onAssign: (adminId: string | null) => Promise<unknown>
  onSaveMemory: (memory: { summary: string; facts: string[] }) => Promise<AssistantMemoryView>
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-label">
      <dt className="text-text-muted">{label}</dt>
      <dd className="min-w-0 truncate text-end font-semibold">{children}</dd>
    </div>
  )
}

/** Who this is, who is handling it, and what the assistant remembers. */
export function ContextPanel({ detail, team, onAssign, onSaveMemory }: Props) {
  const { conversation: c, customer, memory } = detail
  const name = displayName(c)
  const stage = customer ? STAGES.find((s) => s.value === customer.stage) : undefined
  return (
    <div className="flex flex-col gap-4 p-4">
      <section className="flex flex-col gap-3 rounded-xl border border-border-soft bg-card p-4">
        <div className="flex items-center gap-3">
          <Avatar className="size-12 shrink-0"><AvatarFallback className={cn('text-body-lg font-bold', avatarTint(name))}>{customer ? name.charAt(0) : <Bot className="size-5" aria-hidden />}</AvatarFallback></Avatar>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-body-lg font-bold">{name}</span>
            {customer ? <bdi dir="ltr" className="text-start text-caption text-text-secondary">{formatPhoneFa(customer.mobile)}</bdi> : <span className="text-caption text-text-muted">ثبت‌نام نکرده</span>}
          </div>
        </div>
        {customer ? (
          <>
            <div className="flex flex-wrap gap-2">
              {customer.registered ? <ToneBadge tone="green">عضو سایت</ToneBadge> : <ToneBadge tone="gray">بدون حساب</ToneBadge>}
              {typeof customer.age === 'number' && <Badge variant="secondary" className="h-6 rounded-full px-3 text-caption">{toFa(customer.age)} ساله</Badge>}
              {stage && <Badge variant="secondary" className="h-6 gap-1.5 rounded-full px-3 text-caption"><span className={cn('size-2 rounded-full', stage.dot)} aria-hidden />{stage.label}</Badge>}
            </div>
            {customer.tags.length > 0 && <ul className="flex flex-wrap gap-1.5">{customer.tags.map((t) => <li key={t} className="rounded-full bg-accent px-2.5 py-0.5 text-caption text-text-secondary">{t}</li>)}</ul>}
            <Link to={`/admin/customers?c=${customer.id}`} className="flex w-fit items-center gap-1.5 text-label font-semibold text-brand-green hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green">
              باز کردن پرونده <ExternalLink className="size-3.5" aria-hidden />
            </Link>
          </>
        ) : (
          <p className="flex items-start gap-2 rounded-lg bg-surface-soft p-3 text-caption leading-relaxed text-text-secondary">
            <UserRound className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            این بازدیدکننده هنوز ثبت‌نام نکرده است. بعد از ثبت‌نام، این گفتگو و حافظه‌اش خودکار به پرونده‌اش وصل می‌شود.
          </p>
        )}
      </section>

      <section aria-labelledby="ticket-info" className="flex flex-col gap-3 rounded-xl border border-border-soft bg-card p-4">
        <h3 id="ticket-info" className="text-label font-bold">اطلاعات تیکت</h3>
        <dl className="flex flex-col gap-2.5">
          <Row label="شمارهٔ تیکت"><bdi>{toFa(c.ticketNo)}</bdi></Row>
          <Row label="شروع">{dateTimeFa(c.createdAt)}</Row>
          <Row label="تعداد پیام">{toFa(c.messageCount)}</Row>
          {c.handoffReason && <Row label="علت ارجاع">{REASON[c.handoffReason]}</Row>}
          {c.resolvedAt && <Row label="بسته شد">{dateTimeFa(c.resolvedAt)}</Row>}
        </dl>
        <Field>
          <FieldLabel htmlFor="inbox-owner">مسئول گفتگو</FieldLabel>
          <Select value={c.assignedAdminId ?? 'none'} onValueChange={(v) => void onAssign(v === 'none' ? null : v)} dir="rtl">
            <SelectTrigger id="inbox-owner" className="h-11 w-full"><SelectValue>{c.assignedName ?? 'بدون مسئول'}</SelectValue></SelectTrigger>
            <SelectContent dir="rtl">
              <SelectItem value="none">بدون مسئول</SelectItem>
              {team.filter((t) => t.active).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
      </section>

      <MemoryEditor memory={memory} onSave={onSaveMemory} />
    </div>
  )
}
