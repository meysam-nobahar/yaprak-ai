import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CalendarClock, Check, CircleSlash, Phone, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { AdminPage } from '@/components/Admin/AdminPage'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { dayLabel, jalaliDay } from '@/lib/bookingDates'
import { cn } from '@/lib/utils'
import { adminTeamService } from '@/services/adminTeam.service'
import type { TeamAccount } from '@/services/adminTeam.service'
import { BOOKING_STATUS_LABEL, bookingsService } from '@/services/bookings.service'
import type { AdminBooking, BookingPatch, BookingStatus, Slots } from '@/services/bookings.service'
import { toFa } from '@/utils/format'

const FILTERS = [
  ['open', 'پیش رو'],
  ['requested', 'در انتظار تأیید'],
  ['past', 'گذشته'],
  ['all', 'همه'],
] as const
type Filter = (typeof FILTERS)[number][0]

const TONE: Record<BookingStatus, string> = {
  requested: 'bg-warning/10 text-warning',
  confirmed: 'bg-brand-sage/60 text-brand-green',
  done: 'bg-surface-soft text-text-secondary',
  cancelled: 'bg-error/10 text-error',
  no_show: 'bg-error/10 text-error',
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

/** Consultations customers booked: confirm, move, hand to someone, and close them after they happen. */
export function BookingsPage() {
  const [params] = useSearchParams()
  const focus = params.get('b')
  const [all, setAll] = useState<AdminBooking[] | null>(null)
  const [team, setTeam] = useState<TeamAccount[]>([])
  const [filter, setFilter] = useState<Filter>('open')
  const [busy, setBusy] = useState<string | null>(null)
  const [move, setMove] = useState<{ b: AdminBooking; slots: Slots | null; date: string | null } | null>(null)
  const [noteFor, setNoteFor] = useState<{ b: AdminBooking; text: string } | null>(null)

  const load = useCallback(() => bookingsService.adminList().then(setAll).catch(() => setAll([])), [])
  useEffect(() => {
    void load()
    adminTeamService.list().then(setTeam).catch(() => undefined)
  }, [load])

  const rows = useMemo(() => {
    const now = Date.now()
    const list = all ?? []
    const upcoming = (b: AdminBooking) => (b.status === 'requested' || b.status === 'confirmed') && Date.parse(b.startsAt) >= now - 3_600_000
    const picked = filter === 'open' ? list.filter(upcoming) : filter === 'requested' ? list.filter((b) => b.status === 'requested') : filter === 'past' ? list.filter((b) => !upcoming(b)).reverse() : list
    return picked
  }, [all, filter])

  const patch = async (b: AdminBooking, p: BookingPatch, done?: string) => {
    setBusy(b.id)
    try {
      const next = await bookingsService.adminUpdate(b.id, p)
      setAll((cur) => (cur ?? []).map((x) => (x.id === b.id ? next : x)))
      if (done) toast.success(done)
      return true
    } catch (e) {
      toast.error('انجام نشد', { description: errorText(e) })
      return false
    } finally {
      setBusy(null)
    }
  }

  const openMove = async (b: AdminBooking) => {
    setMove({ b, slots: null, date: null })
    try {
      const slots = await bookingsService.slots()
      setMove({ b, slots, date: slots.days[0]?.date ?? null })
    } catch {
      setMove(null)
      toast.error('زمان‌ها دریافت نشد')
    }
  }

  return (
    <AdminPage title="رزرو مشاوره" description="وقت‌هایی که مشتریان از صفحهٔ نتیجه گرفته‌اند؛ تأیید کنید تا برایشان پیامک برود.">
      <ToggleGroup type="single" value={filter} onValueChange={(v) => v && setFilter(v as Filter)} variant="outline" className="w-fit flex-wrap" aria-label="فیلتر رزروها">
        {FILTERS.map(([v, l]) => <ToggleGroupItem key={v} value={v} className="h-10 px-4">{l}</ToggleGroupItem>)}
      </ToggleGroup>

      {all === null ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : rows.length === 0 ? (
        <Card className="p-6"><Empty><EmptyHeader><EmptyTitle>موردی نیست</EmptyTitle><EmptyDescription>وقتی مشتری از صفحهٔ نتیجه «رزرو وقت» را بزند، اینجا و در صندوق امروز دیده می‌شود.</EmptyDescription></EmptyHeader></Empty></Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((b) => {
            const live = b.status === 'requested' || b.status === 'confirmed'
            return (
              <li key={b.id}>
                <Card className={cn('gap-4 p-4 sm:p-5', focus === b.id && 'ring-2 ring-brand-green')}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-h3 font-bold">{dayLabel(b.date).weekday} {jalaliDay(b.date)}</span>
                        <span className="text-h3 font-bold text-brand-green">{toFa(b.time)}</span>
                        <Badge className={TONE[b.status]}>{BOOKING_STATUS_LABEL[b.status]}</Badge>
                      </span>
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-text-secondary">
                        <Link to={`/admin/customers?c=${b.customerId}`} className="font-semibold text-text-primary underline-offset-2 hover:underline">{b.name}</Link>
                        <a href={`tel:${b.mobile}`} className="inline-flex items-center gap-1" dir="ltr"><Phone className="size-3.5" aria-hidden />{b.mobile}</a>
                        <span>{toFa(b.durationMin)} دقیقه</span>
                      </span>
                      {b.topic && <span className="text-body">موضوع: {b.topic}</span>}
                      {b.note && <span className="text-caption text-text-muted">{b.note}</span>}
                      {b.adminNote && <span className="rounded-sm bg-surface-soft px-2 py-1 text-caption text-text-secondary">یادداشت تیم: {b.adminNote}</span>}
                    </div>

                    <div className="w-full sm:w-56">
                      <Select value={b.assigneeId ?? 'none'} onValueChange={(v) => void patch(b, { assigneeId: v === 'none' ? null : v }, 'مسئول مشاوره عوض شد')} dir="rtl" disabled={busy === b.id}>
                        <SelectTrigger className="h-11 w-full" aria-label="مسئول مشاوره"><SelectValue placeholder="مسئول" /></SelectTrigger>
                        <SelectContent dir="rtl">
                          <SelectItem value="none">بدون مسئول</SelectItem>
                          {team.filter((m) => m.active).map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {b.status === 'requested' && <Button size="sm" disabled={busy === b.id} onClick={() => void patch(b, { status: 'confirmed' }, 'تأیید شد و پیامک رفت')}>{busy === b.id ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" aria-hidden />} تأیید و پیامک</Button>}
                    {live && <Button size="sm" variant="outline" disabled={busy === b.id} onClick={() => void openMove(b)}><CalendarClock data-icon="inline-start" aria-hidden /> جابه‌جایی</Button>}
                    {b.status === 'confirmed' && <Button size="sm" variant="outline" disabled={busy === b.id} onClick={() => void patch(b, { status: 'done' }, 'برگزار شد ثبت شد')}><Check data-icon="inline-start" aria-hidden /> برگزار شد</Button>}
                    {b.status === 'confirmed' && <Button size="sm" variant="outline" disabled={busy === b.id} onClick={() => void patch(b, { status: 'no_show' }, 'عدم حضور ثبت شد')}><UserX data-icon="inline-start" aria-hidden /> حضور نیافت</Button>}
                    {live && <Button size="sm" variant="ghost" className="text-error" disabled={busy === b.id} onClick={() => void patch(b, { status: 'cancelled' }, 'لغو شد و پیامک رفت')}><CircleSlash data-icon="inline-start" aria-hidden /> لغو</Button>}
                    <Button size="sm" variant="ghost" onClick={() => setNoteFor({ b, text: b.adminNote ?? '' })}>یادداشت</Button>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      <Dialog open={Boolean(move)} onOpenChange={(o) => !o && setMove(null)}>
        <DialogContent dir="rtl" className="max-w-md gap-4">
          <DialogTitle>جابه‌جایی مشاوره</DialogTitle>
          <DialogDescription>{move && `${move.b.name} · الان ${jalaliDay(move.b.date)} ساعت ${toFa(move.b.time)}. مشتری پیامک تأیید زمان تازه را می‌گیرد.`}</DialogDescription>
          {!move?.slots ? <Skeleton className="h-32" /> : move.slots.days.length === 0 ? <p className="text-label text-text-secondary">زمان خالی نیست.</p> : (
            <>
              <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
                {move.slots.days.map((d) => (
                  <button key={d.date} type="button" onClick={() => setMove({ ...move, date: d.date })} className={cn('flex min-h-14 min-w-20 shrink-0 flex-col items-center justify-center rounded-lg border px-3 text-caption', move.date === d.date ? 'border-brand-green bg-brand-green text-white' : 'border-border-default bg-surface')}>
                    <span className="font-bold">{dayLabel(d.date).weekday}</span><span>{dayLabel(d.date).short}</span>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {(move.slots.days.find((d) => d.date === move.date)?.times ?? []).map((t) => (
                  <Button key={t} variant="outline" disabled={busy === move.b.id} onClick={async () => { if (move.date && (await patch(move.b, { date: move.date, time: t }, 'جابه‌جا شد'))) setMove(null) }}>{toFa(t)}</Button>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(noteFor)} onOpenChange={(o) => !o && setNoteFor(null)}>
        <DialogContent dir="rtl" className="max-w-md gap-4">
          <DialogTitle>یادداشت داخلی</DialogTitle>
          <DialogDescription>فقط تیم می‌بیند؛ به مشتری نمایش داده یا پیامک نمی‌شود.</DialogDescription>
          <Textarea value={noteFor?.text ?? ''} maxLength={600} rows={4} onChange={(e) => noteFor && setNoteFor({ ...noteFor, text: e.target.value })} aria-label="یادداشت" />
          <Button disabled={!noteFor || busy === noteFor.b.id} onClick={async () => { if (noteFor && (await patch(noteFor.b, { adminNote: noteFor.text }, 'یادداشت ذخیره شد'))) setNoteFor(null) }}>ذخیره</Button>
        </DialogContent>
      </Dialog>
    </AdminPage>
  )
}
