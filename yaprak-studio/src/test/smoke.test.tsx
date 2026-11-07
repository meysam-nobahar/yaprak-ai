import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RequireAuth } from '@/components/Admin/AdminLayout'
import { ErrorBoundary } from '@/components/Common/ErrorBoundary'
import { uuid } from '@/lib/uuid'
import { useAuthStore } from '@/store/auth.store'

let errors: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  useAuthStore.setState({ user: { id: 'adm-1', name: 'مدیر', email: 'a@b.ir', role: 'admin', active: true } })
})
afterEach(() => errors.mockRestore())

const adminApp = (path = '/admin') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin" element={<RequireAuth />}>
          <Route index element={<p>صفحهٔ آزمایشی</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )

describe('admin shell', () => {
  it('opens the global search with Ctrl+K without crashing the app (P0 regression)', async () => {
    adminApp()
    expect(await screen.findByText('صفحهٔ آزمایشی')).toBeTruthy()
    await act(async () => { fireEvent.keyDown(window, { key: 'k', ctrlKey: true }) })
    expect(await screen.findByPlaceholderText(/نام، شماره، محصول/)).toBeTruthy()
    // the page behind it is still mounted
    expect(screen.getByText('صفحهٔ آزمایشی')).toBeTruthy()
    const crashes = errors.mock.calls.filter((c: unknown[]) => String(c[0]).includes('ErrorBoundary') || String(c[0]).includes('subscribe'))
    expect(crashes).toHaveLength(0)
  })

  it('lists only the pages a sales employee may open', async () => {
    useAuthStore.setState({ user: { id: 'u2', name: 'کارمند', email: 's@b.ir', role: 'support', active: true } })
    adminApp()
    await screen.findByText('صفحهٔ آزمایشی')
    expect(screen.queryByText('تنظیمات')).toBeNull()
    expect(screen.getAllByText('مشتریان').length).toBeGreaterThan(0)
  })
})

describe('ErrorBoundary', () => {
  const Boom = () => { throw new Error('boom') }

  it('keeps a crash inside its own part and recovers when the key changes', async () => {
    const { rerender } = render(<ErrorBoundary resetKey="a"><Boom /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toBeTruthy()
    rerender(<ErrorBoundary resetKey="b"><p>سالم</p></ErrorBoundary>)
    await waitFor(() => expect(screen.getByText('سالم')).toBeTruthy())
  })

  it('offers a full reload when a page\'s code file did not arrive (a retry inside React would fail again)', () => {
    const Missing = () => { throw new TypeError('Failed to fetch dynamically imported module: /assets/AccountPage-x.js') }
    render(<ErrorBoundary><Missing /></ErrorBoundary>)
    expect(screen.getByText('این صفحه کامل بارگیری نشد')).toBeTruthy()
    expect(screen.getByRole('button', { name: /بارگیری دوباره/ })).toBeTruthy()
  })

  it('can render nothing instead of a message', () => {
    const { container } = render(<ErrorBoundary fallback={null}><Boom /></ErrorBoundary>)
    expect(container.textContent).toBe('')
  })
})

describe('uuid', () => {
  it('works without crypto.randomUUID (plain-http pages)', () => {
    const original = globalThis.crypto.randomUUID
    Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined, configurable: true })
    try {
      expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    } finally {
      Object.defineProperty(globalThis.crypto, 'randomUUID', { value: original, configurable: true })
    }
  })
})
