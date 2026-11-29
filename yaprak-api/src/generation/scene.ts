import type { ResolvedGuidance } from '../catalog/categories'
import type { GenerationSnapshot } from '../contracts'

/**
 * A picture is built one change at a time: the image model does one clear thing per step (place a piece, add one, re-cover
 * one, take one out, or follow the customer's words), which it does far more faithfully than several at once.
 */
export const STEP_ACTIONS = ['place', 'add', 'fabric', 'remove', 'edit'] as const
export type StepAction = (typeof STEP_ACTIONS)[number]

/** Most pieces one picture can hold; each added step also costs the customer one preview. */
export const MAX_SCENE_PIECES = 6

export interface ScenePiece {
  product: GenerationSnapshot['product']
  guidance?: ResolvedGuidance
  /** Absent for a piece without upholstery (a wooden table). */
  fabric?: GenerationSnapshot['fabric']
  /** Its photos were mirrored (the chaise on the other side). */
  mirror: boolean
}

export interface SceneInfo {
  action: StepAction
  /** Every piece in the picture after this step, in the order they were placed. */
  pieces: ScenePiece[]
  /** The piece this step is about: placed, added or re-covered (an index into pieces), or the one removed. */
  target?: ScenePiece
  /** The version this step changes (absent for place, which starts from the room photo). */
  parentJobId?: string
  /** That version's picture: the base image of this step. */
  baseImageUrl?: string
  keepExisting?: boolean
  instruction?: string
  /** Where the customer tapped for the piece placed or added (0-1 from the top left of the base picture). turn is the direction the front faces (degrees clockwise, 0 = away from camera). */
  spot?: { x: number; y: number; turn?: number }
}
