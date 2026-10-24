import type { RoomProfile } from './models'

export type RoomType = RoomProfile['type']
export type StyleKey = RoomProfile['stylePreference']

export interface SampleRoom {
  id: string
  title: string
  subtitle: string
  image: string
}

export interface ProjectSummary {
  id: string
  title: string
  statusLabel: string
  statusTone: 'progress' | 'ready'
  progressPercent: number
  progressLabel: string
  image: string
  resumePath: string
}

export interface RoomPhoto {
  url: string
  label: string
  isSample: boolean
  /** The original file when the customer uploaded one (needed to send it to the API). */
  file?: File
  /** Server-side id of the uploaded photo, so edits reuse it instead of uploading again. */
  uploadId?: string
  uploadUrl?: string
}

export type ProfileDraft = Omit<RoomProfile, 'createdAt'>

export interface ChatMessage {
  id: string
  /** assistant = the AI, admin = a team member, system = a notice such as "a person was asked for". */
  role: 'assistant' | 'user' | 'admin' | 'system'
  text: string
  time: string
  /** Position in the stored conversation (messages not yet stored have none). */
  seq?: number
  author?: string
}

export interface GenerationRequest {
  productId: string
  fabricId: string
  notes: string
  roomPhoto: RoomPhoto
  profile?: ProfileDraft
}

export type GenerationStage = 'queued' | 'preparing' | 'composing' | 'finishing' | 'done'

export interface GenerationProgress {
  percent: number
  stage: GenerationStage
}

export interface GenerationResult {
  versionNumber: number
  imageUrl: string
  /** The room photo exactly as the model received it; present when a real before/after comparison is possible. */
  beforeUrl?: string
  processingSeconds: number
  /** Pixel size of the picture, known before it loads so its frame never jumps. */
  width?: number
  height?: number
  /** What this version was built with, so the result page can describe it after edits. */
  productId: string
  fabricId: string
  notes: string
  uploadId?: string
  /** Names as they were when this version was built, so the page never depends on the catalog having loaded. */
  productName?: string
  fabricName?: string
  fabricHex?: string
}
