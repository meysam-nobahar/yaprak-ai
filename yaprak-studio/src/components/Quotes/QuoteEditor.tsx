import { useEffect, useMemo, useState } from 'react'
import { Package, PenLine, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Segmented } from '@/components/Customer/ChoiceChips'
import { UNITS, isValidJalali, jalaliAfterDays, moneyText, readMoney, toRial, toToman, formatToman } from '@/lib/quote'
import { computeTotals, fabricAmount, lineTotal } from '@/lib/quotePricing'
import { QuoteSheet } from '@/components/Quotes/QuoteSheet'
import { adminCatalogService } from '@/services/adminCatalog.service'
import { quotesService } from '@/services/quotes.service'
import type { Fabric, Product } from '@/types/models'
import type { Quote, QuoteFabric, QuoteInput, QuoteSheetData, QuoteTemplate } from '@/types/quotes'
import { parseNumber, toEn, toFa } from '@/utils/format'

interface EditorFabric { fabricId?: string; name: string; hex?: string; mode: 'per-meter' | 'total'; ppm: string; meters: string; total: string }
interface EditorLine { key: string; productId?: string; name: string; sku?: string; image?: string; note: string; qty: string; /** unit of measure */ uom: string; /** price of one unit, as typed */ unit: string; fabric?: EditorFabric }

const newKey = () => Math.random().toString(36).slice(2, 9)
const blankLine = (): EditorLine => ({ key: newKey(), name: '', note: '', qty: '1', uom: 'عدد', unit: '' })
const emptyFabric = (): EditorFabric => ({ name: '', mode: 'per-meter', ppm: '', meters: '', total: '' })

const fromQuote = (q: Quote): EditorLine[] =>
  q.lines.map((l) => ({
    key: newKey(), productId: l.productId, name: l.name, sku: l.sku, image: l.image, note: l.note ?? '', qty: String(l.qty), uom: l.unit || 'عدد', unit: moneyText(toToman(l.unitPrice)),
    fabric: l.fabric ? { fabricId: l.fabric.fabricId, name: l.fabric.name, hex: l.fabric.hex, mode: l.fabric.mode, ppm: moneyText(toToman(l.fabric.pricePerMeter ?? 0)), meters: String(l.fabric.meters ?? ''), total: moneyText(toToman(l.fabric.total ?? 0)) } : undefined,
  }))

function toFabric(f: EditorFabric | undefined): QuoteFabric | undefined {
  if (!f || !f.name.trim()) return undefined
  const base = { fabricId: f.fabricId, name: f.name.trim(), hex: f.hex, mode: f.mode }
  return f.mode === 'per-meter'
    ? { ...base, pricePerMeter: toRial(readMoney(f.ppm)), meters: parseNumber(f.meters) }
    : { ...base, total: toRial(readMoney(f.total)) }
}

const qtyOf = (s: string) => Math.max(1, Math.min(999, Math.round(parseNumber(s)) || 1))

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  customer: { id: string; name: string; phone: string }
  /** Editing a draft; omit for a new quote. */
  quote?: Quote
  /** Start a new quote from the lines of an existing one (a quote's "same, different fabric"). */
  onSaved: (q: Quote) => void
}

