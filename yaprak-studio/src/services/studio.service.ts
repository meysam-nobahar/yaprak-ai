import { API_ENABLED, apiFetch } from '@/lib/api'
import { showUrl, storeUrl } from '@/services/catalogHttp'

export type StageTone = 'light' | 'warm' | 'stone'
export type GuideMethod = 'proxy' | 'mask'

export type StudioBackground =
  | { kind: 'room'; uploadId: string; url: string; width: number; height: number }
  | { kind: 'stage'; tone: StageTone }

export interface StudioCamera {
  /** Vertical field of view, degrees. */
  fov: number
  /** Lens height above the floor, metres. */
  height: number
  /** Tilt, degrees; negative looks down. */
  pitch: number
  /** Turn, degrees. */
  yaw: number
}

export interface StudioItem {
  id: string
  productId: string
  fabricId?: string | null
  /** Floor position in metres; the camera stands at 0, 0 and looks towards -z. */
  x: number
  z: number
  /** Degrees; 0 = the front faces the camera. */
  rotation: number
  mirror: boolean
}

export interface StudioRender {
  id: string
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  progress: number
  method: GuideMethod
  imageUrl: string | null
  guideUrl: string | null
  width: number | null
  height: number | null
  savedToCustomer: boolean
  error: { code: string; message: string } | null
  createdAt: string
}

export interface StudioSceneInput {
  title: string
  background: StudioBackground
  customerId?: string | null
  camera: StudioCamera
  items: StudioItem[]
  method: GuideMethod
  removeExisting: boolean
  notes: string
}

export interface StudioScene extends StudioSceneInput {
  id: string
  customerName: string | null
  renders: StudioRender[]
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface StudioSceneSummary {
  id: string
  title: string
  background: StudioBackground
  customerId: string | null
  customerName: string | null
  items: number
  coverUrl: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface StudioUpload { id: string; url: string; width: number; height: number }

export interface RenderRequest {
  baseUploadId: string
  guideUploadId: string
  items: { itemId: string; region: { x0: number; y0: number; x1: number; y1: number }; turn: number; distance: number }[]
  saveToCustomer: boolean
}

export interface IStudioService {
  listScenes(): Promise<StudioSceneSummary[]>
  getScene(id: string): Promise<StudioScene>
  createScene(input: Partial<StudioSceneInput> & Pick<StudioSceneInput, 'title' | 'background'>): Promise<StudioScene>
  saveScene(id: string, input: StudioSceneInput): Promise<StudioScene>
  deleteScene(id: string): Promise<void>
  upload(file: Blob, name?: string): Promise<StudioUpload>
  customerRooms(customerId: string): Promise<(StudioUpload & { createdAt: string })[]>
  render(sceneId: string, body: RenderRequest): Promise<StudioRender>
  renderStatus(id: string): Promise<StudioRender>
  addToProduct(renderId: string, productId: string): Promise<void>
  uploadModel(file: File): Promise<{ url: string; size: number }>
}

// server paths (/files/...) are shown through the API origin and stored back without it
const readBg = (b: StudioBackground): StudioBackground => (b.kind === 'room' ? { ...b, url: showUrl(b.url) } : b)
const writeBg = (b: StudioBackground): StudioBackground => (b.kind === 'room' ? { ...b, url: storeUrl(b.url) } : b)
const readRender = (r: StudioRender): StudioRender => ({ ...r, imageUrl: r.imageUrl ? showUrl(r.imageUrl) : null, guideUrl: r.guideUrl ? showUrl(r.guideUrl) : null })
const readScene = (s: StudioScene): StudioScene => ({ ...s, background: readBg(s.background), renders: s.renders.map(readRender) })
const readUpload = <T extends StudioUpload>(u: T): T => ({ ...u, url: showUrl(u.url) })

const form = (file: Blob, name: string) => {
  const f = new FormData()
  f.append('file', file, name)
  return f
}

const http: IStudioService = {
  listScenes: async () => (await apiFetch<StudioSceneSummary[]>('/api/admin/studio/scenes')).map((s) => ({ ...s, background: readBg(s.background), coverUrl: s.coverUrl ? showUrl(s.coverUrl) : null })),
  getScene: async (id) => readScene(await apiFetch<StudioScene>(`/api/admin/studio/scenes/${id}`)),
  createScene: async (input) => readScene(await apiFetch<StudioScene>('/api/admin/studio/scenes', { method: 'POST', json: { ...input, background: writeBg(input.background) } })),
  saveScene: async (id, input) => readScene(await apiFetch<StudioScene>(`/api/admin/studio/scenes/${id}`, { method: 'PUT', json: { ...input, background: writeBg(input.background) } })),
  deleteScene: async (id) => { await apiFetch(`/api/admin/studio/scenes/${id}`, { method: 'DELETE' }) },
  upload: async (file, name = 'image.jpg') => readUpload(await apiFetch<StudioUpload>('/api/admin/studio/uploads', { method: 'POST', body: form(file, name) })),
  customerRooms: async (id) => (await apiFetch<(StudioUpload & { createdAt: string })[]>(`/api/admin/studio/customers/${id}/rooms`)).map(readUpload),
  render: async (sceneId, body) => readRender(await apiFetch<StudioRender>(`/api/admin/studio/scenes/${sceneId}/renders`, { method: 'POST', json: body })),
  renderStatus: async (id) => readRender(await apiFetch<StudioRender>(`/api/admin/studio/renders/${id}`)),
  addToProduct: async (renderId, productId) => { await apiFetch(`/api/admin/studio/renders/${renderId}/to-product`, { method: 'POST', json: { productId } }) },
  uploadModel: async (file) => {
    const out = await apiFetch<{ url: string; size: number }>('/api/admin/uploads/model', { method: 'POST', body: form(file, file.name || 'model.glb') })
    return { ...out, url: showUrl(out.url) }
  },
}

const needsServer = () => Promise.reject(new Error('استودیوی چیدمان فقط با اتصال به سرور کار می‌کند.'))

export const studioService: IStudioService = API_ENABLED
  ? http
  : { listScenes: async () => [], getScene: needsServer, createScene: needsServer, saveScene: needsServer, deleteScene: needsServer, upload: needsServer, customerRooms: async () => [], render: needsServer, renderStatus: needsServer, addToProduct: needsServer, uploadModel: needsServer }

/** Same order and colours as the server's MASK_COLORS: the colour the prompt names is the colour the guide shows. */
export const MASK_COLORS = ['#00C853', '#2962FF', '#D500F9', '#FF6D00', '#00B8D4', '#FFD600']
export const MAX_ITEMS = 6
export const DEFAULT_CAMERA: StudioCamera = { fov: 58, height: 1.35, pitch: -10, yaw: 0 }
