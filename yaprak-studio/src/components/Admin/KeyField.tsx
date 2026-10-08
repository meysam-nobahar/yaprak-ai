import { KeyRound } from 'lucide-react'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { KeyState } from '@/services/adminSettings.service'

/** Secret input: shows only the last characters of the saved key, never the key itself. */
export function KeyField({ id, label, state, value, onChange }: { id: string; label: string; state: KeyState; value: string; onChange: (v: string) => void }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="relative">
        <KeyRound className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-text-muted" aria-hidden />
        <Input id={id} dir="ltr" type="password" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} placeholder={state.configured ? `${state.hint} — برای تغییر، کلید جدید را وارد کنید` : 'کلید API را وارد کنید'} className="ps-10 text-start" />
      </div>
      <FieldDescription>
        {state.configured ? `کلید فعلی از ${state.source === 'admin' ? 'همین پنل' : 'تنظیمات سرور'} آمده است. کلید در سرور ذخیره می‌شود و دوباره نمایش داده نمی‌شود.` : 'هنوز کلیدی تنظیم نشده است.'}
      </FieldDescription>
    </Field>
  )
}