export function QuoteEditor({ open, onOpenChange, customer, quote, onSaved }: Props) {
  // the issue date of a new quote is fixed when the editor opens, so the preview does not change on every keystroke
  const [openedAt] = useState(() => Date.now())
  const [products, setProducts] = useState<Product[]>([])
  const [fabrics, setFabrics] = useState<Fabric[]>([])
  const [lines, setLines] = useState<EditorLine[]>([blankLine()])
  const [discountOn, setDiscountOn] = useState(false)
  const [discountType, setDiscountType] = useState<'percent' | 'amount'>('percent')
  const [discountValue, setDiscountValue] = useState('')
  const [vatOn, setVatOn] = useState(false)
  const [vatRate, setVatRate] = useState('10')
  const [validDays, setValidDays] = useState('7')
  const [deliveryDate, setDeliveryDate] = useState('')
  const [deliveryNote, setDeliveryNote] = useState('')
  const [deposit, setDeposit] = useState('')
  const [note, setNote] = useState('')
  const [terms, setTerms] = useState('')
  const [saleType, setSaleType] = useState<'cash' | 'credit'>('cash')
  const [buyer, setBuyer] = useState({ nationalId: '', economicCode: '', postalCode: '', address: '' })
  const [saving, setSaving] = useState(false)
  const [picker, setPicker] = useState(false)
  const [tried, setTried] = useState(false)
  const [template, setTemplate] = useState<QuoteTemplate | null>(null)

  useEffect(() => {
    if (!open) return
    setTried(false)
    let alive = true
    void Promise.all([quotesService.settings().catch(() => null), adminCatalogService.listProducts().catch(() => []), adminCatalogService.listFabrics().catch(() => [])]).then(([s, p, f]) => {
      if (!alive) return
      if (s) setTemplate(s.template)
      setProducts(p.filter((x) => x.status !== 'archived'))
      setFabrics(f)
      if (!quote && s) {
        setVatOn(s.defaults.vatEnabled)
        setVatRate(String(s.defaults.vatRate))
        setValidDays(String(s.defaults.validDays))
        setTerms(s.defaults.terms.join('\n'))
      }
    })
    if (quote) {
      setLines(fromQuote(quote))
      setDiscountOn(quote.discount.enabled)
      setDiscountType(quote.discount.type)
      setDiscountValue(quote.discount.value ? (quote.discount.type === 'amount' ? moneyText(toToman(quote.discount.value)) : String(quote.discount.value)) : '')
      setVatOn(quote.vat.enabled)
      setVatRate(String(quote.vat.rate))
      setValidDays(String(quote.validDays))
      setDeliveryDate(quote.delivery.date ?? '')
      setDeliveryNote(quote.delivery.note ?? '')
      setDeposit(quote.depositPercent ? String(quote.depositPercent) : '')
      setNote(quote.note ?? '')
      setTerms(quote.terms.join('\n'))
      setSaleType(quote.saleType ?? 'cash')
      setBuyer({ nationalId: quote.buyer?.nationalId ?? '', economicCode: quote.buyer?.economicCode ?? '', postalCode: quote.buyer?.postalCode ?? '', address: quote.buyer?.address ?? '' })
    } else {
      setLines([blankLine()])
      setDiscountOn(false)
      setDiscountType('percent')
      setDiscountValue('')
      setDeliveryDate('')
      setDeliveryNote('')
      setNote('')
      setSaleType('cash')
      // the address is filled by the server from the customer's file when left empty
      setBuyer({ nationalId: '', economicCode: '', postalCode: '', address: '' })
    }
    return () => { alive = false }
  }, [open, quote])

  const patchLine = (key: string, p: Partial<EditorLine>) => setLines((l) => l.map((x) => (x.key === key ? { ...x, ...p } : x)))
  const patchFabric = (key: string, p: Partial<EditorFabric>) => setLines((l) => l.map((x) => (x.key === key && x.fabric ? { ...x, fabric: { ...x.fabric, ...p } } : x)))

  const addProduct = (p: Product) => {
    const price = p.commercial?.price
    setLines((l) => [...l.filter((x) => x.name.trim() || x.unit), { key: newKey(), productId: p.id, name: p.name, sku: p.sku, image: p.images?.[0], note: '', qty: '1', uom: 'عدد', unit: price ? moneyText(toToman(price)) : '' }])
    if (price) toast.success('قیمت پایه از کاتالوگ پر شد؛ در صورت لزوم عوضش کنید.')
    setPicker(false)
  }

  const discount = useMemo(
    () => ({ enabled: discountOn, type: discountType, value: discountType === 'percent' ? Math.min(100, parseNumber(discountValue)) : toRial(readMoney(discountValue)) }),
    [discountOn, discountType, discountValue],
  )
  const vat = useMemo(() => ({ enabled: vatOn, rate: Math.min(100, parseNumber(vatRate)) }), [vatOn, vatRate])
  const rows = lines.map((l) => {
    const qty = qtyOf(l.qty)
    const unit = toRial(readMoney(l.unit))
    const fab = toFabric(l.fabric)
    return { qty, unit, fab, fabAmount: fabricAmount(fab), total: lineTotal(qty, unit, fab) }
  })
  const totals = computeTotals(rows.map((r) => r.total), discount, vat)

  const preview: QuoteSheetData = {
    number: quote?.number ?? 'پیش‌نویس',
    customer: { name: customer.name, phone: customer.phone },
    status: quote?.status ?? 'draft',
    lines: rows.map((r, i) => ({ id: lines[i]!.key, productId: lines[i]!.productId, name: lines[i]!.name || 'نام کالا', sku: lines[i]!.sku, image: lines[i]!.image, note: lines[i]!.note || undefined, qty: r.qty, unit: lines[i]!.uom, unitPrice: r.unit, fabric: r.fab, fabricAmount: r.fabAmount, lineTotal: r.total })),
    discount,
    vat,
    totals,
    issuedAt: quote?.issuedAt ?? new Date(openedAt).toISOString(),
    validUntil: new Date((quote ? Date.parse(quote.issuedAt) : openedAt) + Math.max(1, Math.round(parseNumber(validDays)) || 7) * 86_400_000).toISOString(),
    delivery: { date: deliveryDate.trim() || undefined, note: deliveryNote.trim() || undefined },
    note: note.trim() || undefined,
    terms: terms.split('\n').map((x) => x.trim()).filter(Boolean),
    saleType,
    buyer: { nationalId: toEn(buyer.nationalId) || undefined, economicCode: toEn(buyer.economicCode) || undefined, postalCode: toEn(buyer.postalCode) || undefined, address: buyer.address.trim() || undefined },
  }

  const digits = (v: string, min: number, max: number) => v.trim() === '' || (new RegExp(`^\\d{${min},${max}}$`).test(toEn(v.trim())))
  const idBad = !digits(buyer.nationalId, 8, 12)
  const ecoBad = !digits(buyer.economicCode, 8, 14)
  const postBad = !digits(buyer.postalCode, 10, 10)
  const dateBad = deliveryDate.trim() !== '' && !isValidJalali(deliveryDate)
  const namesMissing = lines.some((l) => !l.name.trim())
  const noPrice = lines.some((l) => !l.unit.trim())
  const invalid = lines.length === 0 || namesMissing || noPrice || dateBad || idBad || ecoBad || postBad

  const save = async () => {
    setTried(true)
    if (invalid) return
    const input: QuoteInput = {
      lines: lines.map((l, i) => ({ productId: l.productId, name: l.name.trim(), sku: l.sku, image: l.image, note: l.note.trim() || undefined, qty: rows[i]!.qty, unit: l.uom, unitPrice: rows[i]!.unit, fabric: rows[i]!.fab })),
      discount,
      vat,
      validDays: Math.max(1, Math.round(parseNumber(validDays)) || 7),
      delivery: { date: deliveryDate.trim() ? toEn(deliveryDate.trim()) : undefined, note: deliveryNote.trim() || undefined },
      note: note.trim() || undefined,
      terms: terms.split('\n').map((s) => s.trim()).filter(Boolean),
      depositPercent: Math.min(100, Math.round(parseNumber(deposit))) || undefined,
      saleType,
      buyer: { nationalId: toEn(buyer.nationalId.trim()), economicCode: toEn(buyer.economicCode.trim()), postalCode: toEn(buyer.postalCode.trim()), address: buyer.address.trim() },
    }
    setSaving(true)
    try {
      const saved = quote ? await quotesService.update(quote.id, input) : await quotesService.create(customer.id, input)
      toast.success(quote ? 'پیش‌فاکتور ذخیره شد' : `پیش‌فاکتور ${toFa(saved.number)} ساخته شد`)
      onSaved(saved)
      onOpenChange(false)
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
          <SheetTitle>{quote ? `ویرایش ${toFa(quote.number)}` : 'پیش‌فاکتور تازه'}</SheetTitle>
          <SheetDescription>برای {customer.name} · قیمت‌ها را به تومان بنویسید.</SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,590px)]">
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-5">
          <section className="flex flex-col gap-3" aria-label="ردیف‌ها">
            {lines.map((l, i) => {
              const r = rows[i]!
              return (
                <div key={l.key} className="flex flex-col gap-3 rounded-lg border border-border-soft bg-surface p-4">
                  <div className="flex items-start gap-3">
                    {l.image ? <img src={l.image} alt="" className="size-14 shrink-0 rounded-md object-cover" /> : <span className="flex size-14 shrink-0 items-center justify-center rounded-md bg-surface-soft text-text-muted">{l.productId ? <Package aria-hidden /> : <PenLine aria-hidden />}</span>}
                    <div className="grid min-w-0 flex-1 grid-cols-[1fr_4.5rem] gap-3 sm:grid-cols-[1fr_4.5rem_6rem]">
                      <Field data-invalid={tried && !l.name.trim()} className="col-span-2 sm:col-span-1">
                        <FieldLabel htmlFor={`q-name-${l.key}`}>نام کالا</FieldLabel>
                        <Input id={`q-name-${l.key}`} value={l.name} onChange={(e) => patchLine(l.key, { name: e.target.value })} className="h-11" aria-invalid={tried && !l.name.trim()} placeholder="مثلاً مبل میلان سه‌نفره" />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor={`q-qty-${l.key}`}>تعداد</FieldLabel>
                        <Input id={`q-qty-${l.key}`} inputMode="numeric" dir="ltr" value={l.qty} onChange={(e) => patchLine(l.key, { qty: toEn(e.target.value).replace(/[^\d]/g, '') })} className="h-11 text-center" />
                      </Field>
                      <Field>
                        <FieldLabel>واحد</FieldLabel>
                        <Select value={l.uom} onValueChange={(v) => patchLine(l.key, { uom: v })} dir="rtl">
                          <SelectTrigger className="h-11 w-full" aria-label="واحد اندازه‌گیری"><SelectValue /></SelectTrigger>
                          <SelectContent dir="rtl">{UNITS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                        </Select>
                      </Field>
                    </div>
                    <Button variant="ghost" size="icon" aria-label="حذف ردیف" onClick={() => setLines((x) => x.filter((y) => y.key !== l.key))} disabled={lines.length === 1}><Trash2 aria-hidden /></Button>
                  </div>

                  <Field data-invalid={tried && !l.unit.trim()}>
                    <FieldLabel htmlFor={`q-unit-${l.key}`}>قیمت واحد (تومان)</FieldLabel>
                    <Input id={`q-unit-${l.key}`} inputMode="numeric" dir="ltr" value={l.unit} onChange={(e) => patchLine(l.key, { unit: moneyText(readMoney(e.target.value)) })} className="h-11 text-start" aria-invalid={tried && !l.unit.trim()} placeholder="0" />
                  </Field>

                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md bg-surface-soft px-3 py-2.5">
                    <span className="text-label font-semibold">پارچه‌ی جداگانه قیمت‌گذاری شود</span>
                    <Switch checked={Boolean(l.fabric)} onCheckedChange={(on) => patchLine(l.key, { fabric: on ? emptyFabric() : undefined })} aria-label="پارچه" />
                  </label>

                  {l.fabric && (
                    <div className="flex flex-col gap-3 rounded-md border border-dashed border-border p-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field>
                          <FieldLabel htmlFor={`q-fab-${l.key}`}>نام پارچه</FieldLabel>
                          <Input id={`q-fab-${l.key}`} value={l.fabric.name} onChange={(e) => patchFabric(l.key, { name: e.target.value, fabricId: undefined, hex: undefined })} className="h-11" />
                        </Field>
                        <Field>
                          <FieldLabel>از پارچه‌های کاتالوگ</FieldLabel>
                          <Select value={l.fabric.fabricId ?? ''} onValueChange={(id) => { const f = fabrics.find((x) => x.id === id); if (f) patchFabric(l.key, { fabricId: f.id, name: f.name, hex: f.hex, ...(f.commercial?.price ? { ppm: moneyText(toToman(f.commercial.price)) } : {}) }) }} dir="rtl">
                            <SelectTrigger className="h-11 w-full"><SelectValue placeholder="انتخاب…" /></SelectTrigger>
                            <SelectContent dir="rtl">{fabrics.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
                          </Select>
                        </Field>
                      </div>
                      <Segmented label="روش قیمت پارچه" value={l.fabric.mode} onChange={(mode) => patchFabric(l.key, { mode })} options={[{ value: 'per-meter', label: 'قیمت هر متر × متراژ' }, { value: 'total', label: 'قیمت کل پارچه' }]} />
                      {l.fabric.mode === 'per-meter' ? (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field><FieldLabel htmlFor={`q-ppm-${l.key}`}>قیمت هر متر (تومان)</FieldLabel><Input id={`q-ppm-${l.key}`} inputMode="numeric" dir="ltr" value={l.fabric.ppm} onChange={(e) => patchFabric(l.key, { ppm: moneyText(readMoney(e.target.value)) })} className="h-11 text-start" /></Field>
                          <Field><FieldLabel htmlFor={`q-m-${l.key}`}>متراژ</FieldLabel><Input id={`q-m-${l.key}`} inputMode="decimal" dir="ltr" value={l.fabric.meters} onChange={(e) => patchFabric(l.key, { meters: toEn(e.target.value).replace(/[^\d.]/g, '') })} className="h-11 text-start" /></Field>
                        </div>
                      ) : (
                        <Field><FieldLabel htmlFor={`q-ft-${l.key}`}>قیمت کل پارچه (تومان)</FieldLabel><Input id={`q-ft-${l.key}`} inputMode="numeric" dir="ltr" value={l.fabric.total} onChange={(e) => patchFabric(l.key, { total: moneyText(readMoney(e.target.value)) })} className="h-11 text-start" /></Field>
                      )}
                      <p className="text-caption text-text-muted">هزینه‌ی پارچه برای کل این ردیف است (در تعداد ضرب نمی‌شود): {formatToman(r.fabAmount)} تومان</p>
                    </div>
                  )}

                  <Input value={l.note} onChange={(e) => patchLine(l.key, { note: e.target.value })} className="h-11" placeholder="توضیح این ردیف (اختیاری)" aria-label="توضیح ردیف" />
                  <p className="text-end text-label font-bold">جمع ردیف: {formatToman(r.total)} تومان</p>
                </div>
              )
            })}

            <div className="flex flex-wrap gap-2">
              <Popover open={picker} onOpenChange={setPicker}>
                <PopoverTrigger asChild><Button variant="outline"><Package data-icon="inline-start" aria-hidden /> افزودن از کاتالوگ</Button></PopoverTrigger>
                <PopoverContent align="start" dir="rtl" className="w-80 p-0">
                  <Command>
                    <CommandInput placeholder="نام یا کد محصول…" />
                    <CommandList dir="rtl">
                      <CommandEmpty>محصولی پیدا نشد.</CommandEmpty>
                      <CommandGroup>
                        {products.map((p) => (
                          <CommandItem key={p.id} value={`${p.name} ${p.sku}`} onSelect={() => addProduct(p)}>
                            {p.images?.[0] ? <img src={p.images[0]} alt="" className="size-8 rounded object-cover" /> : <Package aria-hidden />}
                            <span className="truncate">{p.name}</span>
                            <span dir="ltr" className="ms-auto text-caption text-text-muted">{p.sku}</span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <Button variant="outline" onClick={() => setLines((l) => [...l, blankLine()])}><Plus data-icon="inline-start" aria-hidden /> ردیف دلخواه</Button>
            </div>
            {tried && (namesMissing || noPrice) && <FieldError>برای هر ردیف نام و قیمت واحد را بنویسید.</FieldError>}
          </section>

          <Separator />

          <section className="flex flex-col gap-4" aria-label="تخفیف و مالیات">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="flex flex-col"><span className="text-body font-semibold">تخفیف</span><span className="text-caption text-text-muted">فقط وقتی روشن باشد روی برگه چاپ می‌شود.</span></span>
              <Switch checked={discountOn} onCheckedChange={setDiscountOn} aria-label="تخفیف" />
            </label>
            {discountOn && (
              <div className="grid items-end gap-3 sm:grid-cols-[auto_1fr]">
                <Segmented label="نوع تخفیف" value={discountType} onChange={(v) => { setDiscountType(v); setDiscountValue('') }} options={[{ value: 'percent', label: 'درصد' }, { value: 'amount', label: 'مبلغ' }]} />
                <Field>
                  <FieldLabel htmlFor="q-disc">{discountType === 'percent' ? 'درصد تخفیف' : 'مبلغ تخفیف (تومان)'}</FieldLabel>
                  <Input id="q-disc" inputMode="numeric" dir="ltr" value={discountValue} onChange={(e) => setDiscountValue(discountType === 'percent' ? toEn(e.target.value).replace(/[^\d.]/g, '') : moneyText(readMoney(e.target.value)))} className="h-11 text-start" />
                </Field>
              </div>
            )}
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="flex flex-col"><span className="text-body font-semibold">مالیات بر ارزش افزوده</span><span className="text-caption text-text-muted">روی مبلغ بعد از تخفیف حساب می‌شود.</span></span>
              <Switch checked={vatOn} onCheckedChange={setVatOn} aria-label="مالیات" />
            </label>
            {vatOn && (
              <Field className="max-w-40"><FieldLabel htmlFor="q-vat">درصد مالیات</FieldLabel><Input id="q-vat" inputMode="numeric" dir="ltr" value={vatRate} onChange={(e) => setVatRate(toEn(e.target.value).replace(/[^\d.]/g, ''))} className="h-11 text-start" /></Field>
            )}
          </section>

          <Separator />

          <section className="flex flex-col gap-4" aria-label="مشخصات خریدار و شرایط فروش">
            <div className="flex flex-col gap-1">
              <h3 className="text-body font-bold">مشخصات خریدار</h3>
              <p className="text-caption text-text-muted">برای فاکتور رسمی لازم است؛ برای فروش خرد می‌توانید خالی بگذارید. نشانی خالی از پروندهٔ مشتری پر می‌شود.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={idBad}>
                <FieldLabel htmlFor="q-nid">کد ملی / شناسهٔ ملی</FieldLabel>
                <Input id="q-nid" dir="ltr" inputMode="numeric" value={buyer.nationalId} onChange={(e) => setBuyer({ ...buyer, nationalId: toEn(e.target.value).replace(/[^\d]/g, '').slice(0, 12) })} className="h-11 text-start" aria-invalid={idBad} placeholder="0012345678" />
                {idBad && <FieldError>۸ تا ۱۲ رقم بنویسید.</FieldError>}
              </Field>
              <Field data-invalid={ecoBad}>
                <FieldLabel htmlFor="q-eco">کد اقتصادی</FieldLabel>
                <Input id="q-eco" dir="ltr" inputMode="numeric" value={buyer.economicCode} onChange={(e) => setBuyer({ ...buyer, economicCode: toEn(e.target.value).replace(/[^\d]/g, '').slice(0, 14) })} className="h-11 text-start" aria-invalid={ecoBad} />
                {ecoBad && <FieldError>۸ تا ۱۴ رقم بنویسید.</FieldError>}
              </Field>
              <Field data-invalid={postBad}>
                <FieldLabel htmlFor="q-post">کد پستی</FieldLabel>
                <Input id="q-post" dir="ltr" inputMode="numeric" value={buyer.postalCode} onChange={(e) => setBuyer({ ...buyer, postalCode: toEn(e.target.value).replace(/[^\d]/g, '').slice(0, 10) })} className="h-11 text-start" aria-invalid={postBad} />
                {postBad && <FieldError>کد پستی ۱۰ رقم است.</FieldError>}
              </Field>
              <Field>
                <FieldLabel>شرایط فروش</FieldLabel>
                <Segmented label="شرایط فروش" value={saleType} onChange={setSaleType} options={[{ value: 'cash', label: 'نقدی' }, { value: 'credit', label: 'غیرنقدی' }]} />
              </Field>
              <Field className="sm:col-span-2"><FieldLabel htmlFor="q-addr">نشانی خریدار</FieldLabel><Input id="q-addr" value={buyer.address} onChange={(e) => setBuyer({ ...buyer, address: e.target.value })} className="h-11" placeholder="استان، شهر، خیابان، پلاک" /></Field>
            </div>
          </section>

          <Separator />

          <section className="grid gap-4 sm:grid-cols-2" aria-label="تحویل و اعتبار">
            <Field data-invalid={dateBad}>
              <FieldLabel htmlFor="q-date">تاریخ تحویل (شمسی)</FieldLabel>
              <Input id="q-date" dir="ltr" inputMode="numeric" value={deliveryDate} onChange={(e) => setDeliveryDate(toEn(e.target.value).replace(/[^\d/-]/g, ''))} className="h-11 text-start" placeholder="1405/08/15" aria-invalid={dateBad} />
              {dateBad ? <FieldError>تاریخ معتبر نیست؛ مثل ۱۴۰۵/۰۸/۱۵.</FieldError> : (
                <span className="flex flex-wrap gap-1.5">
                  {[7, 14, 30, 45].map((d) => <Button key={d} type="button" variant="outline" size="xs" onClick={() => setDeliveryDate(jalaliAfterDays(d))}>{toFa(d)} روز دیگر</Button>)}
                </span>
              )}
            </Field>
            <Field>
              <FieldLabel htmlFor="q-valid">اعتبار پیش‌فاکتور (روز)</FieldLabel>
              <Input id="q-valid" dir="ltr" inputMode="numeric" value={validDays} onChange={(e) => setValidDays(toEn(e.target.value).replace(/[^\d]/g, ''))} className="h-11 text-start" />
            </Field>
            <Field>
              <FieldLabel htmlFor="q-deposit">بیعانه (درصد از جمع)</FieldLabel>
              <Input id="q-deposit" dir="ltr" inputMode="numeric" value={deposit} onChange={(e) => setDeposit(toEn(e.target.value).replace(/[^\d]/g, '').slice(0, 3))} className="h-11 text-start" placeholder="مثلاً ۳۰" />
              <FieldDescription>خالی = بیعانه نمی‌خواهید. مشتری در صفحهٔ پیش‌فاکتور مبلغ را می‌بیند و اگر پرداخت آنلاین فعال باشد می‌پردازد.</FieldDescription>
            </Field>
            <Field className="sm:col-span-2"><FieldLabel htmlFor="q-dnote">توضیح تحویل</FieldLabel><Input id="q-dnote" value={deliveryNote} onChange={(e) => setDeliveryNote(e.target.value)} className="h-11" placeholder="مثلاً تحویل درب منزل، هزینه‌ی حمل با مشتری" /></Field>
            <Field className="sm:col-span-2"><FieldLabel htmlFor="q-note">توضیحات برگه</FieldLabel><Textarea id="q-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} /></Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="q-terms">شرایط (هر خط یک مورد)</FieldLabel>
              <Textarea id="q-terms" value={terms} onChange={(e) => setTerms(e.target.value)} rows={3} />
              <FieldDescription>پیش‌فرض شرایط را مدیر در «تنظیمات پیش‌فاکتور» تعیین می‌کند.</FieldDescription>
            </Field>
          </section>
        </div>

        {template && (
          <aside aria-label="پیش‌نمایش برگه" className="hidden min-h-0 overflow-auto border-s border-border-soft bg-surface-soft p-5 xl:block">
            <QuoteSheet quote={preview} template={template} className="origin-top shadow-md" />
          </aside>
        )}
        </div>

        <SheetFooter className="border-t border-border-soft bg-surface px-6 py-4">
          <dl className="mb-3 grid gap-1 text-label" aria-live="polite">
            <div className="flex justify-between"><dt className="text-text-secondary">جمع کل</dt><dd className="font-semibold">{formatToman(totals.subtotal)}</dd></div>
            {totals.discount > 0 && <div className="flex justify-between"><dt className="text-text-secondary">تخفیف</dt><dd className="font-semibold">− {formatToman(totals.discount)}</dd></div>}
            {totals.vat > 0 && <div className="flex justify-between"><dt className="text-text-secondary">مالیات</dt><dd className="font-semibold">{formatToman(totals.vat)}</dd></div>}
            <div className="flex justify-between text-body-lg font-bold"><dt>قابل پرداخت</dt><dd>{formatToman(totals.total)} تومان</dd></div>
          </dl>
          <div className="flex gap-2">
            <Button size="lg" className="flex-1" onClick={() => void save()} disabled={saving}>{saving ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره</Button>
            <Button size="lg" variant="ghost" onClick={() => onOpenChange(false)}>انصراف</Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
