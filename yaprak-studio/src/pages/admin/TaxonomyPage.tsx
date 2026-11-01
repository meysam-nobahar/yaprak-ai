import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AdminPage } from '@/components/Admin/AdminPage'
import { CategoriesPanel } from '@/components/Admin/catalog/CategoriesPanel'
import { TagsPanel } from '@/components/Admin/catalog/TagsPanel'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { adminCatalogService } from '@/services/adminCatalog.service'
import type { Product } from '@/types/models'

type View = 'categories' | 'tags'

/** One place for the words the shop sorts things by: the category tree customers choose from, and the tags on products and customers. */
export function TaxonomyPage() {
  const [params, setParams] = useSearchParams()
  const view: View = params.get('tab') === 'tags' ? 'tags' : 'categories'
  const [products, setProducts] = useState<Product[]>([])

  useEffect(() => { adminCatalogService.listProducts().then(setProducts).catch(() => undefined) }, [])

  return (
    <AdminPage title="دسته‌بندی و برچسب‌ها" description="دسته‌ها را بسازید، ویرایش و حذف کنید؛ برچسب‌های محصول و مشتری را یک‌جا مدیریت کنید.">
      <div data-anim="block" className="flex flex-col gap-5">
        <ToggleGroup type="single" value={view} onValueChange={(v) => v && setParams(v === 'tags' ? { tab: 'tags' } : {}, { replace: true })} spacing={2} aria-label="بخش" className="w-fit">
          <ToggleGroupItem value="categories" variant="chip">دسته‌بندی‌ها</ToggleGroupItem>
          <ToggleGroupItem value="tags" variant="chip">برچسب‌ها</ToggleGroupItem>
        </ToggleGroup>
        {view === 'categories' ? <CategoriesPanel products={products} /> : <TagsPanel />}
      </div>
    </AdminPage>
  )
}
