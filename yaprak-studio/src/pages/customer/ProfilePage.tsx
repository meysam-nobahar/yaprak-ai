import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Armchair, ArrowLeft, ArrowRight, Baby, BedDouble, Briefcase, Eye, LayoutGrid, ListChecks, Lightbulb,
  PawPrint, Ruler, Sofa, Sun, Tv, UtensilsCrossed,
} from 'lucide-react'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { PageHeading } from '@/components/Layout/PageHeading'
import { FormSection } from '@/components/Customer/FormSection'
import { ChoiceChips, Segmented } from '@/components/Customer/ChoiceChips'
import { NumberInput } from '@/components/Customer/NumberInput'
import { QuantityStepper, SwitchRow } from '@/components/Customer/controls'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { ANSWER_TOTAL, countAnswers, useProjectStore } from '@/store/project.store'
import { popOnce, tweenWidth } from '@/lib/motion'
import type { RoomProfile } from '@/types/models'
import type { RoomType, StyleKey } from '@/types/journey'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

const ROOM_TYPES: { value: RoomType; label: string; icon: typeof Sofa }[] = [
  { value: 'living-room', label: 'اتاق نشیمن', icon: Sofa },
  { value: 'dining-room', label: 'پذیرایی', icon: UtensilsCrossed },
  { value: 'bedroom', label: 'اتاق خواب', icon: BedDouble },
  { value: 'office', label: 'دفتر کار', icon: Briefcase },
]

const LIGHT_LEVELS: { value: RoomProfile['naturalLight']; label: string }[] = [
  { value: 'low', label: 'کم' },
  { value: 'medium', label: 'متوسط' },
  { value: 'high', label: 'زیاد' },
]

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

const DISLIKE_SWATCHES = [
  { value: 'olive', label: 'زیتونی', hex: '#6B7A3A' },
  { value: 'sand', label: 'شنی', hex: '#D8CBBB' },
  { value: 'taupe', label: 'طوسی-قهوه‌ای', hex: '#8C7F76' },
  { value: 'brown', label: 'قهوه‌ای', hex: '#7A4A33' },
  { value: 'terracotta', label: 'سفالی', hex: '#B9533F' },
  { value: 'rose', label: 'صورتی', hex: '#C9A0AE' },
  { value: 'mustard', label: 'خردلی', hex: '#D6A63A' },
]

const STYLES: { value: StyleKey; label: string }[] = [
  { value: 'minimal', label: 'مینیمال' },
  { value: 'modern', label: 'مدرن' },
  { value: 'classic', label: 'کلاسیک' },
  { value: 'scandinavian', label: 'اسکاندیناوی' },
  { value: 'japandi', label: 'ژاپندی' },
  { value: 'rustic', label: 'روستیک' },
]

