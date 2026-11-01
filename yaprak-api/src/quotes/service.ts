import { randomBytes, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { CRM_STAGES } from '../contracts'
import type { Customer } from '../contracts'
import type { Db } from '../db/store'
import { badRequest, conflict, notFound } from '../lib/errors'
import { pushHistory } from '../routes/crm'
import { formatJalali, jalaliOf, parseJalali } from './jalali'
import { paymentSummary } from './paysummary'
import { computeTotals, fabricAmount, lineTotal } from './pricing'
import { DEFAULT_QUOTE_SETTINGS } from './types'
import type { Quote, QuoteLine, QuoteSettings, QuoteStatus, QuoteTemplate } from './types'

const DAY = 24 * 3600 * 1000
const Money = z.number().int('مبلغ باید عدد صحیح باشد.').min(0, 'مبلغ نمی‌تواند منفی باشد.').max(10_000_000_000_000, 'مبلغ بیش از حد بزرگ است.')

const FabricSchema = z
  .object({
    fabricId: z.string().max(60).optional(),
    name: z.string().trim().min(1).max(80),
    hex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    mode: z.enum(['per-meter', 'total']),
    pricePerMeter: Money.optional(),
    meters: z.number().min(0).max(1000).optional(),
    total: Money.optional(),
  })
  .refine((f) => (f.mode === 'per-meter' ? f.pricePerMeter !== undefined && f.meters !== undefined : f.total !== undefined), { message: 'قیمت پارچه کامل نیست.' })

const LineSchema = z.object({
  productId: z.string().max(60).optional(),
  name: z.string().trim().min(1, 'نام کالا را بنویسید.').max(120).optional(),
  sku: z.string().trim().max(40).optional(),
  image: z.string().max(300).optional(),
  note: z.string().trim().max(200).optional(),
  qty: z.number().int('تعداد باید عدد صحیح باشد.').min(1, 'تعداد دست‌کم ۱ است.').max(999),
  unit: z.string().trim().max(12).optional(),
  unitPrice: Money,
  fabric: FabricSchema.optional(),
})

export const QuoteInputSchema = z.object({
  lines: z.array(LineSchema).min(1, 'دست‌کم یک ردیف لازم است.').max(40),
  discount: z.object({ enabled: z.boolean(), type: z.enum(['percent', 'amount']), value: z.number().min(0).max(10_000_000_000_000) }).default({ enabled: false, type: 'percent', value: 0 }),
  vat: z.object({ enabled: z.boolean(), rate: z.number().min(0).max(100) }).optional(),
  validDays: z.number().int().min(1).max(365).optional(),
  delivery: z.object({ date: z.string().max(20).optional(), note: z.string().trim().max(200).optional() }).default({}),
  note: z.string().trim().max(600).optional(),
  terms: z.array(z.string().trim().min(1).max(300)).max(12).optional(),
  depositPercent: z.number().int('درصد بیعانه باید عدد صحیح باشد.').min(1).max(100).optional(),
  buyer: z.object({
    nationalId: z.string().trim().regex(/^[0-9۰-۹]{8,12}$/, 'کد ملی یا شناسهٔ ملی را با ۸ تا ۱۲ رقم بنویسید.').optional().or(z.literal('')),
    economicCode: z.string().trim().regex(/^[0-9۰-۹]{8,14}$/, 'کد اقتصادی را با ۸ تا ۱۴ رقم بنویسید.').optional().or(z.literal('')),
    address: z.string().trim().max(250).optional(),
    postalCode: z.string().trim().regex(/^[0-9۰-۹]{10}$/, 'کد پستی ۱۰ رقم است.').optional().or(z.literal('')),
  }).optional(),
  saleType: z.enum(['cash', 'credit']).optional(),
})
export type QuoteInput = z.infer<typeof QuoteInputSchema>

export const TemplateSchema = z.object({
  version: z.literal(1),
  paper: z.literal('A5'),
  orientation: z.enum(['portrait', 'landscape']),
  brand: z.object({ title: z.string().trim().min(1).max(40), subtitle: z.string().trim().max(80), logo: z.string().max(300).optional() }),
  seller: z.object({
    name: z.string().trim().min(1).max(80), phone: z.string().trim().max(40), address: z.string().trim().max(200),
    economicCode: z.string().trim().max(30).optional(), nationalId: z.string().trim().max(30).optional(),
    registrationNo: z.string().trim().max(30).optional(), postalCode: z.string().trim().max(12).optional(),
  }),
  showImages: z.boolean(),
  showFabric: z.boolean(),
  showSku: z.boolean(),
  signatures: z.object({ seller: z.string().trim().max(40), customer: z.string().trim().max(40) }),
  footer: z.string().trim().max(300),
})

export const SettingsSchema = z.object({
  template: TemplateSchema,
  defaults: z.object({ validDays: z.number().int().min(1).max(365), vatEnabled: z.boolean(), vatRate: z.number().min(0).max(100), terms: z.array(z.string().trim().min(1).max(300)).max(12) }),
})

export function getSettings(db: Db): QuoteSettings {
  const saved = db.quoteSettings.get('default')
  if (!saved) return DEFAULT_QUOTE_SETTINGS()
  const base = DEFAULT_QUOTE_SETTINGS()
  return { ...saved, template: { ...base.template, ...saved.template }, defaults: { ...base.defaults, ...saved.defaults } }
}

/** INV-<jalali year>-<4 digits>: invoices have their own unbroken sequence. */
export function nextInvoiceNumber(db: Db, at: Date = new Date()): string {
  const prefix = `INV-${jalaliOf(at).jy}-`
  const last = db.quotes.filter((q) => Boolean(q.invoice?.number.startsWith(prefix))).reduce((m, q) => Math.max(m, Number(q.invoice!.number.slice(prefix.length)) || 0), 0)
  return `${prefix}${String(last + 1).padStart(4, '0')}`
}

/**
 * Turns a quote the customer agreed to into a sales invoice: it is marked accepted (if it was not yet), gets an invoice
 * number and is locked. A draft must be sent first, and a rejected one reopened.
 */
export function convertToInvoice(db: Db, q: Quote, by: string): Quote {
  if (q.invoice) throw conflict('ALREADY_INVOICE', 'این پیش‌فاکتور قبلاً به فاکتور تبدیل شده است.')
  const from = effectiveStatus(q)
  if (from === 'draft') throw conflict('DRAFT', 'پیش‌نویس را اول برای مشتری بفرستید یا ثبت ارسال کنید، بعد به فاکتور تبدیل کنید.')
  if (from === 'rejected') throw conflict('REJECTED', 'این پیش‌فاکتور رد شده است؛ اول آن را به پیش‌نویس برگردانید.')
  const now = new Date().toISOString()
  const number = nextInvoiceNumber(db)
  const next: Quote = { ...q, status: 'accepted', decidedAt: q.decidedAt ?? now, invoice: { number, at: now, by }, archived: false, updatedAt: now }
  db.quotes.upsert(next)
  pushHistory(db, q.customerId, { kind: 'quote', text: `پیش‌فاکتور ${q.number} به فاکتور ${number} تبدیل شد`, by })
  if (from !== 'accepted') advanceStage(db, q.customerId, 'purchase', by, number)
  return next
}

/** Who may delete: never an invoice, never one with money received; anything else is just a mistake to clean up. */
export function assertDeletable(q: Quote) {
  if (q.invoice) throw conflict('INVOICE_LOCKED', 'فاکتور حذف نمی‌شود؛ می‌توانید آن را بایگانی کنید.')
  if (paymentSummary(q).paid > 0) throw conflict('HAS_PAYMENTS', 'برای این پیش‌فاکتور پرداخت ثبت شده است؛ آن را بایگانی کنید یا اول پرداخت‌ها را باطل کنید.')
}

/** PF-<jalali year>-<4 digits>, counted up inside the Jalali year (deleted drafts leave no gap problem: the max is used, not the count). */
export function nextNumber(db: Db, at: Date = new Date()): string {
  const year = jalaliOf(at).jy
  const prefix = `PF-${year}-`
  const last = db.quotes.filter((q) => q.number.startsWith(prefix)).reduce((m, q) => Math.max(m, Number(q.number.slice(prefix.length)) || 0), 0)
  return `${prefix}${String(last + 1).padStart(4, '0')}`
}

function normalizeDelivery(d: QuoteInput['delivery']): Quote['delivery'] {
  const out: Quote['delivery'] = {}
  if (d.date?.trim()) {
    const j = parseJalali(d.date)
    if (!j) throw badRequest('BAD_DELIVERY_DATE', 'تاریخ تحویل معتبر نیست؛ مثل ۱۴۰۵/۰۸/۱۵ بنویسید.')
    out.date = formatJalali(j)
  }
  if (d.note) out.note = d.note
  return out
}

function buildLines(db: Db, input: QuoteInput['lines']): QuoteLine[] {
  return input.map((l) => {
    const product = l.productId ? db.products.get(l.productId) : undefined
    if (l.productId && !product) throw badRequest('PRODUCT_NOT_FOUND', 'یکی از محصول‌های انتخاب‌شده پیدا نشد.')
    const name = l.name ?? product?.name
    if (!name) throw badRequest('LINE_NAME_REQUIRED', 'نام کالا را بنویسید.')
    const fabric = l.fabric ? { ...l.fabric } : undefined
    const line: QuoteLine = {
      id: `ln-${randomUUID().slice(0, 8)}`,
      ...(l.productId ? { productId: l.productId } : {}),
      name,
      ...((l.sku ?? product?.sku) ? { sku: l.sku ?? product?.sku } : {}),
      ...((l.image ?? product?.images[0]) ? { image: l.image ?? product?.images[0] } : {}),
      ...(l.note ? { note: l.note } : {}),
      qty: l.qty,
      ...(l.unit ? { unit: l.unit } : {}),
      unitPrice: l.unitPrice,
      ...(fabric ? { fabric } : {}),
      fabricAmount: fabricAmount(fabric),
      lineTotal: lineTotal(l.qty, l.unitPrice, fabric),
    }
    return line
  })
}

/** Empty strings are not "a value": only what was really written is kept. */
function cleanBuyer(b: QuoteInput['buyer'], customer?: Customer): Quote['buyer'] {
  const home = customer ? [customer.province, customer.city, customer.address].filter(Boolean).join('، ') : ''
  const out: NonNullable<Quote['buyer']> = {}
  const id = b?.nationalId?.trim()
  const eco = b?.economicCode?.trim()
  const addr = (b?.address ?? home).trim()
  const post = b?.postalCode?.trim()
  if (id) out.nationalId = id
  if (eco) out.economicCode = eco
  if (addr) out.address = addr
  if (post) out.postalCode = post
  return Object.keys(out).length ? out : undefined
}

function applyInput(db: Db, base: Pick<Quote, 'issuedAt'>, input: QuoteInput, customer?: Customer): Pick<Quote, 'lines' | 'discount' | 'vat' | 'totals' | 'validDays' | 'validUntil' | 'delivery' | 'note' | 'terms' | 'depositPercent' | 'buyer' | 'saleType'> {
  const settings = getSettings(db)
  const lines = buildLines(db, input.lines)
  const vat = input.vat ?? { enabled: settings.defaults.vatEnabled, rate: settings.defaults.vatRate }
  const discount = input.discount
  if (discount.enabled && discount.type === 'percent' && discount.value > 100) throw badRequest('BAD_DISCOUNT', 'درصد تخفیف نمی‌تواند بیشتر از ۱۰۰ باشد.')
  const totals = computeTotals(lines.map((l) => l.lineTotal), discount, vat)
  if (discount.enabled && discount.type === 'amount' && discount.value > totals.subtotal) throw badRequest('BAD_DISCOUNT', 'تخفیف نمی‌تواند از جمع کل بیشتر باشد.')
  const validDays = input.validDays ?? settings.defaults.validDays
  return {
    lines,
    discount,
    vat,
    totals,
    validDays,
    validUntil: new Date(Date.parse(base.issuedAt) + validDays * DAY).toISOString(),
    delivery: normalizeDelivery(input.delivery),
    ...(input.note ? { note: input.note } : {}),
    ...(input.depositPercent ? { depositPercent: input.depositPercent } : {}),
    ...(cleanBuyer(input.buyer, customer) ? { buyer: cleanBuyer(input.buyer, customer) } : {}),
    saleType: input.saleType ?? 'cash',
    terms: input.terms ?? settings.defaults.terms,
  }
}

export function createQuote(db: Db, customer: Customer, by: { id: string; name: string }, input: QuoteInput): Quote {
  const now = new Date()
  const issuedAt = now.toISOString()
  const body = applyInput(db, { issuedAt }, input, customer)
  const quote: Quote = {
    id: `qt-${randomUUID().slice(0, 10)}`,
    number: nextNumber(db, now),
    customerId: customer.id,
    customer: { name: customer.name, phone: customer.mobile },
    status: 'draft',
    issuedAt,
    token: randomBytes(18).toString('base64url'),
    createdBy: by,
    createdAt: issuedAt,
    updatedAt: issuedAt,
    revision: 0,
    ...body,
  }
  db.quotes.upsert(quote)
  pushHistory(db, customer.id, { kind: 'quote', text: `پیش‌فاکتور ${quote.number} نوشته شد`, by: by.name })
  return quote
}

/** Rewrites a draft; the number, token and issue date stay. */
export function updateQuote(db: Db, q: Quote, input: QuoteInput): Quote {
  if (q.invoice) throw conflict('INVOICE_LOCKED', 'فاکتور ویرایش نمی‌شود؛ برای تغییر، از آن یک کپی بسازید.')
  if (q.status !== 'draft') throw conflict('QUOTE_LOCKED', 'این پیش‌فاکتور ارسال شده است؛ برای ویرایش ابتدا آن را به پیش‌نویس برگردانید.')
  const body = applyInput(db, q, input, db.customers.get(q.customerId))
  return db.quotes.upsert({ ...q, ...body, buyer: body.buyer, ...(input.note ? {} : { note: undefined }), ...(input.depositPercent ? {} : { depositPercent: undefined }), updatedAt: new Date().toISOString(), revision: q.revision + 1 })
}

/** A copy as a fresh draft with a new number, for "same order, different fabric" and for re-issuing an old quote. */
export function duplicateQuote(db: Db, q: Quote, by: { id: string; name: string }): Quote {
  const customer = db.customers.get(q.customerId)
  if (!customer) throw notFound('مشتری پیدا نشد.')
  return createQuote(db, customer, by, {
    lines: q.lines.map((l) => ({ productId: l.productId, name: l.name, sku: l.sku, image: l.image, note: l.note, qty: l.qty, unit: l.unit, unitPrice: l.unitPrice, fabric: l.fabric })),
    buyer: q.buyer,
    saleType: q.saleType,
    discount: q.discount,
    vat: q.vat,
    validDays: q.validDays,
    delivery: {},
    note: q.note,
    terms: q.terms,
  })
}

/** "expired" is never stored: a sent quote simply passes its date. */
export function effectiveStatus(q: Quote, now = Date.now()): QuoteStatus {
  if ((q.status === 'sent' || q.status === 'viewed') && Date.parse(q.validUntil) < now) return 'expired'
  return q.status
}

const STAGE_ORDER = new Map(CRM_STAGES.map((s, i) => [s, i]))
function advanceStage(db: Db, customerId: string, to: (typeof CRM_STAGES)[number], by: string, why: string) {
  const c = db.customers.get(customerId)
  if (!c) return
  const cur = c.stage ?? 'new'
  if ((STAGE_ORDER.get(cur) ?? 0) >= (STAGE_ORDER.get(to) ?? 0)) return
  db.customers.upsert({ ...c, stage: to })
  pushHistory(db, customerId, { kind: 'stage', text: `مرحله به «${to === 'quotation' ? 'پیشنهاد قیمت' : 'خرید / پیگیری'}» رفت (${why})`, by })
}

const ALLOWED: Record<string, QuoteStatus[]> = {
  draft: ['sent'],
  sent: ['accepted', 'rejected', 'draft'],
  viewed: ['accepted', 'rejected', 'draft'],
  expired: ['draft'],
  rejected: ['draft'],
  accepted: [],
}

/** Moves a quote between states; reopening an expired one starts a fresh validity window. */
export function changeStatus(db: Db, q: Quote, to: QuoteStatus, by: string): Quote {
  if (q.invoice) throw conflict('INVOICE_LOCKED', 'این پیش‌فاکتور فاکتور شده و وضعیتش دیگر تغییر نمی‌کند.')
  const from = effectiveStatus(q)
  if (!ALLOWED[from]?.includes(to)) throw conflict('BAD_TRANSITION', 'این تغییر وضعیت برای پیش‌فاکتور مجاز نیست.')
  if ((to === 'draft' || to === 'rejected') && paymentSummary(q).paid > 0) throw conflict('HAS_PAYMENTS', 'برای این پیش‌فاکتور پرداخت ثبت شده است؛ ابتدا پرداخت‌ها را باطل کنید.')
  const now = new Date().toISOString()
  let next: Quote = { ...q, status: to, updatedAt: now }
  if (to === 'sent') next = { ...next, sentAt: now }
  if (to === 'accepted' || to === 'rejected') next = { ...next, decidedAt: now }
  if (to === 'draft') {
    const issuedAt = from === 'expired' ? now : q.issuedAt
    next = { ...next, issuedAt, validUntil: new Date(Date.parse(issuedAt) + q.validDays * DAY).toISOString(), decidedAt: undefined, revision: q.revision + 1 }
  }
  db.quotes.upsert(next)
  const label: Record<string, string> = { sent: 'ارسال شد', accepted: 'پذیرفته شد', rejected: 'رد شد', draft: 'به پیش‌نویس برگشت' }
  pushHistory(db, q.customerId, { kind: 'quote', text: `پیش‌فاکتور ${q.number} ${label[to]}`, by })
  if (to === 'sent') advanceStage(db, q.customerId, 'quotation', by, q.number)
  if (to === 'accepted') advanceStage(db, q.customerId, 'purchase', by, q.number)
  return next
}

/** The customer opened the public page. Only a sent quote becomes "viewed"; the first time is remembered. */
export function markViewed(db: Db, q: Quote): Quote {
  if (q.status !== 'sent') return q
  const now = new Date().toISOString()
  const next = db.quotes.upsert({ ...q, status: 'viewed', viewedAt: q.viewedAt ?? now, updatedAt: now })
  pushHistory(db, q.customerId, { kind: 'quote', text: `مشتری پیش‌فاکتور ${q.number} را دید`, by: 'مشتری' })
  return next
}

export interface QuoteView extends Omit<Quote, 'status'> {
  status: QuoteStatus
}

export const adminView = (q: Quote) => ({ ...q, status: effectiveStatus(q), payment: paymentSummary(q) })

export const summaryView = (q: Quote) => ({
  id: q.id,
  number: q.number,
  customerId: q.customerId,
  customer: q.customer,
  status: effectiveStatus(q),
  invoiceNumber: q.invoice?.number ?? null,
  archived: Boolean(q.archived),
  total: q.totals.total,
  paid: paymentSummary(q).paid,
  lines: q.lines.length,
  issuedAt: q.issuedAt,
  validUntil: q.validUntil,
  createdBy: q.createdBy.name,
  updatedAt: q.updatedAt,
})

/** What the customer's page may see: no internal ids, no token echo, no staff account. */
export function publicView(q: Quote, template: QuoteTemplate) {
  const { id: _id, token: _t, customerId: _c, createdBy, revision: _r, ...rest } = q
  const { payments: all = [], ...clean } = rest
  // the customer sees what was paid, not who recorded it or the bank's card details
  const payments = all.filter((p) => p.status === 'paid').map((p) => ({ id: p.id, amount: p.amount, method: p.method, at: p.at }))
  return { ...clean, status: effectiveStatus(q), preparedBy: createdBy.name, template, payments, payment: paymentSummary(q) }
}
