import { z } from 'zod'
import type { ResolvedGuidance } from '../catalog/categories'
import type { GenerationSnapshot } from '../contracts'

/** Most pieces one render can carry: the base photo and the guide take two of the model's 14 image places. */
export const MAX_STUDIO_ITEMS = 6

/**
 * Flat colours of the "colour silhouette" guide, one per piece in order. The studio page uses the same list, so the
 * colour the prompt names is the colour the guide image shows.
 */
export const MASK_COLORS: { name: string; hex: string }[] = [
  { name: 'green', hex: '#00C853' },
  { name: 'blue', hex: '#2962FF' },
  { name: 'magenta', hex: '#D500F9' },
  { name: 'orange', hex: '#FF6D00' },
  { name: 'cyan', hex: '#00B8D4' },
  { name: 'yellow', hex: '#FFD600' },
]

export const STAGE_TONES = ['light', 'warm', 'stone'] as const

const BackgroundSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('room'), uploadId: z.string().min(1), url: z.string(), width: z.number().int().positive(), height: z.number().int().positive() }),
  z.object({ kind: z.literal('stage'), tone: z.enum(STAGE_TONES) }),
])

/** Where the camera stands and looks: matched by eye to the photo, or chosen freely on the empty stage. */
export const CameraSchema = z.object({
  /** Vertical field of view in degrees (a phone's main camera is about 55-65). */
  fov: z.number().min(15).max(100),
  /** Lens height above the floor, metres. */
  height: z.number().min(0.2).max(4),
  /** Tilt, degrees; negative looks down. */
  pitch: z.number().min(-60).max(20),
  /** Turn left or right, degrees. */
  yaw: z.number().min(-180).max(180),
})
export type StudioCamera = z.infer<typeof CameraSchema>

export const StudioItemSchema = z.object({
  id: z.string().min(1).max(40),
  productId: z.string().min(1),
  fabricId: z.string().nullish(),
  /** Position on the floor in metres; the camera stands at x = 0, z = 0 and looks towards -z. */
  x: z.number().min(-30).max(30),
  z: z.number().min(-40).max(10),
  /** Turn about the vertical axis, degrees; 0 = the front faces the camera. */
  rotation: z.number().min(-360).max(360),
  /** Mirrored left to right (only for pieces that may be: a chaise on the other side). */
  mirror: z.boolean().default(false),
})
export type StudioItem = z.infer<typeof StudioItemSchema>

export const StudioSceneInputSchema = z.object({
  title: z.string().trim().min(1).max(80),
  background: BackgroundSchema,
  customerId: z.string().nullish(),
  camera: CameraSchema.default({ fov: 58, height: 1.35, pitch: -10, yaw: 0 }),
  items: z.array(StudioItemSchema).max(MAX_STUDIO_ITEMS).default([]),
  /** "proxy" = grey volumes in the guide; "mask" = flat colour silhouettes. */
  method: z.enum(['proxy', 'mask']).default('proxy'),
  /** Remove the furniture already in the photo (only for a room photo). */
  removeExisting: z.boolean().default(true),
  notes: z.string().max(1000).default(''),
})
export type StudioSceneInput = z.infer<typeof StudioSceneInputSchema>

export interface StudioScene extends StudioSceneInput {
  id: string
  createdBy: string
  createdAt: string
  updatedAt: string
}

/** What the page measured on its own guide image for each piece, at the moment of rendering. */
export const StudioRenderSchema = z.object({
  baseUploadId: z.string().min(1),
  guideUploadId: z.string().min(1),
  items: z.array(z.object({
    itemId: z.string().min(1),
    /** The piece's box in the guide image, 0-1 from the top left. */
    region: z.object({ x0: z.number().min(0).max(1), y0: z.number().min(0).max(1), x1: z.number().min(0).max(1), y1: z.number().min(0).max(1) }),
    /** Where its front points relative to the camera, degrees: 0 = straight at the camera, 90 = to the picture's left. */
    turn: z.number().min(-180).max(180),
    /** Distance from the camera in metres (orders the pieces front to back). */
    distance: z.number().min(0).max(100),
  })).min(1).max(MAX_STUDIO_ITEMS),
  /** File the result with the scene's customer (their file in the CRM shows it). */
  saveToCustomer: z.boolean().default(false),
})
export type StudioRender = z.infer<typeof StudioRenderSchema>

export interface StudioJobPiece {
  product: GenerationSnapshot['product']
  guidance?: ResolvedGuidance
  fabric?: GenerationSnapshot['fabric']
  region: StudioRender['items'][number]['region']
  turn: number
  distance: number
  mirror: boolean
  /** Colour of its silhouette in a "mask" guide. */
  color?: { name: string; hex: string }
}

export interface StudioJobInfo {
  sceneId: string
  method: 'proxy' | 'mask'
  stage?: (typeof STAGE_TONES)[number]
  removeExisting: boolean
  guideUrl: string
  notes?: string
  pieces: StudioJobPiece[]
}
