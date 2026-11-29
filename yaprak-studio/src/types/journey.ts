import type { RoomProfile } from './models'

export type RoomType = RoomProfile['type']
export type StyleKey = RoomProfile['stylePreference']

export interface SampleRoom {
  id: string
  title: string
  subtitle: string
  image: string
  /** The room's real size in metres: a customer who picks it is not asked. */
  size?: { length: number; width: number }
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

/** A room the customer kept: the picture it reached and what is in it, so the list says what each one is. */
export interface SavedProject {
  /** One id per room photo: saving again updates the same project. */
  id: string
  title: string
  /** The latest picture, or the room photo before any picture was built. */
  imageUrl: string
  productName?: string
  fabricName?: string
  fabricHex?: string
  pieces: number
  versions: number
  /** Where it opens again: the result once a picture exists, the studio before. */
  resumePath: '/result' | '/studio'
  savedAt: string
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

/**
 * One change to a picture: place = the first piece on the room photo; add, fabric, remove and edit change an earlier
 * version (add a piece, re-cover one, take one out, or the customer's own words).
 */
export type StepAction = 'place' | 'add' | 'fabric' | 'remove' | 'edit'

/** A piece in the picture, with the names it had when it was built. */
export interface ScenePiece {
  productId: string
  productName?: string
  /** Null for a piece without upholstery. */
  fabricId: string | null
  fabricName?: string
  fabricHex?: string
  /** Shown with its chaise on the other side. */
  mirror?: boolean
}

export interface StepOptions {
  action?: StepAction
  /** The version this step changes (every action but place). */
  parentJobId?: string
  /** fabric / remove: which piece of that version, 0 = the first one placed. */
  piece?: number
  mirror?: boolean
  /** place / add of a modular sofa: the arrangement to build. */
  arrangementId?: string
  /** place: keep the furniture already in the room. */
  keepExisting?: boolean
  /** edit: the change in the customer's words. */
  instruction?: string
  /** place / add: where the customer tapped on the picture for this piece, 0-1 from the top left. turn is the direction the front of the piece faces (degrees clockwise, 0 = away from camera). */
  spot?: { x: number; y: number; turn?: number }
}

export interface GenerationRequest extends StepOptions {
  /** The piece this step is about (for remove and edit: the main piece). */
  productId: string
  fabricId: string
  notes: string
  roomPhoto: RoomPhoto
  profile?: ProfileDraft
  /** The pieces of the version being changed (the offline mock builds the next scene from it). */
  baseScene?: ScenePiece[]
}

export type GenerationStage = 'queued' | 'preparing' | 'composing' | 'finishing' | 'done'

export interface GenerationProgress {
  percent: number
  stage: GenerationStage
}

export interface GenerationResult {
  versionNumber: number
  /** A modular sofa placed by this version: the arrangement built, and whether it was mirrored. */
  arrangementId?: string
  arrangementMirror?: boolean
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
  /** The server's job, which the next step builds on. */
  jobId?: string
  /** What this version did, and every piece in it (absent on versions from before steps: one piece). */
  action?: StepAction
  scene?: ScenePiece[]
}
