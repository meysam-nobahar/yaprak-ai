import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface Customer {
  id: string
  username: string
  name: string
}

interface CustomerState {
  customer: Customer | null
  token: string | null
  /** Set by anything that needs a signed-in customer; the AuthDialog in the shell listens to it. */
  authOpen: boolean
  signIn: (customer: Customer, token: string) => void
  signOut: () => void
  openAuth: () => void
  closeAuth: () => void
}

export const useCustomerStore = create<CustomerState>()(
  persist(
    (set) => ({
      customer: null,
      token: null,
      authOpen: false,
      signIn: (customer, token) => set({ customer, token, authOpen: false }),
      signOut: () => set({ customer: null, token: null }),
      openAuth: () => set({ authOpen: true }),
      closeAuth: () => set({ authOpen: false }),
    }),
    { name: 'yaprak-customer', version: 1, partialize: (s) => ({ customer: s.customer, token: s.token }) }
  )
)

/** Read outside React (api layer). */
export const customerToken = () => useCustomerStore.getState().token
