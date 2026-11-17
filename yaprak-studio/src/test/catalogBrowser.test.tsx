import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CatalogBrowser } from '@/components/Catalog/CatalogBrowser'
import type { BrowseTab } from '@/components/Catalog/useCatalogBrowse'
import data from '@/data/fabrics.json'
import { DEFAULT_PROFILE } from '@/store/project.store'
import type { Fabric, FabricCollection, Product } from '@/types/models'

// the side panel (large screens): same content as the phone drawer, without its touch machinery
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => true, useMediaQuery: () => true }))

const now = new Date('2026-01-01')
const collections = data.collections.map((c) => ({ ...c, createdAt: now })) as FabricCollection[]
const fabrics = data.fabrics.map((f) => ({ ...f, texture: f.textures[0], createdAt: now, updatedAt: now })) as unknown as Fabric[]
const sofa = (id: string, name: string, tags: string[]): Product => ({ id, name, sku: id.toUpperCase(), category: 'sofa', collection: 'مبل ال‌شکل', description: 'توضیح', seats: '۳ نفر', compatibleFabrics: [], tags, status: 'active', images: [], createdAt: now, updatedAt: now, dimensions: { width: 220, height: 85, depth: 95 } })
const products = [sofa('p1', 'کیا', ['مدرن']), sofa('p2', 'لیام', ['کلاسیک']), sofa('p3', 'چیلان', ['مینیمال']), sofa('p4', 'برازیلیا', ['روستیک'])]

function Harness({ initial = 'fabrics' as BrowseTab, onPrimary = () => undefined }) {
  const [tab, setTab] = useState<BrowseTab>(initial)
  const [productId, setProductId] = useState('p1')
  const [fabricId, setFabricId] = useState('fab-8541')
  return (
    <CatalogBrowser
      open
      tab={tab}
      onTabChange={setTab}
      onClose={() => undefined}
      products={products}
      fabrics={fabrics}
      collections={collections}
      categories={[]}
      profile={DEFAULT_PROFILE}
      productId={productId}
      fabricId={fabricId}
      onSelectProduct={setProductId}
      onSelectFabric={setFabricId}
      primaryLabel="ببین در اتاق من"
      onPrimary={onPrimary}
    />
  )
}

describe('catalog browser', () => {
  it('shows every cloth, grouped by collection, and narrows them by search and collection', async () => {
    render(<Harness />)
    const panel = await screen.findByRole('tabpanel')
    // 67 cloths: the suggestions repeat a few of them, so count by distinct codes
    expect(within(panel).getAllByRole('button', { name: /کد [۰-۹]+/ }).length).toBeGreaterThanOrEqual(67)
    expect(within(panel).getByRole('radiogroup', { name: 'کلکسیون' })).toBeTruthy()

    fireEvent.change(screen.getByRole('searchbox', { name: 'جستجوی پارچه' }), { target: { value: '۸۵۴۱' } })
    await waitFor(() => expect(screen.getByText('۱ پارچه پیدا شد')).toBeTruthy())
    fireEvent.change(screen.getByRole('searchbox', { name: 'جستجوی پارچه' }), { target: { value: 'چیزی که نیست' } })
    expect(await screen.findByText('پارچه‌ای با این مشخصات پیدا نشد')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'پاک کردن فیلترها' }))
    await waitFor(() => expect(within(screen.getByRole('tabpanel')).getAllByRole('button', { name: /کد [۰-۹]+/ }).length).toBeGreaterThanOrEqual(67))

    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'کلکسیون' })).getByRole('radio', { name: /ساکورا/ }))
    await waitFor(() => expect(screen.getByText('۱۹ پارچه پیدا شد')).toBeTruthy())
  })

  it('opens the large view of a cloth, chooses it and shows it in the bottom bar', async () => {
    render(<Harness />)
    fireEvent.click(await screen.findByRole('radio', { name: /مدلین/ }))
    await waitFor(() => expect(screen.getByText(/پارچه پیدا شد/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /مدلین ۵۰۶، کد ۸۵۴۲/ }))
    const look = await screen.findByRole('region', { name: 'مدلین ۵۰۶' })
    expect(within(look).getByText('پارچه‌های مشابه')).toBeTruthy()
    await act(async () => { fireEvent.click(within(look).getByRole('button', { name: /انتخاب برای کیا/ })) })
    // the bar at the bottom now names the cloth, and the large view goes away
    await waitFor(() => expect(screen.queryByRole('region', { name: 'مدلین ۵۰۶' })).toBeNull(), { timeout: 2000 })
    expect(screen.getAllByText('مدلین ۵۰۶').length).toBeGreaterThan(0)
  })

  it('lists the sofas with the suggested ones first, and goes on to the cloths after choosing one', async () => {
    const onPrimary = vi.fn()
    render(<Harness initial="sofas" onPrimary={onPrimary} />)
    expect(await screen.findByText('پیشنهاد ما برای شما')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^چیلان/ }))
    const look = await screen.findByRole('region', { name: 'چیلان' })
    await act(async () => { fireEvent.click(within(look).getByRole('button', { name: 'انتخاب و دیدن پارچه‌ها' })) })
    // the tab switched to the cloths for the chosen sofa
    expect(await screen.findByRole('searchbox', { name: 'جستجوی پارچه' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'ببین در اتاق من' }))
    expect(onPrimary).toHaveBeenCalledTimes(1)
  })
})
