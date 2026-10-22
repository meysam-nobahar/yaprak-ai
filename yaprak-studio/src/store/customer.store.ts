import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface Customer {
  id: string
  mobile: string
  name: string
  age?: number | null
  province?: string | null
  city?: string | null
  address?: string | null
  /** Jalali, "1375/06/21". */
  birthDate?: string | null
}

/** Why the sign-in form was opened; changes the wording at the top of it. */
export type AuthReason = 'manual' | 'free-used'

interface CustomerState {
  customer: Customer | null
  token: string | null
  /** Set by anything that needs a signed-in customer; the AuthDialog in the shell listens to it. */
  authOpen: boolean
  authReason: AuthReason
  /** Free previews used on this device (not saved; the server is the source of truth). */
  quota: { limit: number; used: number } | null
  signIn: (customer: Customer, token: string) => void
  signOut: () => void
  openAuth: (reason?: AuthReason) => void
  closeAuth: () => void
  setQuota: (quota: { limit: number; used: number } | null) => void
}

export const useCustomerStore = create<CustomerState>()(
  persist(
    (set) => ({
      customer: null,
      token: null,
      authOpen: false,
      authReason: 'manual',
      quota: null,
      signIn: (customer, token) => set({ customer, token, authOpen: false }),
      signOut: () => set({ customer: null, token: null }),
      openAuth: (reason = 'manual') => set({ authOpen: true, authReason: reason }),
      closeAuth: () => set({ authOpen: false }),
      setQuota: (quota) => set({ quota }),
    }),
    {
      name: 'yaprak-customer',
      version: 2,
      // accounts from the username/password era have no phone number: they sign up again
      migrate: () => ({ customer: null, token: null }),
      partialize: (s) => ({ customer: s.customer, token: s.token }),
    }
  )
)

/** Read outside React (api layer). */
export const customerToken = () => useCustomerStore.getState().token
