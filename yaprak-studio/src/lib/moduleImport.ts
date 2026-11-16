import type { ModuleRole, ProductModule } from '@/types/models'
import { parseCsv, toCsv } from '@/utils/csv'
import { parseNumber } from '@/utils/format'
import { readMoney, toRial } from '@/lib/quote'
import { norm } from '@/lib/productImport'

/**
 * A modular sofa's module list from a spreadsheet (CSV, or rows pasted straight from Excel): one row per module with its
 * code, name, type, arm side, size, price (toman) and fabric need. A row whose code is already in the list updates it.
 */

type Field = 'code' | 'name' | 'role' | 'hand' | 'width' | 'depth' | 'height' | 'price' | 'meters' | 'description'

const ALIASES: Record<Field, string[]> = {
  code: ['code', 'کد', 'کد قطعه', 'sku'],
  name: ['name', 'نام', 'نام قطعه'],
  role: ['role', 'type', 'نوع', 'نوع قطعه'],
  hand: ['hand', 'side', 'arm', 'سمت', 'سمت دسته'],
  width: ['width', 'w', 'عرض'],
  depth: ['depth', 'd', 'عمق'],
  height: ['height', 'h', 'ارتفاع'],
  price: ['price', 'قیمت', 'قیمت (تومان)'],
  meters: ['fabric', 'meters', 'fabric_m', 'پارچه', 'متراژ پارچه', 'پارچه (متر)'],
  description: ['description', 'توضیح'],
}

const ROLE: Record<string, ModuleRole> = {
  arm: 'arm', 'دسته‌دار': 'arm', دستهدار: 'arm', 'دسته دار': 'arm',
  central: 'central', وسط: 'central', 'بی‌دسته': 'central', بیدسته: 'central',
  chaise: 'chaise', شزلون: 'chaise', couch: 'chaise',
  corner: 'corner', کنج: 'corner',
  ottoman: 'ottoman', پاف: 'ottoman',
  sofa: 'sofa', مبل: 'sofa',
  other: 'other', سایر: 'other',
}
const HAND: Record<string, 'left' | 'right' | null> = { left: 'left', sx: 'left', چپ: 'left', right: 'right', dx: 'right', راست: 'right', '': null, '-': null, ندارد: null }

export interface ModuleRow {
  row: number
  module?: Omit<ProductModule, 'id'>
  errors: string[]
}

export function parseModuleRows(text: string): { rows: ModuleRow[]; headerError?: string } {
  const table = parseCsv(text)
  if (table.length < 2) return { rows: [], headerError: 'سطر عنوان و دست‌کم یک قطعه لازم است.' }
  const header = table[0].map(norm)
  const at = {} as Record<Field, number>
  for (const f of Object.keys(ALIASES) as Field[]) at[f] = header.findIndex((h) => ALIASES[f].map(norm).includes(h))
  if (at.name < 0 || at.width < 0 || at.depth < 0) return { rows: [], headerError: 'ستون‌های «نام»، «عرض» و «عمق» لازم‌اند. قالب نمونه را ببینید.' }
  const cell = (r: string[], f: Field) => (at[f] >= 0 ? (r[at[f]] ?? '').trim() : '')

  return {
    rows: table.slice(1).map((r, i): ModuleRow => {
      const errors: string[] = []
      const name = cell(r, 'name')
      if (!name) errors.push('نام خالی است.')
      const roleRaw = norm(cell(r, 'role'))
      const role = roleRaw ? ROLE[roleRaw] : 'other'
      if (!role) errors.push(`نوع «${cell(r, 'role')}» شناخته نشد.`)
      const handRaw = norm(cell(r, 'hand'))
      const hand = HAND[handRaw]
      if (hand === undefined) errors.push(`سمت «${cell(r, 'hand')}» شناخته نشد (چپ یا راست).`)
      const width = parseNumber(cell(r, 'width'))
      const depth = parseNumber(cell(r, 'depth'))
      if (!(width >= 10 && width <= 600) || !(depth >= 10 && depth <= 600)) errors.push('عرض و عمق باید بین ۱۰ و ۶۰۰ سانت باشد.')
      const price = readMoney(cell(r, 'price'))
      const meters = parseNumber(cell(r, 'meters'))
      if (errors.length) return { row: i + 2, errors }
      const commercial = { ...(price > 0 ? { price: toRial(price) } : {}), ...(meters > 0 ? { fabricMeters: meters } : {}) }
      return {
        row: i + 2,
        errors,
        module: {
          name: name.slice(0, 80), code: cell(r, 'code').slice(0, 40), role: role!, hand: hand ?? null, shape: 'rect',
          dimensions: { width, depth, height: Math.max(0, parseNumber(cell(r, 'height'))) },
          description: cell(r, 'description').slice(0, 400), images: [],
          ...(Object.keys(commercial).length ? { commercial } : {}),
        },
      }
    }),
  }
}

export const MODULE_TEMPLATE_CSV = toCsv([
  ['کد', 'نام', 'نوع', 'سمت دسته', 'عرض', 'عمق', 'ارتفاع', 'قیمت (تومان)', 'پارچه (متر)'],
  ['GDM-ARM-214-SX', 'دسته‌دار چپ ۲۱۴', 'دسته‌دار', 'چپ', 214, 110, 86, '', ''],
  ['GDM-C-134', 'وسط ۱۳۴', 'وسط', '', 134, 110, 86, '', ''],
  ['GDM-CH-162-DX', 'شزلون راست ۱۶۲', 'شزلون', 'راست', 162, 162, 86, '', ''],
  ['GDM-O-108', 'پاف ۱۰۸', 'پاف', '', 108, 110, 40, '', ''],
])
