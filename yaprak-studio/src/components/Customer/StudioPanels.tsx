import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { ChoiceChips } from '@/components/Customer/ChoiceChips'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { popOnce } from '@/lib/motion'
import type { Fabric, Product, ShopCategory } from '@/types/models'
import { pickableCategories, productsInCategory } from '@/lib/categories'
import { ProductImage } from '@/components/Common/ProductImage'
import { fabricSwatchStyle, formatSize, productCover } from '@/lib/catalog'
import { cn } from '@/lib/utils'

type Layout = 'sheet' | 'panel'

interface SofaPickerProps {
  products: Product[] | null
  selectedId: string
  onSelect: (id: string) => void
  layout: Layout
  /** When given, a row of kind chips filters the list (starting with what the customer asked for). */
  categories?: ShopCategory[]
  initialCategoryId?: string
}

export function SofaPicker({ products, selectedId, onSelect, layout, categories = [], initialCategoryId }: SofaPickerProps) {
  const [kind, setKind] = useState(initialCategoryId ?? '')
  const kinds = pickableCategories(categories)
  const selected = products?.find((p) => p.id === selectedId)
  // the chosen sofa always stays in the list, whatever the filter says
  const shown = products && kind ? [...productsInCategory(products, categories, kind), ...products.filter((p) => p.id === selectedId && !productsInCategory(products, categories, kind).some((x) => x.id === p.id))] : products
  const wrap = layout === 'sheet' ? 'grid grid-cols-2 gap-3 sm:grid-cols-3' : 'grid grid-cols-2 gap-3'

  return (
    <section className="flex flex-col gap-4" aria-label="انتخاب مبل">
      {kinds.length > 1 && (
        <ChoiceChips mode="single" label="نوع مبل" size="sm" value={kind} onChange={setKind} options={[{ value: '', label: 'همه' }, ...kinds.map((c) => ({ value: c.id, label: c.name }))]} />
      )}
      <div className={wrap}>
        {products === null
          ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-36 w-full rounded-lg" />)
          : (shown ?? []).map((p) => {
              const active = p.id === selectedId
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={(e) => { onSelect(p.id); popOnce(e.currentTarget) }}
                  className={cn(
                    'group relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-lg border bg-card text-start transition-colors',
                    'w-full',
                    active ? 'border-2 border-brand-green' : 'border-border-soft hover:border-border'
                  )}
                >
                  <ProductImage src={productCover(p)} className="aspect-[4/3] w-full" />
                  {active && (
                    <span className="absolute end-2 top-2 flex size-6 items-center justify-center rounded-full bg-brand-green text-white">
                      <Check className="size-3.5" aria-hidden />
                    </span>
                  )}
                  <span className="flex flex-col gap-1 p-3">
                    <span className="text-body font-bold">{p.name}</span>
                    {formatSize(p, 'wd') && <span className="text-caption text-text-muted">{formatSize(p, 'wd')} سانتی‌متر</span>}
                  </span>
                </button>
              )
            })}
      </div>
      {selected && (
        <p className="rounded-sm bg-surface-soft p-3 text-label leading-relaxed text-text-secondary">
          <span className="font-bold text-text-primary">{selected.name}</span> · {selected.seats}. {selected.description}
        </p>
      )}
    </section>
  )
}

const PROPERTY_BADGES: { key: 'antiStain' | 'petFriendly' | 'waterResistant'; label: string }[] = [
  { key: 'antiStain', label: 'ضد لک' },
  { key: 'petFriendly', label: 'مناسب حیوان خانگی' },
  { key: 'waterResistant', label: 'مقاوم در برابر آب' },
]

interface FabricPickerProps {
  fabrics: Fabric[] | null
  visible: Fabric[]
  selectedId: string
  onSelect: (id: string) => void
  filters: string[]
  onFiltersChange: (value: string[]) => void
}

