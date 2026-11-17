import { useState } from 'react'
import { Headset, Store, Truck } from 'lucide-react'
import { ChoiceChips, Segmented } from '@/components/Customer/ChoiceChips'
import { REPLACES } from '@/components/Customer/ProfileRefine'
import { NumberInput } from '@/components/Customer/NumberInput'
import { SwitchRow } from '@/components/Customer/controls'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useProjectStore } from '@/store/project.store'
import type { ProfileDraft } from '@/types/journey'
import { toEn, toFa } from '@/utils/format'

const FULFILMENT = [
  { value: 'branch', label: 'از شعبه می‌بینم', icon: Store },
  { value: 'ship', label: 'ارسال به خانه', icon: Truck },
  { value: 'undecided', label: 'هنوز نمی‌دانم' },
] as const

/** What the team needs to answer well; written as plain Persian lines for the private note on the ticket. */
export function orderBrief(p: ProfileDraft, extra: { sofa?: string; fabric?: string }): string {
  const lines: string[] = []
  if (extra.sofa) lines.push(`مبل: ${extra.sofa}${extra.fabric ? ` با پارچهٔ ${extra.fabric}` : ''}`)
  const replaces = REPLACES.find((r) => r.value === p.replacesOld)?.label
  if (replaces) lines.push(`مبل جدید: ${replaces}`)
  const f = FULFILMENT.find((x) => x.value === p.fulfilment)?.label
  if (f) lines.push(`دریافت: ${f}`)
  if (p.fastDeliveryNeeded) lines.push('تحویل فوری لازم دارد')
  if (!p.hasElevator) lines.push('آسانسور ندارد')
  else if (p.elevatorDims && p.elevatorDims.width > 0) lines.push(`کابین آسانسور: ${toFa(p.elevatorDims.width)} × ${toFa(p.elevatorDims.depth)} سانتی‌متر، ارتفاع در ${toFa(p.elevatorDims.height)}`)
  if (p.hasPet) lines.push('حیوان خانگی دارد')
  if (p.hasChild) lines.push('کودک دارد')
  return lines.join('\n')
}

interface OrderDetailsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  busy: boolean
  sofa?: string
  fabric?: string
  /** Not signed in: nobody can write back, so a mobile number is asked for. */
  guest?: boolean
  onSubmit: (brief: string) => void
}

/**
 * Shown when the customer asks for a designer: the delivery questions (lift, door, urgency, branch) are
 * asked here, once the customer is close to buying, instead of at the start of the journey.
 */
export function OrderDetailsDialog({ open, onOpenChange, busy, sofa, fabric, guest, onSubmit }: OrderDetailsDialogProps) {
  const [mobile, setMobile] = useState('')
  const [mobileError, setMobileError] = useState(false)
  const profile = useProjectStore((s) => s.profile)
  const patch = useProjectStore((s) => s.patchProfile)
  const [asked] = useState(() => ({ replaces: !profile.replacesOld }))
  const [more, setMore] = useState(false)
  const elevator = profile.elevatorDims ?? { width: 0, depth: 0, height: 0 }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" lang="fa" className="max-h-[92dvh] gap-5 overflow-y-auto sm:max-w-lg">
        <DialogHeader className="text-start">
          <DialogTitle className="text-h3">گفتگو با کارشناس یاپراک</DialogTitle>
          <DialogDescription>{guest ? 'شمارهٔ موبایلتان را بنویسید تا کارشناس با شما تماس بگیرد.' : 'کارشناس چیدمان شما را می‌بیند و جواب می‌دهد.'}</DialogDescription>
        </DialogHeader>

        {guest && (
          <Field data-invalid={mobileError}>
            <FieldLabel htmlFor="consult-mobile">شمارهٔ موبایل</FieldLabel>
            <Input id="consult-mobile" dir="ltr" inputMode="tel" autoComplete="tel" placeholder="۰۹۱۲۱۲۳۴۵۶۷" value={mobile} onChange={(e) => { setMobile(e.target.value); setMobileError(false) }} aria-invalid={mobileError} className="h-12 text-start" />
            {mobileError && <FieldError>شمارهٔ موبایل را درست بنویسید؛ مثلاً ۰۹۱۲۱۲۳۴۵۶۷.</FieldError>}
          </Field>
        )}

        <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="press flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl bg-surface-soft px-4 text-start text-label font-semibold">
          <span>جزئیات بیشتر <span className="font-normal text-text-muted">(اختیاری)</span></span>
          <span aria-hidden className="text-text-muted">{more ? '−' : '+'}</span>
        </button>
        {more && (
          <div className="flex flex-col gap-5">
            <Field>
              <FieldLabel>چطور می‌خواهید مبل را ببینید؟</FieldLabel>
              <ChoiceChips mode="single" label="نحوهٔ دریافت" size="default" grid={3} value={profile.fulfilment ?? ('' as never)} onChange={(fulfilment) => patch({ fulfilment })} options={FULFILMENT.map((f) => ({ ...f }))} />
            </Field>

            <div className="flex flex-col gap-4 rounded-lg border border-border-soft p-4">
              <Field>
                <FieldLabel>آسانسور</FieldLabel>
                <Segmented
                  label="آسانسور"
                  value={profile.hasElevator ? 'yes' : 'no'}
                  options={[{ value: 'yes', label: 'دارد' }, { value: 'no', label: 'ندارد' }]}
                  onChange={(v) => patch({ hasElevator: v === 'yes', elevatorDims: v === 'yes' ? elevator : undefined })}
                />
              </Field>
              {profile.hasElevator && (
                <div className="grid grid-cols-3 gap-3">
                  <NumberInput label="عرض کابین (سانتی‌متر)" value={elevator.width} onChange={(width) => patch({ elevatorDims: { ...elevator, width } })} />
                  <NumberInput label="عمق کابین (سانتی‌متر)" value={elevator.depth} onChange={(depth) => patch({ elevatorDims: { ...elevator, depth } })} />
                  <NumberInput label="ارتفاع در (سانتی‌متر)" value={elevator.height} onChange={(height) => patch({ elevatorDims: { ...elevator, height } })} />
                </div>
              )}
              <SwitchRow label="تحویل فوری لازم است" description="مدل‌های آمادهٔ تحویل را اولویت می‌دهیم." checked={profile.fastDeliveryNeeded} onChange={(fastDeliveryNeeded) => patch({ fastDeliveryNeeded })} />
            </div>

            {asked.replaces && (
              <Field>
                <FieldLabel>مبل جدید برای کجاست؟</FieldLabel>
                <ChoiceChips mode="single" label="جایگزینی" size="default" grid={3} value={profile.replacesOld ?? ('' as never)} onChange={(replacesOld) => patch({ replacesOld })} options={REPLACES} />
              </Field>
            )}

          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-start">
          <Button size="lg" disabled={busy} onClick={() => {
            const digits = toEn(mobile).replace(/\D/g, '')
            if (guest && !/^09\d{9}$/.test(digits)) return setMobileError(true)
            const brief = orderBrief(profile, { sofa, fabric })
            onSubmit(guest ? `شمارهٔ تماس: ${digits}\n${brief}`.trim() : brief)
          }}>
            <Headset aria-hidden /> {busy ? 'در حال ثبت…' : 'درخواست مشاوره'}
          </Button>
          <Button variant="ghost" size="lg" disabled={busy} onClick={() => onOpenChange(false)}>بعداً</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
