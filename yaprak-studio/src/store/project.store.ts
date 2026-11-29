import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { GenerationResult, ProfileDraft, RoomPhoto } from '../types/journey'
import type { PhotoCheck } from '../lib/roomPhoto'

export const DEFAULT_PROFILE: ProfileDraft = {
  type: 'living-room',
  dimensions: { length: 0, width: 0 },
  windows: 0,
  naturalLight: 'medium',
  hasElevator: true,
  elevatorDims: undefined,
  fastDeliveryNeeded: false,
  sofaUses: [],
  hasPet: false,
  hasChild: false,
  colorPreferences: [],
  dislikedColors: [],
  stylePreference: 'modern',
}

export const DEFAULT_NOTES = ''

interface ProjectState {
  /** The project this room belongs to; a new room photo starts a new one. */
  projectId: string
  title: string
  photo: RoomPhoto | null
  /** What we noticed in the customer's photo (brightness, size); filled when a file is chosen. */
  photoCheck: PhotoCheck | null
  setPhotoCheck: (c: PhotoCheck | null) => void
  profile: ProfileDraft
  productId: string
  fabricId: string
  notes: string
  /** The first picture keeps the furniture already in the room (off: the old sofas go). */
  keepExisting: boolean
  /** The chosen sofa is shown with its chaise on the other side. */
  mirror: boolean
  /** A modular sofa: the arrangement chosen (empty = its first one). */
  arrangementId: string
  versionCount: number
  results: GenerationResult[]
  addResult: (result: GenerationResult) => void
  rememberUpload: (id: string, url: string) => void
  setPhoto: (photo: RoomPhoto, title?: string) => void
  patchProfile: (patch: Partial<ProfileDraft>) => void
  selectProduct: (id: string) => void
  selectFabric: (id: string) => void
  setNotes: (notes: string) => void
  setKeepExisting: (keep: boolean) => void
  setMirror: (mirror: boolean) => void
  setArrangement: (id: string) => void
  addVersion: () => number
}

const newProjectId = () => `prj-${Date.now().toString(36)}`

export const useProjectStore = create<ProjectState>()(persist((set, get) => ({
  projectId: newProjectId(),
  title: 'نشیمن آپارتمان ولنجک',
  photo: null,
  photoCheck: null,
  setPhotoCheck: (photoCheck) => set({ photoCheck }),
  profile: DEFAULT_PROFILE,
  productId: '',
  fabricId: '',
  notes: DEFAULT_NOTES,
  keepExisting: false,
  mirror: false,
  arrangementId: '',
  versionCount: 0,
  results: [],
  addResult: (result) => set({ results: [...get().results.filter((r) => r.versionNumber !== result.versionNumber), result] }),
  rememberUpload: (uploadId, uploadUrl) => {
    const photo = get().photo
    if (photo && photo.uploadId !== uploadId) set({ photo: { ...photo, uploadId, uploadUrl } })
  },
  // a new room photo starts a new project: the previous sofa/cloth choices do not carry over
  setPhoto: (photo, title) => set({
    projectId: newProjectId(),
    photo,
    title: title ?? get().title,
    results: [],
    versionCount: 0,
    productId: '',
    fabricId: '',
    arrangementId: '',
    mirror: false,
    keepExisting: false,
    notes: DEFAULT_NOTES,
    photoCheck: null,
  }),
  patchProfile: (patch) => set({ profile: { ...get().profile, ...patch } }),
  // another sofa starts with its chaise where its photos show it
  selectProduct: (productId) => set(productId === get().productId ? { productId } : { productId, mirror: false, arrangementId: '' }),
  selectFabric: (fabricId) => set({ fabricId }),
  setNotes: (notes) => set({ notes }),
  setKeepExisting: (keepExisting) => set({ keepExisting }),
  setMirror: (mirror) => set({ mirror }),
  setArrangement: (arrangementId) => set({ arrangementId }),
  addVersion: () => {
    const next = get().versionCount + 1
    set({ versionCount: next })
    return next
  },
}), {
  name: 'yaprak-project',
  version: 1,
  // A refresh mid-journey keeps the answers. Uploaded photos are blob: URLs that die with the page, so only sample rooms persist.
  partialize: (s) => ({ projectId: s.projectId, title: s.title, profile: s.profile, productId: s.productId, fabricId: s.fabricId, notes: s.notes, keepExisting: s.keepExisting, mirror: s.mirror, arrangementId: s.arrangementId, versionCount: s.versionCount, results: s.results, photo: s.photo?.isSample ? s.photo : null }),
}))

/** The optional questions asked after the first preview; each one makes the suggestions more personal. */
export const REFINE_KEYS = ['household', 'uses', 'colors', 'replaces'] as const
export type RefineKey = (typeof REFINE_KEYS)[number]

export function refineState(p: ProfileDraft): Record<RefineKey, boolean> {
  return {
    household: Boolean(p.householdAnswered || p.hasPet || p.hasChild),
    uses: p.sofaUses.length > 0,
    colors: p.colorPreferences.length > 0 || p.dislikedColors.length > 0,
    replaces: Boolean(p.replacesOld),
  }
}

export const countRefined = (p: ProfileDraft) => Object.values(refineState(p)).filter(Boolean).length
