import type { ReactNode } from 'react'
import { Armchair, Baby, BedDouble, Check, PawPrint, Sofa, Tv, Wallet } from 'lucide-react'
import { ChoiceChips } from '@/components/Customer/ChoiceChips'
import { NumberInput } from '@/components/Customer/NumberInput'
import { SwitchRow } from '@/components/Customer/controls'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { countRefined, refineState, REFINE_KEYS, useProjectStore } from '@/store/project.store'
import type { RefineKey } from '@/store/project.store'
import { DISLIKE_HEX } from '@/lib/recommend'
import { popOnce } from '@/lib/motion'
import type { RoomProfile } from '@/types/models'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

const SOFA_USES = [
  { value: 'guests', label: 'پذیرایی مهمان', icon: Armchair },
  { value: 'tv', label: 'تماشای تلویزیون', icon: Tv },
  { value: 'rest', label: 'استراحت روزانه', icon: Sofa },
  { value: 'sleep', label: 'خواب مهمان', icon: BedDouble },
]

const COLOR_PREFS = [
  { value: 'light', label: 'روشن', dot: 'bg-surface-soft border border-border-default' },
  { value: 'dark', label: 'تیره', dot: 'bg-text-primary' },
  { value: 'neutral', label: 'خنثی', dot: 'bg-border-default' },
  { value: 'warm', label: 'گرم', dot: 'bg-brand-sage' },
]

const DISLIKES: { value: string; label: string }[] = [
  { value: 'olive', label: 'زیتونی' },
  { value: 'sand', label: 'شنی' },
  { value: 'taupe', label: 'طوسی-قهوه‌ای' },
  { value: 'brown', label: 'قهوه‌ای' },
  { value: 'terracotta', label: 'سفالی' },
  { value: 'rose', label: 'صورتی' },
  { value: 'mustard', label: 'خردلی' },
]

export const BUDGETS: { value: NonNullable<RoomProfile['budget']>; label: string }[] = [
  { value: 'under-30', label: 'تا ۳۰ میلیون' },
  { value: '30-60', label: '۳۰ تا ۶۰ میلیون' },
  { value: '60-100', label: '۶۰ تا ۱۰۰ میلیون' },
  { value: 'over-100', label: 'بیش از ۱۰۰ میلیون' },
  { value: 'unsure', label: 'هنوز نمی‌دانم' },
]

export const REPLACES: { value: NonNullable<RoomProfile['replacesOld']>; label: string }[] = [
  { value: 'replace', label: 'جای مبل فعلی' },
  { value: 'keep', label: 'کنار مبل فعلی' },
  { value: 'new-space', label: 'فضای جدید' },
]

const SECTION_LABEL: Record<RefineKey, string> = {
  household: 'خانواده', uses: 'کاربرد', colors: 'رنگ', room: 'اندازه', budget: 'بودجه', replaces: 'جایگزینی',
}

/** One question block; the tick shows whether the customer has answered it. */
function Block({ done, title, hint, children }: { done: boolean; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-b border-border-soft py-5 last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-body-lg font-bold">{title}</h3>
          {hint && <p className="text-caption text-text-muted">{hint}</p>}
        </div>
        <span aria-label={done ? 'پاسخ داده شد' : 'بدون پاسخ'} className={cn('flex size-6 shrink-0 items-center justify-center rounded-full', done ? 'bg-brand-green text-white' : 'border border-border-default')}>
          {done && <Check className="size-3.5" aria-hidden />}
        </span>
      </div>
      {children}
    </section>
  )
}

interface ProfileRefineProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * The questions that are not needed for a first preview. Every answer is saved the moment it is given,
 * so the suggestions behind the sheet change while the customer answers.
 */
