import { useEffect, useMemo, useState } from 'react'
import { NotebookPen, Palette, Sofa, Sparkles } from 'lucide-react'
import { FabricPicker, NotesField, SofaPicker } from '@/components/Customer/StudioPanels'
import { ProductImage } from '@/components/Common/ProductImage'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { fabricSwatchStyle, productCover } from '@/lib/catalog'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'
import type { Fabric, Product } from '@/types/models'

export interface RefineDraft {
  productId: string
  fabricId: string
  notes: string
}

interface RefineDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  products: Product[] | null
  fabrics: Fabric[] | null
  /** What the version on screen was built with; the draft starts here. */
  base: RefineDraft
  nextVersion: number
  onSubmit: (draft: RefineDraft) => void
}

const TABS = [
  { value: 'sofa', label: 'مدل مبل', icon: Sofa },
  { value: 'fabric', label: 'پارچه', icon: Palette },
  { value: 'notes', label: 'ملاحظات', icon: NotebookPen },
] as const

/** Pop-up (desktop) / bottom sheet (phone) where the customer changes sofa, fabric or notes and builds a new version. */
export function RefineDialog({ open, onOpenChange, products, fabrics, base, nextVersion, onSubmit }: RefineDialogProps) {
  const isDesktop = useIsDesktop()
  const [draft, setDraft] = useState<RefineDraft>(base)
  const [tab, setTab] = useState<string>('fabric')
  const [filters, setFilters] = useState<string[]>([])

  // Every time the dialog opens, start from the version on screen.
  useEffect(() => {
    if (open) {
      setDraft(base)
      setFilters([])
    }
  }, [open, base])

  const product = products?.find((p) => p.id === draft.productId)
  const fabric = fabrics?.find((f) => f.id === draft.fabricId)

  const visibleFabrics = useMemo(
    () =>
      (fabrics ?? []).filter(
        (f) =>
          (!product || product.compatibleFabrics.length === 0 || product.compatibleFabrics.includes(f.id)) &&
          (!filters.includes('antiStain') || f.properties.antiStain) &&
          (!filters.includes('petFriendly') || f.properties.petFriendly)
      ),
    [fabrics, product, filters]
  )

  const changed = {
    sofa: draft.productId !== base.productId,
    fabric: draft.fabricId !== base.fabricId,
    notes: draft.notes.trim() !== base.notes.trim(),
  }
  const changeCount = Object.values(changed).filter(Boolean).length

  const pickProduct = (productId: string) => {
    const next = products?.find((p) => p.id === productId)
    const ok = !next || next.compatibleFabrics.length === 0 || next.compatibleFabrics.includes(draft.fabricId)
    setDraft((d) => ({ ...d, productId, fabricId: ok ? d.fabricId : (fabrics?.find((f) => next?.compatibleFabrics.includes(f.id))?.id ?? d.fabricId) }))
  }

  const body = (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-col gap-1 px-5 pb-3 pt-5 sm:px-6 sm:pt-6">
        <h2 className="flex items-center gap-2 text-h3 font-bold">
          <span className="flex size-9 items-center justify-center rounded-full bg-brand-green text-white"><Sparkles className="size-[18px]" aria-hidden /></span>
          ویرایش پیش‌نمایش
        </h2>
        <p className="text-caption text-text-muted">تغییر بدهید و نسخه‌ی جدیدی روی همین اتاق بسازید؛ نسخه‌های قبلی می‌مانند.</p>
      </header>

      <Tabs value={tab} onValueChange={setTab} dir="rtl" className="min-h-0 flex-1 gap-0">
        <TabsList variant="line" className="mx-5 grid h-12 grid-cols-3 border-b border-border-soft p-0 sm:mx-6">
          {TABS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className="relative h-12 gap-2">
              <Icon className="size-4" aria-hidden /> {label}
              {changed[value] && <span aria-label="تغییر کرده" className="absolute end-3 top-2.5 size-2 rounded-full bg-brand-green" />}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 scrollbar-none sm:px-6">
          <TabsContent value="sofa" className="mt-0">
            <SofaPicker products={products} selectedId={draft.productId} onSelect={pickProduct} layout="panel" />
          </TabsContent>
          <TabsContent value="fabric" className="mt-0">
            <FabricPicker fabrics={fabrics} visible={visibleFabrics} selectedId={draft.fabricId} onSelect={(fabricId) => setDraft((d) => ({ ...d, fabricId }))} filters={filters} onFiltersChange={setFilters} />
          </TabsContent>
          <TabsContent value="notes" className="mt-0">
            <NotesField notes={draft.notes} onChange={(notes) => setDraft((d) => ({ ...d, notes }))} />
          </TabsContent>
        </div>
      </Tabs>

      <footer className="flex flex-col gap-3 border-t border-border-soft bg-surface px-5 pb-safe pt-4 sm:px-6 sm:pb-5">
        <div className="flex items-center gap-3">
          {product && <ProductImage src={productCover(product)} className="size-12 shrink-0 rounded-lg" />}
          <div className="flex min-w-0 flex-1 flex-col leading-tight">
            <span className="truncate text-body font-bold">{product?.name ?? '—'}</span>
            <span className="truncate text-caption text-text-secondary">{fabric?.name ?? '—'}</span>
          </div>
          {fabric && <span className="size-9 shrink-0 rounded-full border-2 border-white shadow-sm ring-1 ring-border-default" style={fabricSwatchStyle(fabric)} aria-hidden />}
        </div>
        <Button size="lg" className="w-full" disabled={changeCount === 0} onClick={() => onSubmit(draft)}>
          <Sparkles data-icon="inline-start" aria-hidden />
          {changeCount === 0 ? 'ابتدا یک تغییر بدهید' : `ساخت نسخه‌ی ${toFa(nextVersion)} (${toFa(changeCount)} تغییر)`}
        </Button>
      </footer>
    </div>
  )

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent dir="rtl" lang="fa" className={cn('flex h-[min(86dvh,760px)] max-w-2xl flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-2xl')}>
          <DialogTitle className="sr-only">ویرایش پیش‌نمایش</DialogTitle>
          <DialogDescription className="sr-only">تغییر مدل مبل، پارچه یا ملاحظات و ساخت نسخه‌ی جدید</DialogDescription>
          {body}
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent dir="rtl" lang="fa" className="h-[92dvh] gap-0 rounded-t-2xl">
        <DrawerTitle className="sr-only">ویرایش پیش‌نمایش</DrawerTitle>
        <DrawerDescription className="sr-only">تغییر مدل مبل، پارچه یا ملاحظات و ساخت نسخه‌ی جدید</DrawerDescription>
        {body}
      </DrawerContent>
    </Drawer>
  )
}
