import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ModularEditor } from '@/components/Admin/catalog/ModularEditor'
import type { Modular } from '@/types/models'

/** The editor sits inside the product form; its dialogs are portalled but React still bubbles their events up to it. */
function Harness({ outer, seen }: { outer: () => void; seen: (m: Modular | undefined) => void }) {
  const [value, setValue] = useState<Modular | undefined>({ modules: [], arrangements: [] })
  return (
    <form onSubmit={(e) => { e.preventDefault(); outer() }}>
      <ModularEditor value={value} onChange={(m) => { setValue(m); seen(m) }} />
    </form>
  )
}

describe('modular editor inside the product form', () => {
  it('adding a piece never saves the product behind it, and the piece stays in the list', async () => {
    const outer = vi.fn()
    let last: Modular | undefined
    render(<Harness outer={outer} seen={(m) => { last = m }} />)

    fireEvent.click(screen.getByRole('button', { name: /قطعه$/ }))
    fireEvent.change(await screen.findByLabelText('نام قطعه'), { target: { value: 'دسته‌دار چپ' } })
    fireEvent.change(screen.getByLabelText(/^عرض/), { target: { value: '214' } })
    fireEvent.change(screen.getByLabelText('عمق'), { target: { value: '110' } })
    fireEvent.click(screen.getByRole('button', { name: 'افزودن قطعه' }))

    await waitFor(() => expect(last?.modules).toHaveLength(1))
    expect(last?.modules[0]).toMatchObject({ name: 'دسته‌دار چپ', dimensions: { width: 214, depth: 110 } })
    expect(outer).not.toHaveBeenCalled()
    expect((await screen.findAllByText('دسته‌دار چپ')).length).toBeGreaterThan(0)
  })
})