export function ProfileRefine({ open, onOpenChange }: ProfileRefineProps) {
  const profile = useProjectStore((s) => s.profile)
  const patch = useProjectStore((s) => s.patchProfile)
  const state = refineState(profile)
  const done = countRefined(profile)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" dir="rtl" lang="fa" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-md">
        <SheetHeader className="gap-3 border-b border-border-soft p-5 pe-14">
          <SheetTitle className="text-h3">پیشنهاد را شخصی‌تر کنیم</SheetTitle>
          <SheetDescription>هر پاسخ همان لحظه ذخیره می‌شود و پیشنهادها را دقیق‌تر می‌کند. می‌توانید هر سؤال را رد کنید.</SheetDescription>
          <div className="flex flex-col gap-2" aria-live="polite">
            <div className="flex justify-between text-caption text-text-muted">
              <span>{toFa(done)} از {toFa(REFINE_KEYS.length)} پاسخ</span>
              <span>{REFINE_KEYS.filter((k) => !state[k]).map((k) => SECTION_LABEL[k]).slice(0, 2).join('، ')}{done < REFINE_KEYS.length ? ' مانده' : ''}</span>
            </div>
            <div className="h-1 rounded-full bg-border-soft" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={REFINE_KEYS.length}>
              <div className="h-1 rounded-full bg-brand-green-secondary transition-[width] duration-500" style={{ width: `${(done / REFINE_KEYS.length) * 100}%` }} />
            </div>
          </div>
        </SheetHeader>

        <div className="flex flex-col px-5">
          <Block done={state.household} title="چه کسانی از مبل استفاده می‌کنند؟" hint="پارچهٔ مناسب را بر این اساس انتخاب می‌کنیم.">
            <div className="grid gap-3">
              <SwitchRow label="حیوان خانگی دارم" description="پارچهٔ مقاوم در برابر چنگ پیشنهاد می‌شود." icon={PawPrint} checked={profile.hasPet} onChange={(hasPet) => patch({ hasPet, householdAnswered: true })} />
              <SwitchRow label="کودک دارم" description="پارچهٔ ضدلک پیشنهاد می‌شود." icon={Baby} checked={profile.hasChild} onChange={(hasChild) => patch({ hasChild, householdAnswered: true })} />
              {!state.household && (
                <button type="button" onClick={() => patch({ householdAnswered: true })} className="w-fit cursor-pointer text-label font-semibold text-brand-green underline-offset-4 hover:underline">
                  هیچ‌کدام
                </button>
              )}
            </div>
          </Block>

          <Block done={state.uses} title="مبل بیشتر برای چه کاری است؟" hint="می‌توانید چند مورد انتخاب کنید.">
            <ChoiceChips mode="multiple" label="کاربرد مبل" grid={2} value={profile.sofaUses} onChange={(sofaUses) => patch({ sofaUses })} options={SOFA_USES} />
          </Block>

          <Block done={state.colors} title="به کدام رنگ‌ها علاقه دارید؟">
            <ChoiceChips
              mode="multiple"
              label="رنگ‌های مورد علاقه"
              size="default"
              grid={2}
              value={profile.colorPreferences}
              onChange={(colorPreferences) => patch({ colorPreferences })}
              options={COLOR_PREFS.map((c) => ({ value: c.value, label: c.label, adornment: <span className={cn('size-4 rounded-full', c.dot)} aria-hidden /> }))}
            />
            <Field>
              <FieldLabel>رنگ‌هایی که دوست ندارید</FieldLabel>
              <FieldDescription>این رنگ‌ها را در پیشنهاد پارچه نمی‌آوریم.</FieldDescription>
              <div className="flex flex-wrap gap-3 pt-1">
                {DISLIKES.map((s) => {
                  const on = profile.dislikedColors.includes(s.value)
                  return (
                    <button
                      key={s.value}
                      type="button"
                      title={s.label}
                      aria-label={`دوست ندارم: ${s.label}`}
                      aria-pressed={on}
                      onClick={(e) => {
                        patch({ dislikedColors: on ? profile.dislikedColors.filter((c) => c !== s.value) : [...profile.dislikedColors, s.value] })
                        popOnce(e.currentTarget)
                      }}
                      className={cn('size-11 cursor-pointer rounded-full border-2 transition-shadow', on ? 'border-error ring-2 ring-error/30' : 'border-surface shadow-xs')}
                      style={{ backgroundColor: DISLIKE_HEX[s.value] }}
                    />
                  )
                })}
              </div>
            </Field>
          </Block>

          <Block done={state.room} title="اندازهٔ اتاق" hint="اختیاری؛ برای انتخاب اندازهٔ مبل به کار می‌آید.">
            <div className="grid grid-cols-2 gap-4">
              <NumberInput label="طول (متر)" value={profile.dimensions.length} onChange={(length) => patch({ dimensions: { ...profile.dimensions, length } })} />
              <NumberInput label="عرض (متر)" value={profile.dimensions.width} onChange={(width) => patch({ dimensions: { ...profile.dimensions, width } })} />
            </div>
          </Block>

          <Block done={state.budget} title="بودجهٔ تقریبی شما" hint="فقط برای پیشنهاد بهتر؛ با کسی به اشتراک گذاشته نمی‌شود.">
            <ChoiceChips mode="single" label="بودجه" size="default" grid={2} value={profile.budget ?? ('' as never)} onChange={(budget) => patch({ budget })} options={BUDGETS.map((b) => ({ ...b, icon: Wallet }))} />
          </Block>

          <Block done={state.replaces} title="مبل جدید برای کجاست؟">
            <ChoiceChips mode="single" label="جایگزینی" size="default" grid={3} value={profile.replacesOld ?? ('' as never)} onChange={(replacesOld) => patch({ replacesOld })} options={REPLACES} />
          </Block>
        </div>
      </SheetContent>
    </Sheet>
  )
}