export function FabricPicker({ fabrics, visible, selectedId, onSelect, filters, onFiltersChange }: FabricPickerProps) {
  const selected = fabrics?.find((f) => f.id === selectedId)
  // a filter is offered only when at least one fabric really has that property (the catalog may not say)
  const filterOptions = [
    { value: 'antiStain', label: 'ضد لک' },
    { value: 'petFriendly', label: 'مناسب حیوان خانگی' },
  ].filter((o) => fabrics?.some((f) => f.properties[o.value as 'antiStain' | 'petFriendly']))

  return (
    <section className="flex flex-col gap-4" aria-label="انتخاب پارچه">
      {selected ? (
        <div className="flex items-center gap-3 rounded-xl border border-border-soft bg-surface-soft p-3">
          <span className="size-12 shrink-0 rounded-lg border border-border-soft shadow-xs" style={fabricSwatchStyle(selected)} aria-hidden />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="truncate text-body-lg font-bold">{selected.name}</h3>
              <bdi dir="ltr" className="shrink-0 text-caption text-text-muted">{selected.code}</bdi>
            </div>
            <div className="flex flex-wrap gap-1">
              {PROPERTY_BADGES.filter((b) => selected.properties[b.key]).map((b) => (
                <Badge key={b.key} variant="secondary">{b.label}</Badge>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <Skeleton className="h-[4.5rem] rounded-xl" />
      )}

      {filterOptions.length > 0 && <ChoiceChips mode="multiple" label="فیلتر پارچه" size="sm" value={filters} onChange={onFiltersChange} options={filterOptions} />}

      {/* fixed-size tiles that wrap, so the swatches stay small and readable on a phone, a tablet and the side panel alike */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,5.25rem))] justify-start gap-x-3 gap-y-4" role="radiogroup" aria-label="رنگ پارچه">
        {fabrics === null
          ? Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="aspect-square w-full rounded-xl" />)
          : visible.map((f) => {
              const active = f.id === selectedId
              return (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={`${f.name} ${f.code}`}
                  onClick={(e) => { onSelect(f.id); popOnce(e.currentTarget) }}
                  className="group flex cursor-pointer flex-col items-center gap-1.5 text-center"
                >
                  <span
                    className={cn(
                      'relative block aspect-square w-full overflow-hidden rounded-xl border-2 transition-[box-shadow,border-color,transform] duration-150 group-active:scale-95',
                      active ? 'border-brand-green shadow-[0_0_0_3px_rgba(31,61,46,0.15)]' : 'border-border-soft group-hover:border-border-default'
                    )}
                    style={fabricSwatchStyle(f)}
                  >
                    {active && (
                      <span className="absolute end-1 top-1 flex size-5 items-center justify-center rounded-full bg-brand-green text-white shadow-xs">
                        <Check className="size-3" aria-hidden />
                      </span>
                    )}
                  </span>
                  <span className={cn('line-clamp-1 w-full text-[11px] leading-tight', active ? 'font-bold text-text-primary' : 'text-text-secondary')}>{f.name}</span>
                </button>
              )
            })}
      </div>
      {fabrics && visible.length === 0 && <p className="text-label text-text-muted">با این فیلترها پارچه‌ای پیدا نشد. یکی از فیلترها را بردارید.</p>}
    </section>
  )
}

const NOTE_SUGGESTIONS = ['فاصله از دیوار ۴۰ سانتی‌متر', 'فرش بدون تغییر بماند', 'میز جلوی مبل حفظ شود', 'نور پنجره بیشتر دیده شود']

interface NotesFieldProps {
  notes: string
  onChange: (value: string) => void
}

export function NotesField({ notes, onChange }: NotesFieldProps) {
  const add = (text: string) => {
    if (notes.includes(text)) return
    onChange(notes.trim() ? `${notes.trim()}؛ ${text}` : text)
  }

  return (
    <section className="flex flex-col gap-4" aria-label="ملاحظات چیدمان">
      <Textarea
        value={notes}
        onChange={(e) => onChange(e.target.value)}
        rows={4}
        aria-label="ملاحظات چیدمان"
        placeholder="مثلاً: مبل زیر پنجره قرار بگیرد"
        className="min-h-28 resize-none rounded-sm bg-card p-4 text-body leading-relaxed"
      />
      <div className="flex flex-col gap-2">
        <span className="text-caption text-text-muted">پیشنهاد سریع</span>
        <div className="flex flex-wrap gap-2">
          {NOTE_SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              className="inline-flex min-h-10 items-center gap-1 rounded-full border border-border bg-card px-3 text-caption font-semibold transition-colors hover:bg-accent"
            >
              <Plus className="size-3.5" aria-hidden /> {s}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
