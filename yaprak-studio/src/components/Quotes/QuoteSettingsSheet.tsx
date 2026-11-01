import { useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import { toast } from 'sonner'
import { ImageUploader } from '@/components/Admin/ImageUploader'
import { QuoteSheet } from '@/components/Quotes/QuoteSheet'
import { Segmented } from '@/components/Customer/ChoiceChips'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { computeTotals } from '@/lib/quotePricing'
import { quotesService } from '@/services/quotes.service'
import type { QuoteSettings, QuoteSheetData } from '@/types/quotes'
import { parseNumber, toEn } from '@/utils/format'

/** A made-up quote, only to show how the sheet will look with the current settings. */
const SAMPLE = (s: QuoteSettings): QuoteSheetData => {
  const lines = [
    { id: 'a', name: 'مبل نمونه سه‌نفره', sku: 'SF-0001', qty: 1, unitPrice: 1_200_000_000, fabric: { name: 'مخمل پسته‌ای', hex: '#B9C4A0', mode: 'per-meter' as const, pricePerMeter: 20_000_000, meters: 6 }, fabricAmount: 120_000_000, lineTotal: 1_320_000_000 },
    { id: 'b', name: 'پاف', qty: 2, unitPrice: 80_000_000, fabricAmount: 0, lineTotal: 160_000_000 },
  ]
  const vat = { enabled: s.defaults.vatEnabled, rate: s.defaults.vatRate }
  const discount = { enabled: true, type: 'percent' as const, value: 5 }
  const now = new Date()
  return {
    number: 'PF-1405-0000', customer: { name: 'نام مشتری', phone: '09120000000' }, status: 'draft', lines, discount, vat,
    totals: computeTotals(lines.map((l) => l.lineTotal), discount, vat),
    issuedAt: now.toISOString(), validUntil: new Date(now.getTime() + s.defaults.validDays * 86400000).toISOString(),
    delivery: { date: '1405/08/15', note: 'تحویل درب منزل' }, terms: s.defaults.terms,
  }
}

/** How the A5 sheet looks and the defaults new quotes start from. For admin and sales lead. */
export function QuoteSettingsSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [s, setS] = useState<QuoteSettings | null>(null)
  const [terms, setTerms] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    void quotesService.settings().then((x) => { setS(x); setTerms(x.defaults.terms.join('\n')) }).catch((e) => toast.error('تنظیمات دریافت نشد', { description: e instanceof Error ? e.message : undefined }))
  }, [open])

  const t = s?.template
  const patchT = (p: Partial<QuoteSettings['template']>) => setS((x) => (x ? { ...x, template: { ...x.template, ...p } } : x))
  const patchSeller = (p: Partial<QuoteSettings['template']['seller']>) => setS((x) => (x ? { ...x, template: { ...x.template, seller: { ...x.template.seller, ...p } } } : x))
  const patchD = (p: Partial<QuoteSettings['defaults']>) => setS((x) => (x ? { ...x, defaults: { ...x.defaults, ...p } } : x))

  const save = async () => {
    if (!s) return
    setSaving(true)
    try {
      const next: QuoteSettings = { ...s, defaults: { ...s.defaults, terms: terms.split('\n').map((x) => x.trim()).filter(Boolean) } }
      setS(await quotesService.saveSettings(next))
      toast.success('تنظیمات پیش‌فاکتور ذخیره شد')
    } catch (e) {
      toast.error('ذخیره نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" dir="rtl" lang="fa" className="w-full gap-0 sm:max-w-2xl xl:max-w-[min(1280px,96vw)]">
        <SheetHeader className="border-b border-border-soft px-6 py-5 text-start">
          <SheetTitle>تنظیمات پیش‌فاکتور</SheetTitle>
          <SheetDescription>ظاهر برگه‌ی A5 و مقدارهای پیش‌فرض پیش‌فاکتور تازه.</SheetDescription>
        </SheetHeader>

        <div className="grid min-h-0 flex-1 gap-6 overflow-y-auto px-6 py-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,590px)]">
          {s && t ? (
            <div className="flex min-w-0 flex-col gap-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field><FieldLabel htmlFor="qs-title">نام برند روی برگه</FieldLabel><Input id="qs-title" value={t.brand.title} onChange={(e) => patchT({ brand: { ...t.brand, title: e.target.value } })} className="h-11" /></Field>
                <Field><FieldLabel htmlFor="qs-sub">زیرعنوان</FieldLabel><Input id="qs-sub" value={t.brand.subtitle} onChange={(e) => patchT({ brand: { ...t.brand, subtitle: e.target.value } })} className="h-11" /></Field>
              </div>
              <ImageUploader label="لوگو (اختیاری)" value={t.brand.logo ? [t.brand.logo] : []} onChange={(urls) => patchT({ brand: { ...t.brand, logo: urls[0] } })} max={1} cover={false} />
              <Separator />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field><FieldLabel htmlFor="qs-sn">نام فروشنده</FieldLabel><Input id="qs-sn" value={t.seller.name} onChange={(e) => patchSeller({ name: e.target.value })} className="h-11" /></Field>
                <Field><FieldLabel htmlFor="qs-sp">تلفن</FieldLabel><Input id="qs-sp" dir="ltr" value={t.seller.phone} onChange={(e) => patchSeller({ phone: e.target.value })} className="h-11 text-start" /></Field>
                <Field className="sm:col-span-2"><FieldLabel htmlFor="qs-sa">نشانی کامل</FieldLabel><Input id="qs-sa" value={t.seller.address} onChange={(e) => patchSeller({ address: e.target.value })} className="h-11" /></Field>
                <Field><FieldLabel htmlFor="qs-ec">کد اقتصادی</FieldLabel><Input id="qs-ec" dir="ltr" value={t.seller.economicCode ?? ''} onChange={(e) => patchSeller({ economicCode: e.target.value || undefined })} className="h-11 text-start" /></Field>
                <Field><FieldLabel htmlFor="qs-ni">شناسهٔ ملی</FieldLabel><Input id="qs-ni" dir="ltr" value={t.seller.nationalId ?? ''} onChange={(e) => patchSeller({ nationalId: e.target.value || undefined })} className="h-11 text-start" /></Field>
                <Field><FieldLabel htmlFor="qs-rn">شمارهٔ ثبت</FieldLabel><Input id="qs-rn" dir="ltr" value={t.seller.registrationNo ?? ''} onChange={(e) => patchSeller({ registrationNo: e.target.value || undefined })} className="h-11 text-start" /></Field>
                <Field><FieldLabel htmlFor="qs-pc">کد پستی</FieldLabel><Input id="qs-pc" dir="ltr" value={t.seller.postalCode ?? ''} onChange={(e) => patchSeller({ postalCode: e.target.value || undefined })} className="h-11 text-start" /></Field>
              </div>
              <Separator />
              <Segmented label="جهت کاغذ" value={t.orientation} onChange={(orientation) => patchT({ orientation })} options={[{ value: 'portrait', label: 'عمودی A5' }, { value: 'landscape', label: 'افقی A5' }]} />
              {([['showImages', 'عکس کالا در ردیف‌ها'], ['showFabric', 'نام و قیمت پارچه'], ['showSku', 'کد کالا']] as const).map(([k, label]) => (
                <label key={k} className="flex cursor-pointer items-center justify-between gap-3"><span className="text-body font-semibold">{label}</span><Switch checked={t[k]} onCheckedChange={(v) => patchT({ [k]: v })} aria-label={label} /></label>
              ))}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field><FieldLabel htmlFor="qs-s1">برچسب امضای فروشنده</FieldLabel><Input id="qs-s1" value={t.signatures.seller} onChange={(e) => patchT({ signatures: { ...t.signatures, seller: e.target.value } })} className="h-11" /></Field>
                <Field><FieldLabel htmlFor="qs-s2">برچسب امضای خریدار</FieldLabel><Input id="qs-s2" value={t.signatures.customer} onChange={(e) => patchT({ signatures: { ...t.signatures, customer: e.target.value } })} className="h-11" /></Field>
                <Field className="sm:col-span-2"><FieldLabel htmlFor="qs-f">متن پایین برگه</FieldLabel><Input id="qs-f" value={t.footer} onChange={(e) => patchT({ footer: e.target.value })} className="h-11" /></Field>
              </div>
              <Separator />
              <div className="grid gap-4 sm:grid-cols-3">
                <Field><FieldLabel htmlFor="qs-days">اعتبار پیش‌فرض (روز)</FieldLabel><Input id="qs-days" dir="ltr" inputMode="numeric" value={String(s.defaults.validDays)} onChange={(e) => patchD({ validDays: Math.max(1, Math.round(parseNumber(toEn(e.target.value)))) })} className="h-11 text-start" /></Field>
                <label className="flex cursor-pointer items-center justify-between gap-3 sm:col-span-2"><span className="flex flex-col"><span className="text-body font-semibold">مالیات پیش‌فرض روشن باشد</span><span className="text-caption text-text-muted">هر پیش‌فاکتور جداگانه هم قابل تغییر است.</span></span><Switch checked={s.defaults.vatEnabled} onCheckedChange={(v) => patchD({ vatEnabled: v })} aria-label="مالیات پیش‌فرض" /></label>
                <Field><FieldLabel htmlFor="qs-vat">درصد مالیات</FieldLabel><Input id="qs-vat" dir="ltr" inputMode="numeric" value={String(s.defaults.vatRate)} onChange={(e) => patchD({ vatRate: Math.min(100, parseNumber(toEn(e.target.value))) })} className="h-11 text-start" /></Field>
              </div>
              <Field>
                <FieldLabel htmlFor="qs-terms">شرایط پیش‌فرض (هر خط یک مورد)</FieldLabel>
                <Textarea id="qs-terms" value={terms} onChange={(e) => setTerms(e.target.value)} rows={4} />
                <FieldDescription>روی پیش‌فاکتورهای تازه کپی می‌شود؛ پیش‌فاکتورهای قبلی تغییر نمی‌کنند.</FieldDescription>
              </Field>
            </div>
          ) : (
            <Spinner className="m-auto" />
          )}
          {s && t && (
            <div className="hidden xl:block" aria-label="پیش‌نمایش برگه">
              <QuoteSheet quote={SAMPLE(s)} template={t} className="shadow-md" />
            </div>
          )}
        </div>

        <SheetFooter className="border-t border-border-soft bg-surface px-6 py-4">
          <div className="flex gap-2">
            <Button size="lg" className="flex-1" onClick={() => void save()} disabled={saving || !s}>{saving ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره</Button>
            <Button size="lg" variant="ghost" onClick={() => onOpenChange(false)}>بستن</Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
