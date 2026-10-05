import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { adminToken } from '@/lib/api'
import type { TeamMember } from '@/types/admin'

interface AuthState {
  user: TeamMember | null
  login: (user: TeamMember) => void
  logout: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      login: (user) => set({ user }),
      logout: () => { adminToken.clear(); set({ user: null }) },
    }),
    { name: 'yaprak-admin-session' }
  )
)
