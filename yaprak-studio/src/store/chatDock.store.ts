import { create } from 'zustand'

interface ChatDockState {
  open: boolean
  /** A first message to put in the box when the panel opens (e.g. from a "ask about this" button). */
  seed: string
  setOpen: (open: boolean) => void
  openWith: (seed?: string) => void
  clearSeed: () => void
}

/** The chat panel is available on every customer page; anything can open it. */
export const useChatDock = create<ChatDockState>((set) => ({
  open: false,
  seed: '',
  setOpen: (open) => set({ open }),
  openWith: (seed = '') => set({ open: true, seed }),
  clearSeed: () => set({ seed: '' }),
}))
