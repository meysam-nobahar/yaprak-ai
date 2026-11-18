import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { StudioPage } from '@/pages/customer/StudioPage'
import { catalogService } from '@/services/catalog.service'
import { DEFAULT_PROFILE, useProjectStore } from '@/store/project.store'
import type { Modular, Product } from '@/types/models'

vi.mock('@/hooks/useFreeQuota', () => ({ useFreeQuota: () => null }))
// the guide opens by itself on the last screen; it has its own tests
vi.mock('@/components/Flow/Coach', () => ({ Coach: () => null }))

const modular: Modular = {
  modules: [
    { id: 'arm', code: 'A', name: 'دسته‌دار', role: 'arm', hand: 'left', shape: 'rect', dimensions: { width: 214, depth: 110, height: 86 }, description: '', images: [] },
    { id: 'ch', code: 'C', name: 'شزلون', role: 'chaise', hand: 'right', shape: 'rect', dimensions: { width: 162, depth: 162, height: 86 }, description: '', images: [] },
  ],
  arrangements: [
    { id: 'a1', name: 'چیدمان یک', form: 'L', images: [], description: '', items: [{ moduleId: 'arm', x: 107, y: 55, rotation: 0 }, { moduleId: 'ch', x: 295, y: 81, rotation: 0 }] },
    { id: 'a2', name: 'چیدمان دو', form: 'straight', images: [], description: '', items: [{ moduleId: 'arm', x: 107, y: 55, rotation: 0 }] },
  ],
}

let plain: Product
let modularSofa: Product

beforeEach(async () => {
  window.localStorage.clear()
  const all = await catalogService.getProducts()
  plain = all.find((p) => !p.modular && p.compatibleFabrics.length === 0) ?? all[0]
  modularSofa = { ...all[1], id: 'prd-modular-test', name: 'ماژولارِ آزمون', modular, compatibleFabrics: [] }
  vi.spyOn(catalogService, 'getProducts').mockResolvedValue([plain, modularSofa])
  useProjectStore.setState({ photo: { url: '/images/room-studio.jpg', label: 'اتاق', isSample: true }, productId: '', fabricId: '', mirror: false, arrangementId: '', notes: '', profile: DEFAULT_PROFILE, results: [], versionCount: 0 })
})

const open = async () => {
  render(<MemoryRouter initialEntries={['/studio']}><StudioPage /></MemoryRouter>)
  await screen.findByRole('button', { name: plain.name })
}
const tap = async (name: string | RegExp) => { await act(async () => { fireEvent.click(await screen.findByRole('button', { name })) }) }

describe('the steps of choose-and-build', () => {
  it('starts with the sofa, with nothing chosen and no build button yet', async () => {
    await open()
    expect(screen.getByText('کدام مبل را دوست دارید؟')).toBeTruthy()
    expect(screen.getByText(/قدم ۱ از ۳/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /دیدن در اتاق من/ })).toBeNull()
    expect(useProjectStore.getState().productId).toBe('')
    expect(useProjectStore.getState().fabricId).toBe('')
  })

  it('a plain sofa goes sofa, fabric, then the last screen, one tap each', async () => {
    await open()
    await tap(plain.name)
    expect(await screen.findByText('کدام پارچه؟')).toBeTruthy()
    expect(screen.getByText(/قدم ۲ از ۳/)).toBeTruthy()

    const fabrics = await catalogService.getFabrics()
    await tap(new RegExp('^' + fabrics[0].name))
    expect(await screen.findByRole('heading', { name: 'جای مبل' })).toBeTruthy()
    const build = (await screen.findByRole('button', { name: /دیدن در اتاق من/ })) as HTMLButtonElement
    expect(build.disabled).toBe(false)
    expect(useProjectStore.getState().productId).toBe(plain.id)
  })

  it('a modular sofa asks for its arrangement first, and a tap on one is the choice', async () => {
    await open()
    await tap('ماژولارِ آزمون')
    expect(await screen.findByText(/را چطور بچینیم/)).toBeTruthy()
    expect(screen.getByText(/قدم ۲ از ۴/)).toBeTruthy()
    // nothing is chosen for the customer
    const radios = screen.getAllByRole('radio')
    expect(radios.every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true)

    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: /چیدمان دو/ })) })
    expect(await screen.findByText('کدام پارچه؟')).toBeTruthy()
    expect(useProjectStore.getState().arrangementId).toBe('a2')
  })

  it('goes back one step, and a chip of an earlier choice jumps to it', async () => {
    await open()
    await tap(plain.name)
    await screen.findByText('کدام پارچه؟')
    await tap('قدم قبل')
    expect(await screen.findByText('کدام مبل را دوست دارید؟')).toBeTruthy()

    await tap(new RegExp('^' + plain.name))
    const fabrics = await catalogService.getFabrics()
    await tap(new RegExp('^' + fabrics[0].name))
    await screen.findByRole('heading', { name: 'جای مبل' })
    await tap(new RegExp(`${plain.name}؛ تغییر`))
    await waitFor(() => expect(screen.getByText('کدام مبل را دوست دارید؟')).toBeTruthy())
  })

  it('shows every sofa and every cloth in the panel itself, with search, and opens no second sheet', async () => {
    await open()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: /همهٔ مبل‌ها/ })).toBeNull()
    expect(screen.getByRole('searchbox', { name: 'جستجوی مبل' })).toBeTruthy()
    await act(async () => { fireEvent.change(screen.getByRole('searchbox', { name: 'جستجوی مبل' }), { target: { value: 'ماژولار' } }) })
    expect(screen.getByRole('button', { name: /^ماژولارِ آزمون/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: new RegExp('^' + plain.name) })).toBeNull()
    await act(async () => { fireEvent.change(screen.getByRole('searchbox', { name: 'جستجوی مبل' }), { target: { value: 'چیزی که نیست' } }) })
    expect(screen.getByText(/مبلی با این مشخصات پیدا نشد/)).toBeTruthy()

    await act(async () => { fireEvent.change(screen.getByRole('searchbox', { name: 'جستجوی مبل' }), { target: { value: '' } }) })
    await tap(new RegExp('^' + plain.name))
    await screen.findByText('کدام پارچه؟')
    const fabrics = await catalogService.getFabrics()
    expect(screen.getByRole('searchbox', { name: 'جستجوی پارچه' })).toBeTruthy()
    await act(async () => { fireEvent.change(screen.getByRole('searchbox', { name: 'جستجوی پارچه' }), { target: { value: fabrics[0].code } }) })
    expect(screen.getByRole('button', { name: new RegExp('^' + fabrics[0].name) })).toBeTruthy()
  })
})
