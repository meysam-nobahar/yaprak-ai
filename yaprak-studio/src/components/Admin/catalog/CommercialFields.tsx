import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { moneyText, readMoney, toRial, toToman } from '@/lib/quote'
import type { Commercial } from '@/types/models'
import { toEn } from '@/utils/format'

export const STOCK_LABEL: Record<NonNullable<Commercial['stock']>, string> = { 'in-stock': 'موجود', limited: 'موجودی کم', out: 'ناموجود', order: 'سفارشی (ساخت بعد از سفارش)' }
const NONE = '__none__'

/** What the team knows about selling an item. Shown only in the panel; customers never see it. Money is typed in toman. */
export function CommercialFields({ value, onChange, priceLabel, priceHint }: { value: Commercial; onChange: (next: Commercial) => void; priceLabel: string; priceHint: string }) {
  const set = (patch: Partial<Commercial>) => {
    const next = { ...value, ...patch }
    for (const k of Object.keys(next) as (keyof Commercial)[]) if (next[k] === undefined || next[k] === '') delete next[k]
    onChange(next)
  }
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border-soft bg-surface-soft p-4" aria-label="اطلاعات تجاری">
      <div className="flex flex-col gap-1">
        <h3 className="text-body font-bold">اطلاعات تجاری <span className="text-caption font-normal text-text-muted">(فقط تیم می‌بیند)</span></h3>
        <p className="text-caption text-text-muted max-sm:hidden">در ساخت پیش‌فاکتور خودکار پر می‌شود؛ به مشتری نشان داده نمی‌شود.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="cm-price">{priceLabel} (تومان)</FieldLabel>
          <Input id="cm-price" dir="ltr" inputMode="numeric" value={value.price ? moneyText(toToman(value.price)) : ''} onChange={(e) => set({ price: readMoney(e.target.value) > 0 ? toRial(readMoney(e.target.value)) : undefined })} className="h-11 text-start" placeholder="0" />
          <FieldDescription className="max-sm:hidden">{priceHint}</FieldDescription>
        </Field>
        <Field>
          <FieldLabel>موجودی</FieldLabel>
          <Select value={value.stock ?? NONE} onValueChange={(v) => set({ stock: v === NONE ? undefined : (v as Commercial['stock']) })} dir="rtl">
            <SelectTrigger className="h-11 w-full"><SelectValue /></SelectTrigger>
            <SelectContent dir="rtl">
              <SelectItem value={NONE}>مشخص نشده</SelectItem>
              {Object.entries(STOCK_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="cm-lead">زمان تحویل / تأمین (روز)</FieldLabel>
          <Input id="cm-lead" dir="ltr" inputMode="numeric" value={value.leadTimeDays === undefined ? '' : String(value.leadTimeDays)} onChange={(e) => { const t = toEn(e.target.value).replace(/[^\d]/g, ''); set({ leadTimeDays: t === '' ? undefined : Math.min(365, Number(t)) }) }} className="h-11 text-start" />
        </Field>
        <Field>
          <FieldLabel htmlFor="cm-sup">تأمین‌کننده</FieldLabel>
          <Input id="cm-sup" value={value.supplier ?? ''} onChange={(e) => set({ supplier: e.target.value })} className="h-11" maxLength={80} />
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="cm-note">یادداشت داخلی</FieldLabel>
          <Input id="cm-note" value={value.note ?? ''} onChange={(e) => set({ note: e.target.value })} className="h-11" maxLength={200} />
        </Field>
      </div>
    </section>
  )
}
