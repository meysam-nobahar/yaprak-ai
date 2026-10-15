import { useEffect, useState } from 'react'
import { Save, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { adminSettingsService } from '@/services/adminSettings.service'
import type { OpsSettings } from '@/services/adminSettings.service'
import { crmService } from '@/services/crm.service'
import { toEn, toFa } from '@/utils/format'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-16 cursor-pointer items-center justify-between gap-4 rounded-sm border border-border-soft px-4 py-3">
      <span className="flex flex-col gap-0.5"><span className="text-body font-semibold">{label}</span><span className="text-caption text-text-muted">{hint}</span></span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  )
}

/** Answer-time targets, who gets new work, and the catalog quality bar. */
export function OpsSettingsCard() {
  const [ops, setOps] = useState<OpsSettings | null>(null)
  const [saving, setSaving] = useState(false)
  const [assigning, setAssigning] = useState(false)

  useEffect(() => {
    adminSettingsService.load().then((s) => s && setOps(s.ops)).catch(() => undefined)
  }, [])

  if (!ops) return <Skeleton className="h-96 rounded-xl" />

  const set = <K extends keyof OpsSettings>(k: K, v: OpsSettings[K]) => setOps({ ...ops, [k]: v })
  const num = (s: string) => Math.max(0, Math.round(Number(toEn(s).replace(/[^\d]/g, '')) || 0))

  const save = async () => {
    setSaving(true)
    try {
      const next = await adminSettingsService.save({ ops })
      setOps(next.ops)
      toast.success('تنظیمات عملیات ذخیره شد')
    } catch (e) {
      toast.error('ذخیره نشد', { description: errorText(e) })
    } finally {
      setSaving(false)
    }
  }

  const assignUnowned = async () => {
    setAssigning(true)
    try {
      const r = await crmService.assignUnowned()
      toast.success(r.assigned ? `${toFa(r.assigned)} مشتری بین تیم تقسیم شد` : 'مشتری بدون مسئولی نبود')
    } catch (e) {
      toast.error('تقسیم نشد', { description: errorText(e) })
    } finally {
      setAssigning(false)
    }
  }

  return (
    <Card data-anim="block" className="max-w-3xl">
      <CardHeader className="px-6">
        <CardTitle>پاسخ‌گویی و تقسیم کار</CardTitle>
        <CardDescription>مشتری‌ای که کارشناس خواسته نباید بی‌صدا منتظر بماند. اینجا مهلت پاسخ و تقسیم خودکار کار را تعیین می‌کنید.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5 px-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="ops-sla">مهلت پاسخ (دقیقه)</FieldLabel>
            <Input id="ops-sla" dir="ltr" inputMode="numeric" value={String(ops.slaMinutes)} onChange={(e) => set('slaMinutes', num(e.target.value))} className="h-12 text-start" />
            <FieldDescription>بعد از این زمان گفتگو «دیر شده» می‌شود و در فهرست و اعلان‌ها قرمز دیده می‌شود.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="ops-crit">حد بحرانی (دقیقه)</FieldLabel>
            <Input id="ops-crit" dir="ltr" inputMode="numeric" value={String(ops.slaCriticalMinutes)} onChange={(e) => set('slaCriticalMinutes', num(e.target.value))} className="h-12 text-start" />
            <FieldDescription>باید از مهلت پاسخ بیشتر باشد؛ اعلان تازه‌ای برای مدیر می‌سازد.</FieldDescription>
          </Field>
        </div>

        <Field className="max-w-xs">
          <FieldLabel htmlFor="ops-ret">نگهداری عکس بازدیدکننده‌های ثبت‌نام‌نکرده (روز)</FieldLabel>
          <Input id="ops-ret" dir="ltr" inputMode="numeric" value={String(ops.guestRetentionDays)} onChange={(e) => set('guestRetentionDays', num(e.target.value))} className="h-12 text-start" />
          <FieldDescription>بعد از این مدت، عکس اتاق و پیش‌نمایش‌های آن‌ها خودکار پاک می‌شود (۰ = همیشه نگه داشته شود). همین عدد در متن حریم خصوصی می‌آید.</FieldDescription>
        </Field>

        <Toggle label="فقط ساعت کاری حساب شود" hint="ساعت و روزهای کاری در «دستیار پاسخگو» تعیین می‌شود. شب و تعطیلی از زمان انتظار کم می‌شود." checked={ops.slaWorkingHoursOnly} onChange={(v) => set('slaWorkingHoursOnly', v)} />
        <Toggle label="گفتگوی تحویل‌شده فوراً مسئول بگیرد" hint="به کم‌کارترین عضو فعال تیم داده می‌شود تا هیچ مشتری بدون مسئول منتظر نماند." checked={ops.autoAssignHandoffs} onChange={(v) => set('autoAssignHandoffs', v)} />
        <Toggle label="مشتری تازه ثبت‌نام‌شده مسئول بگیرد" hint="به‌صورت خودکار بین اعضای فعال تیم تقسیم می‌شود." checked={ops.autoAssignCustomers} onChange={(v) => set('autoAssignCustomers', v)} />
        <Toggle label="فقط کاتالوگِ کامل به مشتری نشان داده شود" hint="محصول بدون عکس و پارچه بدون عکس بافت دیده نمی‌شود، چون هوش مصنوعی بدون آن‌ها وفادار نیست. (اگر هیچ مورد کاملی نباشد، همه نشان داده می‌شوند.)" checked={ops.requireCompleteCatalog} onChange={(v) => set('requireCompleteCatalog', v)} />

        <div className="flex flex-wrap gap-3">
          <Button size="lg" onClick={() => void save()} disabled={saving}>{saving ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره</Button>
          <Button size="lg" variant="outline" onClick={() => void assignUnowned()} disabled={assigning}>{assigning ? <Spinner data-icon="inline-start" /> : <Users data-icon="inline-start" aria-hidden />} تقسیم مشتریان بدون مسئول</Button>
        </div>
      </CardContent>
    </Card>
  )
}
