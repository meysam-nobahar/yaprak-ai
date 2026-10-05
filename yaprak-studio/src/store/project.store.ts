import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { GenerationResult, ProfileDraft, RoomPhoto } from '../types/journey'

export const DEFAULT_PROFILE: ProfileDraft = {
  type: 'living-room',
  dimensions: { length: 5.2, width: 3.8 },
  windows: 2,
  naturalLight: 'medium',
  hasElevator: true,
  elevatorDims: { width: 90, depth: 110, height: 200 },
  fastDeliveryNeeded: false,
  sofaUses: ['guests'],
  hasPet: true,
  hasChild: false,
  colorPreferences: ['warm'],
  dislikedColors: [],
  stylePreference: 'minimal',
}

export const DEFAULT_NOTES = 'مبل زیر پنجره، حدود ۴۰ سانتی‌متر فاصله از دیوار. فرش و میز جلوی مبل بدون تغییر بماند.'

interface ProjectState {
  title: string
  photo: RoomPhoto | null
  profile: ProfileDraft
  productId: string
  fabricId: string
  notes: string
  versionCount: number
  results: GenerationResult[]
  addResult: (result: GenerationResult) => void
  rememberUpload: (id: string, url: string) => void
  setPhoto: (photo: RoomPhoto, title?: string) => void
  patchProfile: (patch: Partial<ProfileDraft>) => void
  selectProduct: (id: string) => void
  selectFabric: (id: string) => void
  setNotes: (notes: string) => void
  addVersion: () => number
}

export const useProjectStore = create<ProjectState>()(persist((set, get) => ({
  title: 'نشیمن آپارتمان ولنجک',
  photo: null,
  profile: DEFAULT_PROFILE,
  productId: 'prd-chilan',
  fabricId: 'fab-101',
  notes: DEFAULT_NOTES,
  versionCount: 0,
  results: [],
  addResult: (result) => set({ results: [...get().results.filter((r) => r.versionNumber !== result.versionNumber), result] }),
  rememberUpload: (uploadId, uploadUrl) => {
    const photo = get().photo
    if (photo && photo.uploadId !== uploadId) set({ photo: { ...photo, uploadId, uploadUrl } })
  },
  setPhoto: (photo, title) => set({ photo, title: title ?? get().title, results: [], versionCount: 0 }),
  patchProfile: (patch) => set({ profile: { ...get().profile, ...patch } }),
  selectProduct: (productId) => set({ productId }),
  selectFabric: (fabricId) => set({ fabricId }),
  setNotes: (notes) => set({ notes }),
  addVersion: () => {
    const next = get().versionCount + 1
    set({ versionCount: next })
    return next
  },
}), {
  name: 'yaprak-project',
  version: 1,
  // A refresh mid-journey keeps the answers. Uploaded photos are blob: URLs that die with the page, so only sample rooms persist.
  partialize: (s) => ({ title: s.title, profile: s.profile, productId: s.productId, fabricId: s.fabricId, notes: s.notes, versionCount: s.versionCount, results: s.results, photo: s.photo?.isSample ? s.photo : null }),
}))

export const ANSWER_TOTAL = 12

export function countAnswers(p: ProfileDraft): number {
  const elevatorOk = !p.hasElevator || Boolean(p.elevatorDims)
  return [
    Boolean(p.type),
    p.dimensions.length > 0,
    p.dimensions.width > 0,
    p.windows > 0,
    Boolean(p.naturalLight),
    true,
    !p.hasElevator || (p.elevatorDims?.width ?? 0) > 0,
    !p.hasElevator || (p.elevatorDims?.depth ?? 0) > 0,
    elevatorOk && (!p.hasElevator || (p.elevatorDims?.height ?? 0) > 0),
    p.sofaUses.length > 0,
    p.colorPreferences.length > 0,
    Boolean(p.stylePreference),
  ].filter(Boolean).length
}
