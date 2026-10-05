import { Check, Plus } from 'lucide-react'
import { ChoiceChips } from '@/components/Customer/ChoiceChips'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { popOnce } from '@/lib/motion'
import type { Fabric, Product } from '@/types/models'
import { toFa } from '@/utils/format'
import { ProductImage } from '@/components/Common/ProductImage'
import { fabricSwatchStyle, formatSize, productCover } from '@/lib/catalog'
import { cn } from '@/lib/utils'

type Layout = 'sheet' | 'panel'

interface SofaPickerProps {
  products: Product[] | null
  selectedId: string
  onSelect: (id: string) => void
  layout: Layout
}

export function SofaPicker({ products, selectedId, onSelect, layout }: SofaPickerProps) {
  const selected = products?.find((p) => p.id === selectedId)
  const wrap = layout === 'sheet' ? '-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 scrollbar-none' : 'grid grid-cols-2 gap-3'

  return (
    <section className="flex flex-col gap-4" aria-label="انتخاب مبل">
      <div className={wrap}>
        {products === null
          ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-36 w-40 shrink-0 rounded-lg" />)
          : products.map((p) => {
              const active = p.id === selectedId
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={(e) => { onSelect(p.id); popOnce(e.currentTarget) }}
                  className={cn(
                    'group relative flex shrink-0 snap-start flex-col overflow-hidden rounded-lg border bg-card text-start transition-colors',
                    layout === 'sheet' ? 'w-40' : 'w-full',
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

  return (
    <section className="flex flex-col gap-4" aria-label="انتخاب پارچه">
      {selected ? (
        <div className="flex items-center gap-4 rounded-lg border border-border-soft bg-surface-soft p-3">
          <span className="size-14 shrink-0 rounded-full border border-border shadow-xs" style={fabricSwatchStyle(selected)} aria-hidden />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="truncate text-body-lg font-bold">{selected.name}</h3>
              <bdi dir="ltr" className="shrink-0 text-caption text-text-muted">{selected.code}</bdi>
            </div>
            <div className="flex flex-wrap gap-1">
              {PROPERTY_BADGES.filter((b) => selected.properties[b.key]).map((b) => (
                <Badge key={b.key} variant="secondary">{b.label}</Badge>
              ))}
              <Badge variant="outline">مقاومت {toFa(selected.properties.durability)} از {toFa(5)}</Badge>
            </div>
          </div>
        </div>
      ) : (
        <Skeleton className="h-20 rounded-lg" />
      )}

      <div className="grid grid-cols-5 gap-3" role="radiogroup" aria-label="رنگ پارچه">
        {fabrics === null
          ? Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="aspect-square w-full rounded-full" />)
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
                  className={cn('relative aspect-square w-full rounded-full border-2 transition-shadow', active ? 'border-text-primary ring-2 ring-card ring-offset-2' : 'border-card shadow-xs')}
                  style={fabricSwatchStyle(f)}
                >
                  {active && <Check className="absolute inset-0 m-auto size-5 text-white drop-shadow" aria-hidden />}
                </button>
              )
            })}
      </div>
      {fabrics && visible.length === 0 && <p className="text-label text-text-muted">با این فیلترها پارچه‌ای پیدا نشد. یکی از فیلترها را بردارید.</p>}

      <ChoiceChips
        mode="multiple"
        label="فیلتر پارچه"
        size="sm"
        value={filters}
        onChange={onFiltersChange}
        options={[
          { value: 'antiStain', label: 'ضد لک' },
          { value: 'petFriendly', label: 'مناسب حیوان خانگی' },
        ]}
      />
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
