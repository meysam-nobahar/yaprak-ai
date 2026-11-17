import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { OrderDetailsDialog } from '@/components/Customer/OrderDetailsDialog'

describe('asking for a consultant', () => {
  it('asks a guest for a mobile number, and sends it first in the note', () => {
    const onSubmit = vi.fn()
    render(<OrderDetailsDialog open onOpenChange={() => undefined} busy={false} guest sofa="چیلان" fabric="مدلین ۸۰۶" onSubmit={onSubmit} />)

    fireEvent.click(screen.getByRole('button', { name: /درخواست مشاوره/ }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByText(/شمارهٔ موبایل را درست بنویسید/)).toBeTruthy()

    fireEvent.change(screen.getByLabelText('شمارهٔ موبایل'), { target: { value: '۰۹۱۲۱۲۳۴۵۶۷' } })
    fireEvent.click(screen.getByRole('button', { name: /درخواست مشاوره/ }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit.mock.calls[0][0]).toMatch(/^شمارهٔ تماس: 09121234567\n/)
    expect(onSubmit.mock.calls[0][0]).toContain('مبل: چیلان')
  })

  it('does not ask a signed-in customer for a number', () => {
    const onSubmit = vi.fn()
    render(<OrderDetailsDialog open onOpenChange={() => undefined} busy={false} onSubmit={onSubmit} />)
    expect(screen.queryByLabelText('شمارهٔ موبایل')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /درخواست مشاوره/ }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})
