import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, EyeOff, FolderTree, Pencil, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { CategorySheet, POLICY_SHORT } from '@/components/Admin/catalog/CategorySheet'
import { ProductImage } from '@/components/Common/ProductImage'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { adminCatalogService } from '@/services/adminCatalog.service'
import type { AdminCategory, Product } from '@/types/models'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

interface Row {
  category: AdminCategory
  depth: number
  siblings: AdminCategory[]
  index: number
}

/** The tree flattened in display order, remembering each row's siblings so it can be moved up and down among them. */
function flatten(all: AdminCategory[]): Row[] {
  const byParent = new Map<string | null, AdminCategory[]>()
  for (const c of [...all].sort((a, b) => a.order - b.order)) {
    const key = all.some((x) => x.id === c.parentId) ? c.parentId : null
    byParent.set(key, [...(byParent.get(key) ?? []), c])
  }
  const out: Row[] = []
  const walk = (parent: string | null, depth: number) => {
    const siblings = byParent.get(parent) ?? []
    siblings.forEach((category, index) => {
      out.push({ category, depth, siblings, index })
      walk(category.id, depth + 1)
    })
  }
  walk(null, 0)
  return out
}

/** Products → "دسته‌بندی‌ها": the shop's categories, the order customers see them in, and what the AI is told about each. */
export function CategoriesPanel({ products }: { products: Product[] }) {
  const [all, setAll] = useState<AdminCategory[] | null>(null)
  const [sheet, setSheet] = useState<{ open: boolean; category: AdminCategory | null; parentId: string | null }>({ open: false, category: null, parentId: null })

  const load = useCallback(() => adminCatalogService.listCategories().then(setAll).catch(() => setAll([])), [])
  useEffect(() => { void load() }, [load])

  const rows = useMemo(() => flatten(all ?? []), [all])
  const cover = (c: AdminCategory) => c.image ?? products.find((p) => p.categoryId === c.id)?.images?.[0]

  const move = async (row: Row, by: -1 | 1) => {
    const ids = row.siblings.map((c) => c.id)
    const to = row.index + by
    if (to < 0 || to >= ids.length) return
    ;[ids[row.index], ids[to]] = [ids[to], ids[row.index]]
    try {
      setAll(await adminCatalogService.reorderCategories(ids))
    } catch (e) {
      toast.error('ترتیب عوض نشد', { description: e instanceof Error ? e.message : undefined })
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-label leading-relaxed text-text-secondary">
          مشتری در دو سؤال اول، از همین دسته‌ها انتخاب می‌کند و فقط محصولات همان دسته را می‌بیند. دسته‌ای که محصول فعال ندارد یا «پنهان» است نشان داده نمی‌شود. برای هر دسته می‌توانید بنویسید هوش مصنوعی چه چیزی دربارهٔ آن بداند.
        </p>
        <Button onClick={() => setSheet({ open: true, category: null, parentId: null })}><Plus aria-hidden /> دستهٔ جدید</Button>
      </div>

      {all === null && Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}

      {all && rows.length === 0 && (
        <Card>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon"><FolderTree aria-hidden /></EmptyMedia>
              <EmptyTitle>هنوز دسته‌بندی ندارید</EmptyTitle>
              <EmptyDescription>اولین دسته را بسازید (مثلاً «مبلمان») و محصولات را در آن بگذارید.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      )}

      <div className="flex flex-col gap-2">
        {rows.map((row) => {
          const c = row.category
          return (
            <Card key={c.id} className={cn('flex-row items-center gap-3 p-3', c.status === 'hidden' && 'opacity-70')} style={{ marginInlineStart: `${row.depth * 28}px` }}>
              <ProductImage src={cover(c)} className="size-14 shrink-0 rounded-sm" />
              <button type="button" onClick={() => setSheet({ open: true, category: c, parentId: null })} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1 text-start">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-body font-bold">{c.name}</span>
                  {c.status === 'hidden' && <Badge variant="outline" className="gap-1"><EyeOff className="size-3" aria-hidden /> پنهان</Badge>}
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-text-muted">
                  <span>{toFa(c.productCount)} محصول</span>
                  {c.childCount > 0 && <span>{toFa(c.childCount)} زیردسته</span>}
                  <span>مبل‌های موجود: {POLICY_SHORT[c.ai.existing]}</span>
                  {!c.ai.brief && !c.ai.placement && !c.ai.scale && <span className="text-warning">راهنمای هوش مصنوعی خالی است</span>}
                </span>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                <Button variant="ghost" size="icon-sm" aria-label={`بالا بردن ${c.name}`} disabled={row.index === 0} onClick={() => move(row, -1)}><ArrowUp aria-hidden /></Button>
                <Button variant="ghost" size="icon-sm" aria-label={`پایین بردن ${c.name}`} disabled={row.index === row.siblings.length - 1} onClick={() => move(row, 1)}><ArrowDown aria-hidden /></Button>
                <Button variant="ghost" size="icon-sm" aria-label={`افزودن زیردسته به ${c.name}`} disabled={row.depth >= 2} onClick={() => setSheet({ open: true, category: null, parentId: c.id })}><Plus aria-hidden /></Button>
                <Button variant="outline" size="sm" onClick={() => setSheet({ open: true, category: c, parentId: null })}><Pencil data-icon="inline-start" aria-hidden /> ویرایش</Button>
              </div>
            </Card>
          )
        })}
      </div>

      <CategorySheet
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
        category={sheet.category}
        all={all ?? []}
        products={products}
        defaultParentId={sheet.parentId}
        onSaved={() => void load()}
      />
    </div>
  )
}
