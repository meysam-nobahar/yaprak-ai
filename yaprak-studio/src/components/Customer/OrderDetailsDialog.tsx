import { useState } from 'react'
import { Headset, Store, Truck } from 'lucide-react'
import { ChoiceChips, Segmented } from '@/components/Customer/ChoiceChips'
import { BUDGETS, REPLACES } from '@/components/Customer/ProfileRefine'
import { NumberInput } from '@/components/Customer/NumberInput'
import { SwitchRow } from '@/components/Customer/controls'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { useProjectStore } from '@/store/project.store'
import type { ProfileDraft } from '@/types/journey'
import { toFa } from '@/utils/format'

const FULFILMENT = [
  { value: 'branch', label: 'از شعبه می‌بینم', icon: Store },
  { value: 'ship', label: 'ارسال به خانه', icon: Truck },
  { value: 'undecided', label: 'هنوز نمی‌دانم' },
] as const

/** What the team needs to answer well; written as plain Persian lines for the private note on the ticket. */
export function orderBrief(p: ProfileDraft, extra: { sofa?: string; fabric?: string }): string {
  const lines: string[] = []
  if (extra.sofa) lines.push(`مبل: ${extra.sofa}${extra.fabric ? ` با پارچهٔ ${extra.fabric}` : ''}`)
  const budget = BUDGETS.find((b) => b.value === p.budget)?.label
  if (budget) lines.push(`بودجه: ${budget}`)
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
  onSubmit: (brief: string) => void
}

/**
 * Shown when the customer asks for a designer: the delivery questions (lift, door, urgency, branch) are
 * asked here, once the customer is close to buying, instead of at the start of the journey.
 */
export function OrderDetailsDialog({ open, onOpenChange, busy, sofa, fabric, onSubmit }: OrderDetailsDialogProps) {
  const profile = useProjectStore((s) => s.profile)
  const patch = useProjectStore((s) => s.patchProfile)
  const [asked] = useState(() => ({ budget: !profile.budget, replaces: !profile.replacesOld }))
  const elevator = profile.elevatorDims ?? { width: 0, depth: 0, height: 0 }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" lang="fa" className="max-h-[92dvh] gap-5 overflow-y-auto sm:max-w-lg">
        <DialogHeader className="text-start">
          <DialogTitle className="text-h3">چند نکته برای مشاور</DialogTitle>
          <DialogDescription>همه‌اش اختیاری است؛ هرچه بیشتر بگویید، مشاور دقیق‌تر جواب می‌دهد و لازم نیست دوباره بپرسد.</DialogDescription>
        </DialogHeader>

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
              <NumberInput label="عرض کابین (cm)" value={elevator.width} onChange={(width) => patch({ elevatorDims: { ...elevator, width } })} />
              <NumberInput label="عمق کابین (cm)" value={elevator.depth} onChange={(depth) => patch({ elevatorDims: { ...elevator, depth } })} />
              <NumberInput label="ارتفاع در (cm)" value={elevator.height} onChange={(height) => patch({ elevatorDims: { ...elevator, height } })} />
            </div>
          )}
          <SwitchRow label="تحویل فوری لازم است" description="مدل‌های آمادهٔ تحویل را اولویت می‌دهیم." checked={profile.fastDeliveryNeeded} onChange={(fastDeliveryNeeded) => patch({ fastDeliveryNeeded })} />
        </div>

        {asked.budget && (
          <Field>
            <FieldLabel>بودجهٔ تقریبی</FieldLabel>
            <ChoiceChips mode="single" label="بودجه" size="default" grid={2} value={profile.budget ?? ('' as never)} onChange={(budget) => patch({ budget })} options={BUDGETS} />
          </Field>
        )}
        {asked.replaces && (
          <Field>
            <FieldLabel>مبل جدید برای کجاست؟</FieldLabel>
            <ChoiceChips mode="single" label="جایگزینی" size="default" grid={3} value={profile.replacesOld ?? ('' as never)} onChange={(replacesOld) => patch({ replacesOld })} options={REPLACES} />
          </Field>
        )}

        <DialogFooter className="gap-2 sm:justify-start">
          <Button size="lg" disabled={busy} onClick={() => onSubmit(orderBrief(profile, { sofa, fabric }))}>
            <Headset aria-hidden /> {busy ? 'در حال ثبت…' : 'درخواست مشاوره'}
          </Button>
          <Button variant="ghost" size="lg" disabled={busy} onClick={() => onOpenChange(false)}>بعداً</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
