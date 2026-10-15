import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useNavigate } from 'react-router-dom'
import { Layers, Plus, Search, SwatchBook } from 'lucide-react'
import { AdminPage } from '@/components/Admin/AdminPage'
import { FabricSheet } from '@/components/Admin/catalog/FabricSheet'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { adminCatalogService } from '@/services/adminCatalog.service'
import { fabricSwatchStyle } from '@/lib/catalog'
import type { Fabric, FabricCollection } from '@/types/models'
import { toFa } from '@/utils/format'

export function FabricsPage() {
  const navigate = useNavigate()
  const [fabrics, setFabrics] = useState<Fabric[] | null>(null)
  const [collections, setCollections] = useState<FabricCollection[]>([])
  const [query, setQuery] = useState('')
  const [collection, setCollection] = useState('all')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<Fabric | null>(null)

  useEffect(() => {
    adminCatalogService.listFabrics().then(setFabrics)
    adminCatalogService.listCollections().then(setCollections)
  }, [])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (fabrics ?? []).filter(
      (f) => (collection === 'all' || (collection === 'none' ? !f.collectionId : f.collectionId === collection)) && (!q || [f.name, f.code, f.hex].some((v) => v.toLowerCase().includes(q)))
    )
  }, [fabrics, query, collection])

  const open = (f: Fabric | null) => { setEditing(f); setSheetOpen(true) }
  const [params, setParams] = useSearchParams()
  const wanted = params.get('edit')
  useEffect(() => {
    if (!wanted || !fabrics) return
    const f = fabrics.find((x) => x.id === wanted)
    if (f) { setEditing(f); setSheetOpen(true) }
    setParams({}, { replace: true })
  }, [wanted, fabrics, setParams])
  const upsert = (f: Fabric) => setFabrics((l) => (l?.some((x) => x.id === f.id) ? l.map((x) => (x.id === f.id ? f : x)) : [...(l ?? []), f]))
  const countIn = (id: string) => (fabrics ?? []).filter((f) => f.collectionId === id).length
  const loose = (fabrics ?? []).filter((f) => !collections.some((c) => c.id === f.collectionId)).length
  const nameOf = (id: string) => collections.find((c) => c.id === id)?.name

  return (
    <AdminPage
      title="پارچه‌ها"
      description={fabrics ? `${toFa(fabrics.length)} پارچه در ${toFa(collections.length)} کلکسیون` : 'در حال بارگذاری…'}
      actions={
        <>
          <Button variant="outline" onClick={() => navigate('/admin/collections')}><Layers aria-hidden /> کلکسیون‌ها</Button>
          <Button onClick={() => open(null)}><Plus aria-hidden /> پارچه‌ی جدید</Button>
        </>
      }
    >
      <div data-anim="block" className="flex flex-col gap-4">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-text-muted" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جستجوی نام یا کد پارچه…" aria-label="جستجوی پارچه" className="h-11 ps-11" />
        </div>
        <ToggleGroup type="single" value={collection} onValueChange={(v) => v && setCollection(v)} spacing={2} aria-label="فیلتر کلکسیون" className="w-full flex-wrap">
          <ToggleGroupItem value="all" variant="chip">همه ({toFa(fabrics?.length ?? 0)})</ToggleGroupItem>
          {collections.map((c) => <ToggleGroupItem key={c.id} value={c.id} variant="chip">{c.name} ({toFa(countIn(c.id))})</ToggleGroupItem>)}
          {loose > 0 && <ToggleGroupItem value="none" variant="chip">بدون کلکسیون ({toFa(loose)})</ToggleGroupItem>}
        </ToggleGroup>
      </div>

      <div data-anim="block" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {fabrics === null && Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-56 rounded-xl" />)}
        {rows.map((f) => (
          <button key={f.id} type="button" onClick={() => open(f)} className="group flex flex-col gap-3 rounded-xl border border-border-soft bg-card p-3 text-start shadow-xs transition-shadow hover:shadow-md">
            <span className="block h-28 rounded-lg border border-border-soft" style={fabricSwatchStyle(f)} aria-hidden />
            <span className="flex flex-col gap-1">
              <span className="text-body font-bold">{f.name}</span>
              <span className="flex items-center justify-between text-caption text-text-muted"><bdi dir="ltr">{f.code}</bdi><bdi dir="ltr">{f.hex}</bdi></span>
              {nameOf(f.collectionId) && <span className="truncate text-caption text-text-secondary">{nameOf(f.collectionId)}</span>}
            </span>
            <span className="flex min-h-6 flex-wrap gap-1">
              {f.properties.antiStain && <Badge variant="secondary">ضد لک</Badge>}
              {f.properties.petFriendly && <Badge variant="secondary">حیوان خانگی</Badge>}
              {(f.textures?.length ?? 0) === 0 && <Badge variant="outline" className="text-warning">بدون عکس بافت</Badge>}
            </span>
          </button>
        ))}
        {fabrics && (
          <button type="button" onClick={() => open(null)} className="flex min-h-56 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-surface-soft text-label font-semibold text-text-secondary transition-colors hover:bg-accent">
            <Plus className="size-6" aria-hidden /> افزودن پارچه
          </button>
        )}
      </div>

      {fabrics && rows.length === 0 && (
        <Card>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon"><SwatchBook aria-hidden /></EmptyMedia>
              <EmptyTitle>پارچه‌ای پیدا نشد</EmptyTitle>
              <EmptyDescription>جستجو یا کلکسیون را تغییر دهید، یا پارچه‌ی جدید اضافه کنید.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      )}

      <FabricSheet
        open={sheetOpen}
        fabric={editing}
        collections={collections}
        defaultCollectionId={collection !== 'all' && collection !== 'none' ? collection : undefined}
        onOpenChange={setSheetOpen}
        onSaved={upsert}
        onDeleted={(id) => setFabrics((l) => l?.filter((f) => f.id !== id) ?? l)}
      />
    </AdminPage>
  )
}
