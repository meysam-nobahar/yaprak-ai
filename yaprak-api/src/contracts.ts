import { z } from 'zod'
import type { ResolvedGuidance } from './catalog/categories'
import { MAX_SCENE_PIECES, STEP_ACTIONS } from './generation/scene'

/* ---------- catalog ---------- */

const scale = z.number().int().min(1).max(5)

/**
 * What the team knows about selling an item. Never sent to customers (prices are quoted by a person, in a quote).
 * Money is whole rial; for a fabric the price is per metre.
 */
export const CommercialSchema = z.object({
  price: z.number().int().min(0).max(10_000_000_000_000).optional(),
  leadTimeDays: z.number().int().min(0).max(365).optional(),
  stock: z.enum(['in-stock', 'limited', 'out', 'order']).optional(),
  supplier: z.string().trim().max(80).optional(),
  note: z.string().trim().max(200).optional(),
})
export type Commercial = z.infer<typeof CommercialSchema>

export const DimensionsSchema = z.object({ width: z.number().min(0), depth: z.number().min(0), height: z.number().min(0) })

/* ---------- modular sofas ---------- */

/**
 * What a module is, which says where its backrest and arms are on the plan: an element with one arm, an armless central
 * element, a chaise (deep, with or without an arm), a corner (backrest on two sides), an ottoman (no back), a whole sofa
 * (two arms), or anything else.
 */
export const MODULE_ROLES = ['arm', 'central', 'chaise', 'corner', 'ottoman', 'sofa', 'other'] as const
/** The overall outline of an arrangement, in the customer's words and the prompt's. */
export const ARRANGEMENT_FORMS = ['straight', 'L', 'U', 'island', 'other'] as const

const modularId = z.string().regex(/^[\w-]{1,40}$/)
/** Plan coordinates in cm: x to the right as seen from the front, y from the back (the wall) towards the front. */
const planCm = z.number().min(-2000).max(2000)

export const ModuleSchema = z.object({
  id: modularId,
  /** The maker's code, e.g. "GDM-ARM-214-SX"; shown in quotes. */
  code: z.string().trim().max(40).default(''),
  name: z.string().trim().min(1).max(80),
  role: z.enum(MODULE_ROLES).default('other'),
  /** Side of the arm (or of the corner's second backrest), as seen from the front: Minotti's SX = left, DX = right. */
  hand: z.enum(['left', 'right']).nullish(),
  shape: z.enum(['rect', 'round']).default('rect'),
  /** width = along the backrest, depth = from the back to the front edge of the seat. */
  dimensions: z.object({ width: z.number().min(10).max(600), depth: z.number().min(10).max(600), height: z.number().min(0).max(300) }),
  description: z.string().max(400).default(''),
  /** Photos or drawings of the module, for the team and the customer; the image model gets the arrangement's photos. */
  images: z.array(z.string()).max(6).default([]),
  /** Price and fabric need of this module; never sent to customers. */
  commercial: CommercialSchema.extend({ fabricMeters: z.number().min(0).max(200).optional() }).optional(),
})
export type ProductModule = z.infer<typeof ModuleSchema>

export const ArrangementItemSchema = z.object({
  moduleId: modularId,
  /** Centre of the module on the plan, in cm. */
  x: planCm,
  y: planCm,
  /** Degrees clockwise; 0 = backrest towards the wall (the top of the plan). */
  rotation: z.number().min(-360).max(360).default(0),
})
export type ArrangementItem = z.infer<typeof ArrangementItemSchema>

export const ArrangementSchema = z.object({
  id: modularId,
  name: z.string().trim().min(1).max(60),
  form: z.enum(ARRANGEMENT_FORMS).default('straight'),
  items: z.array(ArrangementItemSchema).min(1).max(16),
  /** Photos of this exact arrangement: the image model copies them, and the customer sees the first one. */
  images: z.array(z.string()).max(6).default([]),
  description: z.string().max(300).default(''),
})
export type Arrangement = z.infer<typeof ArrangementSchema>

export const ModularSchema = z
  .object({ modules: z.array(ModuleSchema).max(200), arrangements: z.array(ArrangementSchema).max(30) })
  .superRefine((m, ctx) => {
    const ids = new Set<string>()
    for (const mod of m.modules) {
      if (ids.has(mod.id)) ctx.addIssue({ code: 'custom', message: `شناسهٔ قطعهٔ «${mod.name}» تکراری است.` })
      ids.add(mod.id)
    }
    const arr = new Set<string>()
    for (const a of m.arrangements) {
      if (arr.has(a.id)) ctx.addIssue({ code: 'custom', message: `شناسهٔ چیدمان «${a.name}» تکراری است.` })
      arr.add(a.id)
      if (a.items.some((i) => !ids.has(i.moduleId))) ctx.addIssue({ code: 'custom', message: `چیدمان «${a.name}» قطعه‌ای دارد که در فهرست قطعه‌ها نیست.` })
    }
  })