export function ProfilePage() {
  const navigate = useNavigate()
  const profile = useProjectStore((s) => s.profile)
  const patch = useProjectStore((s) => s.patchProfile)
  const photo = useProjectStore((s) => s.photo)
  const bar = useRef<HTMLDivElement>(null)

  const answered = countAnswers(profile)
  useEffect(() => tweenWidth(bar.current, (answered / ANSWER_TOTAL) * 100), [answered])

  const roomLabel = ROOM_TYPES.find((r) => r.value === profile.type)?.label ?? ''
  const lightLabel = LIGHT_LEVELS.find((l) => l.value === profile.naturalLight)?.label ?? ''
  const styleLabel = STYLES.find((s) => s.value === profile.stylePreference)?.label ?? ''
  const elevator = profile.elevatorDims ?? { width: 0, depth: 0, height: 0 }

  const summary = [
    { icon: Sofa, text: roomLabel },
    { icon: Sun, text: `نور ${lightLabel}` },
    { icon: LayoutGrid, text: `${toFa(profile.windows)} پنجره` },
    { icon: Ruler, text: `${toFa(profile.dimensions.length)} × ${toFa(profile.dimensions.width)} متر` },
    { icon: Armchair, text: styleLabel },
  ]

  const summaryList = (
    <div className="flex flex-col">
      {summary.map((r) => (
        <div key={r.text} className="flex items-center gap-3 border-b border-border-soft py-3 last:border-b-0">
          <r.icon className="size-[18px] shrink-0 text-text-secondary" aria-hidden />
          <span className="text-body font-semibold">{r.text}</span>
        </div>
      ))}
      <p className="mt-3 flex items-center gap-2 rounded-sm bg-surface-soft p-3 text-label text-text-secondary">
        <Lightbulb className="size-4 shrink-0 text-warning" aria-hidden /> این انتخاب‌ها با فضای اتاق شما هماهنگ است.
      </p>
    </div>
  )

  return (
    <CustomerShell step={2}>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-8">
        <div className="flex min-w-0 flex-col gap-6">
          <PageHeading
            eyebrow="مرحله‌ی ۲ از ۴"
            title="اتاق و سبک زندگی شما"
            description="چند پاسخ کوتاه بدهید تا پیشنهادها به اتاق شما بخورد."
            actions={
              <div className="flex w-full flex-col gap-2 sm:w-64">
                <div className="flex justify-between text-caption text-text-muted">
                  <span>پیشرفت پاسخ‌ها</span>
                  <span>{toFa(answered)} از {toFa(ANSWER_TOTAL)}</span>
                </div>
                <div className="h-1 rounded-full bg-border-soft" role="progressbar" aria-valuenow={answered} aria-valuemin={0} aria-valuemax={ANSWER_TOTAL} aria-label="پیشرفت پاسخ‌ها">
                  <div ref={bar} className="h-1 rounded-full bg-brand-green-secondary" style={{ width: `${(answered / ANSWER_TOTAL) * 100}%` }} />
                </div>
              </div>
            }
          />

          <FormSection title="اتاق شما" description="مبل برای کدام فضا و با چه ابعادی است؟">
            <Field>
              <FieldLabel>نوع فضا</FieldLabel>
              <ChoiceChips mode="single" label="نوع فضا" grid={2} value={profile.type} onChange={(type) => patch({ type })} options={ROOM_TYPES} />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <NumberInput label="طول اتاق (متر)" value={profile.dimensions.length} onChange={(length) => patch({ dimensions: { ...profile.dimensions, length } })} />
              <NumberInput label="عرض اتاق (متر)" value={profile.dimensions.width} onChange={(width) => patch({ dimensions: { ...profile.dimensions, width } })} />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <QuantityStepper label="تعداد پنجره" value={profile.windows} onChange={(windows) => patch({ windows })} />
              <Field>
                <FieldLabel>نور طبیعی اتاق</FieldLabel>
                <Segmented label="نور طبیعی اتاق" value={profile.naturalLight} options={LIGHT_LEVELS} onChange={(naturalLight) => patch({ naturalLight })} />
              </Field>
            </div>
          </FormSection>

          <FormSection title="ورود و تحویل" description="تا مطمئن شویم مبل از آسانسور و درِ خانه رد می‌شود.">
            <Field>
              <FieldLabel>آسانسور</FieldLabel>
              <Segmented
                label="آسانسور"
                value={profile.hasElevator ? 'yes' : 'no'}
                options={[{ value: 'yes', label: 'آسانسور دارد' }, { value: 'no', label: 'آسانسور ندارد' }]}
                onChange={(v) => patch({ hasElevator: v === 'yes', elevatorDims: v === 'yes' ? elevator : undefined })}
              />
            </Field>

            {profile.hasElevator && (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <NumberInput label="عرض کابین (سانتی‌متر)" value={elevator.width} onChange={(width) => patch({ elevatorDims: { ...elevator, width } })} />
                <NumberInput label="عمق کابین (سانتی‌متر)" value={elevator.depth} onChange={(depth) => patch({ elevatorDims: { ...elevator, depth } })} />
                <NumberInput className="col-span-2 sm:col-span-1" label="ارتفاع در (سانتی‌متر)" value={elevator.height} onChange={(height) => patch({ elevatorDims: { ...elevator, height } })} />
              </div>
            )}

            <SwitchRow label="تحویل فوری لازم است" description="مبل‌های آماده‌ی تحویل را اولویت می‌دهیم." checked={profile.fastDeliveryNeeded} onChange={(fastDeliveryNeeded) => patch({ fastDeliveryNeeded })} />
          </FormSection>

          <FormSection title="سبک زندگی" description="کاربرد مبل، اعضای خانه و سلیقه‌ی شما.">
            <Field>
              <FieldLabel>کاربرد مبل</FieldLabel>
              <FieldDescription>می‌توانید چند مورد انتخاب کنید.</FieldDescription>
              <ChoiceChips mode="multiple" label="کاربرد مبل" grid={2} value={profile.sofaUses} onChange={(sofaUses) => patch({ sofaUses })} options={SOFA_USES} />
            </Field>

            <div className="grid gap-3 md:grid-cols-2">
              <SwitchRow label="حیوان خانگی دارم" description="پارچه‌ی ضد خراش پیشنهاد می‌شود." icon={PawPrint} checked={profile.hasPet} onChange={(hasPet) => patch({ hasPet })} />
              <SwitchRow label="کودک دارم" description="پارچه‌ی ضد لک پیشنهاد می‌شود." icon={Baby} checked={profile.hasChild} onChange={(hasChild) => patch({ hasChild })} />
            </div>

            <Field>
              <FieldLabel>رنگ‌های مورد علاقه</FieldLabel>
              <ChoiceChips
                mode="multiple"
                label="رنگ‌های مورد علاقه"
                size="default"
                grid={2}
                value={profile.colorPreferences}
                onChange={(colorPreferences) => patch({ colorPreferences })}
                options={COLOR_PREFS.map((c) => ({ value: c.value, label: c.label, adornment: <span className={cn('size-4 rounded-full', c.dot)} aria-hidden /> }))}
              />
            </Field>

            <Field>
              <FieldLabel>رنگ‌هایی که دوست ندارم</FieldLabel>
              <div className="flex flex-wrap gap-3">
                {DISLIKE_SWATCHES.map((s) => {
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
                      className={cn('size-11 rounded-full border-2 transition-shadow', on ? 'border-error ring-2 ring-error/30' : 'border-surface shadow-xs')}
                      style={{ backgroundColor: s.hex }}
                    />
                  )
                })}
              </div>
            </Field>

            <Field>
              <FieldLabel>سبک مورد علاقه</FieldLabel>
              <ChoiceChips mode="single" label="سبک مورد علاقه" grid={2} value={profile.stylePreference} onChange={(stylePreference) => patch({ stylePreference })} options={STYLES} />
            </Field>
          </FormSection>
        </div>

        <aside data-anim="aside" className="flex flex-col gap-4 xl:sticky xl:top-4 xl:self-start">
          <div className="relative hidden overflow-hidden rounded-xl xl:block">
            <img src={photo?.url ?? '/images/room-studio.jpg'} alt="اتاق شما" className="h-64 w-full object-cover" />
            <span className="absolute start-3 top-3 inline-flex items-center gap-2 rounded-full bg-surface/90 px-4 py-2 text-label font-semibold">
              <Eye className="size-4" aria-hidden /> اتاق شما
            </span>
          </div>

          <Card className="hidden gap-1 xl:flex">
            <h2 className="px-5 pb-1 text-body-lg font-bold">خلاصه‌ی انتخاب شما</h2>
            <div className="px-5">{summaryList}</div>
          </Card>

          <ActionBar>
            <div className="flex items-center gap-2 xl:hidden">
              <Drawer>
                <DrawerTrigger asChild>
                  <Button variant="outline" size="lg" className="shrink-0" aria-label="مشاهده‌ی خلاصه‌ی انتخاب‌ها">
                    <ListChecks aria-hidden /> خلاصه
                  </Button>
                </DrawerTrigger>
                <DrawerContent dir="rtl" lang="fa">
                  <DrawerHeader>
                    <DrawerTitle>خلاصه‌ی انتخاب شما</DrawerTitle>
                    <DrawerDescription>{toFa(answered)} از {toFa(ANSWER_TOTAL)} پاسخ ثبت شده است.</DrawerDescription>
                  </DrawerHeader>
                  <div className="px-4 pb-8">{summaryList}</div>
                </DrawerContent>
              </Drawer>
              <Button size="lg" className="flex-1" onClick={() => navigate('/recommendations')}>
                انتخاب مبل <ArrowLeft aria-hidden />
              </Button>
            </div>
            <div className="hidden flex-col gap-3 xl:flex">
              <Button size="lg" className="w-full" onClick={() => navigate('/recommendations')}>
                مرحله‌ی بعد: انتخاب مبل <ArrowLeft aria-hidden />
              </Button>
              <Button variant="outline" size="lg" className="w-full" onClick={() => navigate('/start')}>
                <ArrowRight aria-hidden /> بازگشت
              </Button>
            </div>
          </ActionBar>
        </aside>
      </div>
    </CustomerShell>
  )
}
