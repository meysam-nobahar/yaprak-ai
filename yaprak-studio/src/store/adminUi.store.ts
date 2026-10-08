import { create } from 'zustand'
import type { Stage } from '@/types/admin'

interface AdminUiState {
  query: string
  stage: Stage | 'all'
  ownerId: string | 'all'
  view: 'board' | 'list'
  setView: (v: 'board' | 'list') => void
  setQuery: (q: string) => void
  setStage: (s: Stage | 'all') => void
  setOwner: (o: string | 'all') => void
  reset: () => void
}

export const useAdminUi = create<AdminUiState>((set) => ({
  query: '',
  stage: 'all',
  ownerId: 'all',
  view: 'board',
  setView: (view) => set({ view }),
  setQuery: (query) => set({ query }),
  setStage: (stage) => set({ stage }),
  setOwner: (ownerId) => set({ ownerId }),
  reset: () => set({ query: '', stage: 'all', ownerId: 'all' }),
}))
