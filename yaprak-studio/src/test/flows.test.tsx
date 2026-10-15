import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BookingDialog } from '@/components/Customer/BookingDialog'
import { LoginPage } from '@/pages/admin/LoginPage'
import { authService } from '@/services/auth.service'
import { bookingsService } from '@/services/bookings.service'
import { useAuthStore } from '@/store/auth.store'
import { useCustomerStore } from '@/store/customer.store'

vi.mock('@/services/bookings.service', async (orig) => {
  const real = await orig<typeof import('@/services/bookings.service')>()
  return {
    ...real,
    bookingsService: {
      available: true,
      slots: vi.fn(async () => ({ enabled: true, slotMinutes: 30, days: [{ date: '2026-10-17', times: ['09:00', '09:30'] }, { date: '2026-10-18', times: ['10:00'] }] })),
      mine: vi.fn(async () => []),
      create: vi.fn(async () => ({ id: 'bk-1', date: '2026-10-17', time: '09:30', durationMin: 30, topic: null, status: 'requested', createdAt: '' })),
      cancel: vi.fn(),
      adminList: vi.fn(),
      adminUpdate: vi.fn(),
    },
  }
})

vi.mock('@/services/auth.service', () => ({
  AuthError: class extends Error {},
  authService: { login: vi.fn(), verify: vi.fn() },
}))

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => vi.restoreAllMocks())

describe('consultation booking dialog', () => {
  it('lets a signed-in customer pick a free time and sends exactly that date and time', async () => {
    useCustomerStore.setState({ customer: { id: 'c1', mobile: '09120000000', name: 'سارا' }, token: 'real-token' })
    render(<BookingDialog open onOpenChange={() => undefined} />)
    const times = await screen.findByRole('radiogroup', { name: 'ساعت مشاوره' })
    expect(times.querySelectorAll('[role=radio]')).toHaveLength(2)
    const submit = screen.getByRole('button', { name: /ثبت درخواست/ }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)

    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: '۰۹:۳۰' })) })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /ثبت درخواست/ })) })
    await waitFor(() => expect(bookingsService.create).toHaveBeenCalledWith({ date: '2026-10-17', time: '09:30' }))
  })

  it('asks a visitor who is not signed in to sign in instead of showing times', async () => {
    useCustomerStore.setState({ customer: null, token: null })
    render(<BookingDialog open onOpenChange={() => undefined} />)
    expect(await screen.findByRole('button', { name: 'ورود یا ثبت‌نام' })).toBeTruthy()
    expect(screen.queryByRole('radiogroup', { name: 'ساعت مشاوره' })).toBeNull()
  })
})

describe('two-step admin sign-in', () => {
  const renderLogin = () =>
    render(
      <MemoryRouter initialEntries={['/admin/login']}>
        <Routes>
          <Route path="/admin/login" element={<LoginPage />} />
          <Route path="/admin" element={<p>داخل پنل</p>} />
        </Routes>
      </MemoryRouter>,
    )

  beforeEach(() => useAuthStore.setState({ user: null }))

  it('asks for the SMS code after the password and signs in only with it', async () => {
    vi.mocked(authService.login).mockResolvedValue({ kind: 'code', challenge: 'ch', mobileHint: '0912***6789', length: 5, resendSeconds: 60 })
    vi.mocked(authService.verify).mockResolvedValue({ id: 'adm-1', name: 'مدیر', email: 'a@b.ir', role: 'admin', active: true })
    renderLogin()
    fireEvent.change(screen.getByLabelText('ایمیل'), { target: { value: 'a@b.ir' } })
    fireEvent.change(screen.getByLabelText('رمز عبور'), { target: { value: 'secret-pass' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'ورود' })) })

    expect(await screen.findByLabelText('کد تأیید')).toBeTruthy()
    expect(screen.getByText('0912***6789')).toBeTruthy()
    // not signed in yet
    expect(useAuthStore.getState().user).toBeNull()

    fireEvent.change(screen.getByLabelText('کد تأیید'), { target: { value: '12345' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'تأیید و ورود' })) })
    await waitFor(() => expect(authService.verify).toHaveBeenCalledWith('ch', '12345'))
    expect(await screen.findByText('داخل پنل')).toBeTruthy()
  })

  it('goes straight in when two-step sign-in is off', async () => {
    vi.mocked(authService.login).mockResolvedValue({ kind: 'done', user: { id: 'adm-1', name: 'مدیر', email: 'a@b.ir', role: 'admin', active: true } })
    renderLogin()
    fireEvent.change(screen.getByLabelText('ایمیل'), { target: { value: 'a@b.ir' } })
    fireEvent.change(screen.getByLabelText('رمز عبور'), { target: { value: 'secret-pass' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'ورود' })) })
    expect(await screen.findByText('داخل پنل')).toBeTruthy()
    expect(authService.verify).not.toHaveBeenCalled()
  })
})
