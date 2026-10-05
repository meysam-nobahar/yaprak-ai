import type { ProductInput } from '@/services/adminCatalog.service'
import type { Product } from '@/types/models'
import { parseCsv, toCsv } from '@/utils/csv'
import { parseNumber } from '@/utils/format'

export type ImportField = 'name' | 'sku' | 'category' | 'collection' | 'seats' | 'width' | 'depth' | 'height' | 'tags' | 'status' | 'description'

const ALIASES: Record<ImportField, string[]> = {
  name: ['name', 'title', 'نام', 'نام محصول', 'محصول'],
  sku: ['sku', 'code', 'کد', 'کد کالا'],
  category: ['category', 'type', 'دسته', 'دسته‌بندی'],
  collection: ['collection', 'مجموعه', 'کلکسیون'],
  seats: ['seats', 'capacity', 'ظرفیت', 'ظرفیت نشستن'],
  width: ['width', 'عرض'],
  depth: ['depth', 'عمق'],
  height: ['height', 'ارتفاع'],
  tags: ['tags', 'برچسب', 'برچسب‌ها'],
  status: ['status', 'وضعیت'],
  description: ['description', 'desc', 'توضیح', 'توضیحات'],
}

const CATEGORY: Record<string, Product['category']> = {
  sofa: 'sofa', مبل: 'sofa', 'مبل راحتی': 'sofa', chair: 'chair', صندلی: 'chair', table: 'table', میز: 'table', storage: 'storage', 'ذخیره‌سازی': 'storage', کابینت: 'storage',
}
const STATUS: Record<string, Product['status']> = { active: 'active', فعال: 'active', draft: 'draft', 'پیش‌نویس': 'draft', archived: 'archived', 'بایگانی': 'archived' }

export interface ImportRow {
  row: number
  input: ProductInput | null
  errors: string[]
  label: string
}

export const norm = (s: string) => s.trim().toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک')

export function parseProductCsv(text: string): { rows: ImportRow[]; headerError?: string } {
  const table = parseCsv(text)
  if (table.length < 2) return { rows: [], headerError: 'فایل خالی است یا فقط سطر عنوان دارد.' }

  const header = table[0].map(norm)
  const index = {} as Record<ImportField, number>
  for (const field of Object.keys(ALIASES) as ImportField[]) {
    index[field] = header.findIndex((h) => ALIASES[field].map(norm).includes(h))
  }
  if (index.name < 0) return { rows: [], headerError: 'ستونی با عنوان «نام» یا «name» پیدا نشد. قالب نمونه را دانلود کنید.' }

  const cell = (r: string[], f: ImportField) => (index[f] >= 0 ? (r[index[f]] ?? '').trim() : '')

  const rows = table.slice(1).map((r, i): ImportRow => {
    const errors: string[] = []
    const name = cell(r, 'name')
    if (name.length < 2) errors.push('نام محصول خالی است.')

    const catRaw = cell(r, 'category')
    const category = catRaw ? CATEGORY[norm(catRaw)] ?? CATEGORY[catRaw.trim()] : 'sofa'
    if (!category) errors.push(`دسته‌ی «${catRaw}» شناخته نشد (مبل، صندلی، میز، ذخیره‌سازی).`)

    const statusRaw = cell(r, 'status')
    const status = statusRaw ? STATUS[norm(statusRaw)] ?? STATUS[statusRaw.trim()] : 'draft'
    if (!status) errors.push(`وضعیت «${statusRaw}» شناخته نشد (فعال یا پیش‌نویس).`)

    const dim = (f: ImportField) => {
      const v = cell(r, f)
      if (!v) return 0
      const n = parseNumber(v)
      if (!(n > 0)) errors.push(`${{ width: 'عرض', depth: 'عمق', height: 'ارتفاع' }[f as 'width']} معتبر نیست.`)
      return n
    }
    const width = dim('width'), depth = dim('depth'), height = dim('height')

    const sku = cell(r, 'sku')
    if (sku && !/^[A-Za-z0-9-]{3,}$/.test(sku)) errors.push('کد کالا فقط حرف انگلیسی، عدد و خط تیره است.')

    const input: ProductInput | null = errors.length
      ? null
      : {
          name, sku: sku || undefined, category: category!, collection: cell(r, 'collection') || 'بدون مجموعه', seats: cell(r, 'seats'),
          description: cell(r, 'description'), tags: cell(r, 'tags').split(/[|،;]/).map((t) => t.trim()).filter(Boolean),
          dimensions: width > 0 ? { width, depth, height } : undefined, status: status!, compatibleFabrics: [], images: [], referenceImages: [],
        }
    return { row: i + 2, input, errors, label: name || `سطر ${i + 2}` }
  })
  return { rows }
}

export const TEMPLATE_CSV = toCsv([
  ['نام', 'کد کالا', 'دسته', 'مجموعه', 'ظرفیت', 'عرض', 'عمق', 'ارتفاع', 'برچسب‌ها', 'وضعیت', 'توضیحات'],
  ['میلانو', 'MIL-320', 'مبل', 'آتلیه ۱۴۰۵', '۳ تا ۴ نفر', 220, 90, 85, 'مینیمال|مدرن|سه‌نفره', 'فعال', 'طراحی مینیمال و راحت'],
  ['اسکا', '', 'مبل', 'پیش‌نمایش ۱۴۰۶', '', '', '', '', 'اسکاندیناوی', 'پیش‌نویس', 'کد و ابعاد خالی هم مشکلی ندارد'],
])
