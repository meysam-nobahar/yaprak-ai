import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Archive, FileUp, MoreHorizontal, PackageOpen, Pencil, Plus, RotateCcw, Search } from 'lucide-react'
import { toast } from 'sonner'
import { AdminPage } from '@/components/Admin/AdminPage'
import { ToneBadge } from '@/components/Admin/ToneBadge'
import { ProductImportDialog } from '@/components/Admin/catalog/ProductImportDialog'
import { CategoriesPanel } from '@/components/Admin/catalog/CategoriesPanel'
import { ProductSheet, STATUS_LABEL } from '@/components/Admin/catalog/ProductSheet'
import { ProductImage } from '@/components/Common/ProductImage'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { adminCatalogService } from '@/services/adminCatalog.service'
import { formatSize, productCover } from '@/lib/catalog'
import type { Tone } from '@/types/admin'
import type { AdminCategory, Fabric, FabricCollection, Product } from '@/types/models'
import { toFa } from '@/utils/format'

const STATUS_TONE: Record<Product['status'], Tone> = { active: 'green', draft: 'amber', archived: 'gray' }
type Filter = Product['status'] | 'all'

export function ProductsPage() {
  const [products, setProducts] = useState<Product[] | null>(null)
  const [fabrics, setFabrics] = useState<Fabric[]>([])
  const [collections, setCollections] = useState<FabricCollection[]>([])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [view, setView] = useState<'products' | 'categories'>('products')
  const [categories, setCategories] = useState<AdminCategory[]>([])

  useEffect(() => {
    adminCatalogService.listProducts().then(setProducts)
    adminCatalogService.listFabrics().then(setFabrics)
    adminCatalogService.listCollections().then(setCollections)
    adminCatalogService.listCategories().then(setCategories).catch(() => undefined)
  }, [view])

  const count = (s: Filter) => (products ?? []).filter((p) => s === 'all' || p.status === s).length

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (products ?? []).filter(
      (p) => (filter === 'all' || p.status === filter) && (!q || [p.name, p.sku, p.collection, ...p.tags].some((v) => v.toLowerCase().includes(q)))
    )
  }, [products, query, filter])

  const categoryName = (p: Product) => categories.find((c) => c.id === p.categoryId)?.name ?? '—'

  const switcher = (
    <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v as typeof view)} spacing={2} aria-label="بخش" className="w-fit">
      <ToggleGroupItem value="products" variant="chip">محصولات</ToggleGroupItem>
      <ToggleGroupItem value="categories" variant="chip">دسته‌بندی‌ها ({toFa(categories.length)})</ToggleGroupItem>
    </ToggleGroup>
  )

  const open = (p: Product | null) => { setEditing(p); setSheetOpen(true) }
  const [params, setParams] = useSearchParams()
  const wanted = params.get('edit')
  useEffect(() => {
    if (!wanted || !products) return
    const p = products.find((x) => x.id === wanted)
    if (p) { setEditing(p); setSheetOpen(true) }
    setParams({}, { replace: true })
  }, [wanted, products, setParams])
  const upsert = (p: Product) => setProducts((l) => (l?.some((x) => x.id === p.id) ? l.map((x) => (x.id === p.id ? p : x)) : [p, ...(l ?? [])]))

  const toggleArchive = async (p: Product) => {
    const next = p.status === 'archived' ? 'draft' : 'archived'
    upsert(await adminCatalogService.setProductStatus(p.id, next))
    toast.success(next === 'archived' ? `«${p.name}» بایگانی شد` : `«${p.name}» به پیش‌نویس برگشت`)
  }

  const menu = (p: Product) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`گزینه‌های ${p.name}`}><MoreHorizontal aria-hidden /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onSelect={() => open(p)}><Pencil aria-hidden /> ویرایش</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => toggleArchive(p)}>{p.status === 'archived' ? <><RotateCcw aria-hidden /> بازگرداندن</> : <><Archive aria-hidden /> بایگانی</>}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  const tagsOf = (p: Product) => (
    <span className="flex flex-wrap gap-1">
      {p.tags.slice(0, 2).map((t) => <Badge key={t} variant="outline">{t}</Badge>)}
      {p.tags.length > 2 && <Badge variant="outline">+{toFa(p.tags.length - 2)}</Badge>}
    </span>
  )

  if (view === 'categories') {
    return (
      <AdminPage title="محصولات" description="دسته‌بندی‌ها و راهنمای هوش مصنوعی هر دسته">
        <div data-anim="block" className="flex flex-col gap-5">
          {switcher}
          <CategoriesPanel products={products ?? []} />
        </div>
      </AdminPage>
    )
  }

  return (
    <AdminPage
      title="محصولات"
      description={products ? `${toFa(products.length)} محصول · ${toFa(count('active'))} فعال · ${toFa(count('draft'))} پیش‌نویس` : 'در حال بارگذاری…'}
      actions={
        <>
          <Button variant="outline" onClick={() => setImportOpen(true)}><FileUp aria-hidden /> افزودن چند محصول</Button>
          <Button onClick={() => open(null)}><Plus aria-hidden /> محصول جدید</Button>
        </>
      }
    >
      <div data-anim="block" className="flex flex-col gap-4">
        {switcher}
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-text-muted" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جستجوی نام، کد، مجموعه یا برچسب…" aria-label="جستجوی محصول" className="h-11 ps-11" />
        </div>
        <ToggleGroup type="single" value={filter} onValueChange={(v) => v && setFilter(v as Filter)} spacing={2} aria-label="فیلتر وضعیت" className="w-full flex-wrap">
          {([['all', 'همه'], ['active', 'فعال'], ['draft', 'پیش‌نویس'], ['archived', 'بایگانی']] as const).map(([v, l]) => (
            <ToggleGroupItem key={v} value={v} variant="chip">{l} ({toFa(count(v))})</ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <Card data-anim="block" className="hidden gap-0 overflow-hidden py-0 md:flex">
        <Table>
          <TableHeader>
            <TableRow className="bg-surface-soft hover:bg-surface-soft">
              <TableHead className="h-12 px-5">محصول</TableHead>
              <TableHead>کد</TableHead>
              <TableHead>دسته</TableHead>
              <TableHead>اندازه (سانتی‌متر)</TableHead>
              <TableHead>برچسب‌ها</TableHead>
              <TableHead>وضعیت</TableHead>
              <TableHead className="w-12"><span className="sr-only">عملیات</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products === null && Array.from({ length: 4 }, (_, i) => <TableRow key={i}><TableCell colSpan={7} className="p-4"><Skeleton className="h-12" /></TableCell></TableRow>)}
            {rows.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="px-5 py-3">
                  <button type="button" onClick={() => open(p)} className="flex items-center gap-3 text-start">
                    <ProductImage src={productCover(p)} className="size-12 rounded-sm" />
                    <span className="flex flex-col"><span className="text-body font-bold">{p.name}</span><span className="text-caption text-text-muted">{p.collection}</span></span>
                  </button>
                </TableCell>
                <TableCell><bdi dir="ltr" className="text-label">{p.sku}</bdi></TableCell>
                <TableCell>{categoryName(p)}</TableCell>
                <TableCell className="text-label">{formatSize(p) ?? <span className="text-text-muted">—</span>}</TableCell>
                <TableCell>{tagsOf(p)}</TableCell>
                <TableCell><ToneBadge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</ToneBadge></TableCell>
                <TableCell>{menu(p)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <div data-anim="block" className="grid gap-3 md:hidden">
        {products === null && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        {rows.map((p) => (
          <Card key={p.id} className="flex-row items-center gap-3 p-3">
            <button type="button" onClick={() => open(p)} className="flex min-w-0 flex-1 items-center gap-3 text-start">
              <ProductImage src={productCover(p)} className="size-16 shrink-0 rounded-sm" />
              <span className="flex min-w-0 flex-col gap-1">
                <span className="truncate text-body font-bold">{p.name}</span>
                <span className="text-caption text-text-muted"><bdi dir="ltr">{p.sku}</bdi>{p.categoryId && categories.some((c) => c.id === p.categoryId) ? <> · {categoryName(p)}</> : <span className="text-warning-strong"> · بدون دسته</span>}</span>
                <ToneBadge tone={STATUS_TONE[p.status]} className="w-fit">{STATUS_LABEL[p.status]}</ToneBadge>
              </span>
            </button>
            {menu(p)}
          </Card>
        ))}
      </div>

      {products && rows.length === 0 && (
        <Card>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon"><PackageOpen aria-hidden /></EmptyMedia>
              <EmptyTitle>{products.length === 0 ? 'هنوز محصولی ندارید' : 'محصولی پیدا نشد'}</EmptyTitle>
              <EmptyDescription>{products.length === 0 ? 'یک محصول اضافه کنید یا چند عکس را یک‌جا بارگذاری کنید.' : 'جستجو یا فیلتر را تغییر دهید.'}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      )}

      <ProductSheet
        open={sheetOpen}
        product={editing}
        fabrics={fabrics}
        categories={categories}
        collections={collections}
        productCollections={[...new Set((products ?? []).map((p) => p.collection))]}
        existingSkus={(products ?? []).map((p) => p.sku)}
        onOpenChange={setSheetOpen}
        onSaved={upsert}
      />
      <ProductImportDialog open={importOpen} onOpenChange={setImportOpen} onImported={(created) => setProducts((l) => [...created, ...(l ?? [])])} />
    </AdminPage>
  )
}