export type Modular = z.infer<typeof ModularSchema>

export const ProductSchema = z.object({
  id: z.string(),
  name: z.string().min(2),
  sku: z.string(),
  category: z.enum(['sofa', 'chair', 'table', 'storage']),
  /** The shop category (a tree the team edits); drives the customer's choices and the AI guidance. */
  categoryId: z.string().nullish(),
  collection: z.string(),
  /** Optional on purpose: admins may publish products without dimensions. */
  dimensions: DimensionsSchema.optional(),
  description: z.string(),
  seats: z.string(),
  /** English, visual-only description used in the AI prompt (shape, legs, arms, cushions, materials). */
  aiNotes: z.string().default(''),
  /** Which side the chaise of an L-shaped piece is on in its photos, as the viewer sees them; absent for pieces without one. */
  chaiseSide: z.enum(['left', 'right']).optional(),
  compatibleFabrics: z.array(z.string()),
  tags: z.array(z.string()),
  status: z.enum(['active', 'draft', 'archived']),
  images: z.array(z.string()).default([]),
  referenceImages: z.array(z.string()).default([]),
  commercial: CommercialSchema.optional(),
  /** A 3D model (binary glTF) for the layout studio; without one the studio builds a simple volume from the dimensions. */
  model3d: z.object({ url: z.string().regex(/^\/files\/models\/[\w-]+\.glb$/) }).optional(),
  /** A modular sofa: its modules and the arrangements the customer can choose; each arrangement is built as one piece. */
  modular: ModularSchema.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type Product = z.infer<typeof ProductSchema>

export const ProductInputSchema = ProductSchema.omit({ id: true, createdAt: true, updatedAt: true, sku: true }).extend({
  sku: z.string().trim().regex(/^[A-Za-z0-9-]{3,}$/, 'کد کالا فقط حرف انگلیسی، عدد و خط تیره است.').optional(),
  compatibleFabrics: z.array(z.string()).default([]),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  images: z.array(z.string()).max(12).default([]),
  referenceImages: z.array(z.string()).max(8).default([]),
  description: z.string().max(1000).default(''),
  seats: z.string().max(60).default(''),
  aiNotes: z.string().max(600).default(''),
  chaiseSide: z.enum(['left', 'right']).nullish(),
})
export type ProductInput = z.infer<typeof ProductInputSchema>

export const FabricPropsSchema = z.object({
  antiStain: z.boolean().optional(),
  petFriendly: z.boolean().optional(),
  waterResistant: z.boolean().optional(),
  durability: scale,
  lightness: scale,
  warmth: scale,
})

export const FabricSchema = z.object({
  id: z.string(),
  name: z.string().min(2),
  code: z.string(),
  hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  collectionId: z.string(),
  texture: z.string().optional(),
  textures: z.array(z.string()).default([]),
  /** Extra pictures for customers (the cloth on a piece of furniture); the image model never receives them. */
  gallery: z.array(z.string()).optional(),
  tagline: z.string().optional(),
  palette: z.array(z.string()).optional(),
  commercial: CommercialSchema.optional(),
  properties: FabricPropsSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type Fabric = z.infer<typeof FabricSchema>

export const FabricInputSchema = FabricSchema.omit({ id: true, createdAt: true, updatedAt: true, code: true, texture: true }).extend({
  code: z.string().trim().regex(/^[A-Za-z0-9-]{3,}$/, 'کد پارچه فقط حرف انگلیسی، عدد و خط تیره است.').optional(),
  collectionId: z.string().default(''),
  textures: z.array(z.string()).max(6).default([]),
})
export type FabricInput = z.infer<typeof FabricInputSchema>

export const CollectionSchema = z.object({
  id: z.string(),
  name: z.string().min(2),
  description: z.string().optional(),
  cover: z.string().optional(),
  createdAt: z.string(),
})
export type Collection = z.infer<typeof CollectionSchema>
export const CollectionInputSchema = CollectionSchema.omit({ id: true, createdAt: true })
export type CollectionInput = z.infer<typeof CollectionInputSchema>

/* ---------- uploads ---------- */

export const UploadSchema = z.object({
  id: z.string(),
  url: z.string(),
  width: z.number(),
  height: z.number(),
  mime: z.string(),
  size: z.number(),
  scope: z.enum(['room', 'catalog', 'studio']),
  clientId: z.string().optional(),
  createdAt: z.string(),
})
export type Upload = z.infer<typeof UploadSchema>

/* ---------- generations ---------- */

export const RoomProfileHintSchema = z.object({
  type: z.enum(['living-room', 'bedroom', 'office', 'dining-room']).optional(),
  dimensions: z.object({ length: z.number().positive().max(100), width: z.number().positive().max(100) }).optional(),
  naturalLight: z.enum(['low', 'medium', 'high']).optional(),
  stylePreference: z.string().max(40).optional(),
  colorPreferences: z.array(z.string().max(30)).max(6).optional(),
})
export type RoomProfileHint = z.infer<typeof RoomProfileHintSchema>

export const CreateGenerationSchema = z.object({
  roomPhotoId: z.string().min(1),
  /** The piece this step places, adds or re-covers (for remove and edit: the main piece, unused). */
  productId: z.string().min(1),
  /** Its fabric; only a piece added without upholstery (a wooden table) has none. */
  fabricId: z.string().min(1).nullish(),
  notes: z.string().max(2000).optional(),
  profile: RoomProfileHintSchema.optional(),
  projectId: z.string().max(80).optional(),
  /**
   * One change to a picture: place = the first piece on the room photo; add, fabric, remove and edit change the version
   * named by parentJobId (add one piece, re-cover one, take one out, or the customer's own words).
   */
  action: z.enum(STEP_ACTIONS).default('place'),
  parentJobId: z.string().max(40).optional(),
  /** fabric / remove: which piece of the parent's scene, 0 = the first one placed. */
  piece: z.number().int().min(0).max(MAX_SCENE_PIECES - 1).optional(),
  /** The customer wants the chaise on the other side: the product photos are mirrored before they are sent. */
  mirror: z.boolean().optional(),
  /** place / add of a modular sofa: which of its arrangements (default: the first one). */
  arrangementId: z.string().max(40).optional(),
  /** place: keep the furniture already in the room (default: the old sofas go). */
  keepExisting: z.boolean().optional(),
  /** place / add: where the customer tapped on the picture for this piece, 0-1 from the top left. turn is the direction the front faces (degrees clockwise, 0 = away from camera). */
  spot: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), turn: z.number().min(0).max(360).optional() }).optional(),
  /** edit: the change in the customer's words. */
  instruction: z.string().max(500).optional(),
})
export type CreateGeneration = z.infer<typeof CreateGenerationSchema>

export type GenerationStatus = 'queued' | 'running' | 'succeeded' | 'failed'
export type GenerationStage = 'queued' | 'preparing' | 'composing' | 'finishing' | 'done'

export interface GenerationSnapshot {
  product: {
    id: string; name: string; category: Product['category']; seats: string; aiNotes?: string; dimensions?: Product['dimensions']; images: string[]
    /** A modular sofa: the arrangement this piece is built as, frozen with its modules (plan and sizes). */
    arrangement?: import('./catalog/modular').ArrangementSnapshot
  }
  /** What the product's category tells the image model, frozen when the job was created. */
  guidance?: ResolvedGuidance
  fabric: { id: string; name: string; hex: string; properties: Fabric['properties']; images: string[] }
}

export interface GenerationResult {
  imageUrl: string
  width: number
  height: number
  model: string
  promptVersion: string
  /** Fingerprint of the category guidance used (see ResolvedGuidance.hash). */
  guidanceHash?: string
  durationMs: number
  /** What OpenRouter charged for this picture, in USD (when it said). */
  costUsd?: number
}

export interface GenerationJob {
  id: string
  clientId: string
  /** Set when a signed-in customer started the job. */
  customerId?: string
  projectId?: string
  status: GenerationStatus
  stage: GenerationStage
  progress: number
  input: CreateGeneration
  roomPhotoUrl: string
  snapshot: GenerationSnapshot
  result: GenerationResult | null
  /** `detail` is technical text for the admin panel only; never sent to customers. */
  error: { code: string; message: string; detail?: string } | null
  attempts: number
  idempotencyKey?: string
  createdAt: string
  startedAt?: string
  finishedAt?: string
  /** Hidden from the admin project list (the customer still sees it). */
  archived?: boolean
  /** What went wrong on each earlier attempt (code and technical reason), for the admin panel. */
  attemptErrors?: { code: string; detail: string; at: string }[]
  /** The model the job asked for (kept even when the job fails before a result exists). */
  requestedModel?: string
  /** The job this one repeats (an admin pressed "run again"). */
  rerunOf?: string
  /** Set for a render from the layout studio: several pieces placed by a team member, drawn from a guide image. */
  studio?: import('./studio/types').StudioJobInfo
  /** What this step did and every piece in the picture after it (jobs from before steps have none). */
  scene?: import('./generation/scene').SceneInfo
}

/* ---------- auth ---------- */

export const LoginSchema = z.object({ email: z.string().email('ایمیل معتبر نیست.'), password: z.string().min(1, 'رمز عبور را وارد کنید.') })

export interface AdminUser {
  id: string
  name: string
  email: string
  role: 'admin' | 'manager' | 'support'
  passwordHash: string
  /** False = cannot sign in (the person left the team). Missing means active. */
  active?: boolean
  createdAt?: string
  /** Set when the person (or a manager) changed the password; the environment password no longer overrides it. */
  passwordChangedAt?: string
  /** Mobile number that receives the sign-in code when two-step sign-in is on. */
  mobile?: string
  /** Two-step sign-in: after the password, a code sent by SMS to `mobile` is required. */
  twoFactor?: boolean
  /** Also text this person (to `mobile`) when a scheduled customer payment is about to fall due. */
  remindBySms?: boolean
}

export interface Customer {
  id: string
  /** Verified Iranian mobile number, 09xxxxxxxxx. Accounts from before phone sign-in have none. */
  mobile: string
  name: string
  age?: number
  /** Where the customer lives: the province and city are asked at sign-up (city required), the street address is optional. */
  province?: string
  city?: string
  address?: string
  /** Optional, Jalali "1375/06/21". */
  birthDate?: string
  createdAt: string
  lastLoginAt?: string
  /** CRM: where the customer is in the sales funnel. */
  stage?: CrmStage
  ownerId?: string
  tags?: string[]
  notes?: CustomerNote[]
  source?: string
  /** Added by a team member; the person has not signed up yet, so there is no account to sign in to. */
  lead?: boolean
  /** When the customer accepted the terms and privacy statement at sign-up, and which version of them. */
  termsAcceptedAt?: string
  termsVersion?: string
  /** The team member who registered this customer (in store, by hand). Empty when the customer signed up alone. */
  registeredBy?: { id: string; name: string }
  /** Changes made by the team (stage, owner, tags, messages), newest first. */
  history?: CustomerEvent[]
  /** What the assistant remembers about this customer between conversations. */
  memory?: AssistantMemory
}

export interface AssistantMemory {
  summary: string
  facts: string[]
  updatedAt: string
}

/**
 * ai: the assistant answers. waiting_human: a person was asked for. human: a team member took over.
 * resolved: closed; a new customer message opens it again.
 */
export type ConversationStatus = 'ai' | 'waiting_human' | 'human' | 'resolved'
export type HandoffReason = 'customer' | 'keyword' | 'assistant' | 'admin'

export interface Conversation {
  id: string
  /** Human-friendly ticket number, counted up. */
  ticketNo: number
  clientId: string
  customerId?: string
  status: ConversationStatus
  assignedAdminId?: string
  handoffReason?: HandoffReason
  handoffAt?: string
  /** Messages the team has not read / the customer has not read. */
  unreadAdmin: number
  unreadCustomer: number
  lastMessageAt: string
  lastMessagePreview: string
  lastSender: ChatSender
  messageCount: number
  createdAt: string
  updatedAt: string
  resolvedAt?: string
  /** Private notes between team members. */
  internalNotes: CustomerNote[]
  /** The sofa and fabric the customer was looking at. */
  context?: { productId?: string; fabricId?: string }
  /** Used while the customer is anonymous; moves to the customer's own memory after sign-up. */
  memory?: AssistantMemory
  /** Customer messages already folded into the memory. */
  memoryAt?: number
}

export type ChatSender = 'customer' | 'ai' | 'admin' | 'system'

export interface ChatMessageRecord {
  id: string
  conversationId: string
  /** 1, 2, 3 ... inside the conversation: the order of messages, and the cursor for polling. */
  seq: number
  sender: ChatSender
  text: string
  at: string
  adminName?: string
}

export const CRM_STAGES = ['new', 'interested', 'consultation', 'quotation', 'purchase'] as const
export type CrmStage = (typeof CRM_STAGES)[number]

export interface CustomerNote {
  id: string
  author: string
  text: string
  at: string
}

export interface CustomerEvent {
  id: string
  at: string
  kind: 'stage' | 'owner' | 'tags' | 'sms' | 'quote' | 'booking' | 'whatsapp'
  text: string
  by: string
}

/** A pending one-time code, keyed by mobile number. The code itself is never stored. */
export interface OtpRecord {
  id: string
  codeHash: string
  expiresAt: number
  attempts: number
  sentAt: number
  used: boolean
  /** Counts sends per calendar day to cap SMS cost per number. */
  day: string
  sendsToday: number
  /** Sign-up details held until the code is confirmed. */
  profile?: SignupProfile
}

/** What a new customer filled in at sign-up, held with the code until it is confirmed. */
export interface SignupProfile {
  name: string
  age?: number
  province?: string
  city?: string
  address?: string
  birthDate?: string
  termsAcceptedAt?: string
}

export interface SmsLogEntry {
  id: string
  at: string
  kind: 'otp' | 'single' | 'bulk' | 'test'
  /** Numbers are masked for verification codes. */
  to: string[]
  text: string
  ok: boolean
  error?: string
  cost?: number
  provider: string
  customerId?: string
}
