/**
 * YAPRAK AI Studio — Core TypeScript Models
 * All interfaces for products, customers, conversations, projects, etc.
 */

/** What the team knows about selling an item; stripped from everything customers receive. Rial; per metre for a fabric. */
export interface Commercial {
  price?: number
  leadTimeDays?: number
  stock?: 'in-stock' | 'limited' | 'out' | 'order'
  supplier?: string
  note?: string
}

// Product
export interface Product {
  id: string;
  name: string;
  sku: string;
  category: 'sofa' | 'chair' | 'table' | 'storage';
  /** The shop category (a tree the team edits); drives the customer's choices and the AI guidance. */
  categoryId?: string | null;
  collection: string;
  /** Optional: products can be published without dimensions; the UI hides size info when absent. */
  dimensions?: {
    width: number;
    height: number;
    depth: number;
  };
  description: string;
  seats: string;
  /** English visual description used in the AI prompt (shape, legs, arms, cushions, materials). */
  aiNotes?: string;
  /** Which side the chaise of an L-shaped piece is on in its photos, as the viewer sees them; absent when it has none. */
  chaiseSide?: 'left' | 'right';
  compatibleFabrics: string[];
  tags: string[];
  status: 'active' | 'draft' | 'archived';
  images?: string[];
  referenceImages?: string[];
  commercial?: Commercial;
  /** A 3D model (binary glTF) for the layout studio; without one the studio builds a simple volume from the dimensions. */
  model3d?: { url: string };
  /** A modular sofa: its modules and the arrangements the customer chooses from (each one is built as one sofa). */
  modular?: Modular;
  createdAt: Date;
  updatedAt: Date;
}

/** Where a module's backrest and arms are: one arm, armless central, chaise, corner (two backrests), ottoman, whole sofa. */
export type ModuleRole = 'arm' | 'central' | 'chaise' | 'corner' | 'ottoman' | 'sofa' | 'other'
export type ArrangementForm = 'straight' | 'L' | 'U' | 'island' | 'other'

export interface ProductModule {
  id: string
  /** The maker's code, shown in quotes. */
  code: string
  name: string
  role: ModuleRole
  /** Side of the arm (or of a corner's second backrest) as seen from the front; Minotti's SX = left, DX = right. */
  hand?: 'left' | 'right' | null
  shape: 'rect' | 'round'
  /** cm; width along the backrest, depth from the back to the front of the seat. */
  dimensions: { width: number; depth: number; height: number }
  description: string
  images: string[]
  /** Price and fabric need; only in the panel. */
  commercial?: Commercial & { fabricMeters?: number }
}

/** A module on an arrangement's plan: its centre in cm (x to the right from the front, y from the wall forwards), turned clockwise. */
export interface ArrangementItem {
  moduleId: string
  x: number
  y: number
  rotation: number
}

export interface Arrangement {
  id: string
  name: string
  form: ArrangementForm
  items: ArrangementItem[]
  /** Photos of this arrangement: the image model copies them and the customer sees the first one. */
  images: string[]
  description: string
}

export interface Modular {
  modules: ProductModule[]
  arrangements: Arrangement[]
}

// Fabric
export interface Fabric {
  id: string;
  name: string;
  code: string;
  hex: string;
  collectionId: string;
  /** Primary texture photo (feeds the image model). Mirrors textures[0]. */
  texture?: string;
  /** All texture photos; the first one is the primary. */
  textures?: string[];
  /** Pictures for customers only (the cloth on a piece of furniture). */
  gallery?: string[];
  tagline?: string;
  palette?: string[];
  commercial?: Commercial;
  properties: {
    antiStain?: boolean;
    petFriendly?: boolean;
    waterResistant?: boolean;
    durability: 1 | 2 | 3 | 4 | 5; // 1 = low, 5 = high
    lightness: 1 | 2 | 3 | 4 | 5; // 1 = dark, 5 = light
    warmth: 1 | 2 | 3 | 4 | 5; // 1 = cool, 5 = warm
  };
  createdAt: Date;
  updatedAt: Date;
}

// FabricCollection
export interface FabricCollection {
  id: string;
  name: string;
  description?: string;
  cover?: string;
  createdAt: Date;
}

// Room Profile (from questionnaire)
export interface RoomProfile {
  type: 'living-room' | 'bedroom' | 'office' | 'dining-room';
  dimensions: {
    length: number;
    width: number;
  };
  windows: number;
  naturalLight: 'low' | 'medium' | 'high';
  hasElevator: boolean;
  elevatorDims?: {
    width: number;
    depth: number;
    height: number;
  };
  fastDeliveryNeeded: boolean;
  sofaUses: string[]; // "entertaining", "tv watching", "daily rest", "guest sleeping"
  hasPet: boolean;
  hasChild: boolean;
  colorPreferences: string[]; // "light", "dark", "neutral", "warm"
  dislikedColors: string[];
  stylePreference: 'minimal' | 'modern' | 'classic' | 'scandinavian' | 'japandi' | 'rustic';
  /** What kind of furniture the customer wants (a shop category); empty = show everything. */
  categoryId?: string;
  /** Asked after the first preview, not before it. */
  householdAnswered?: boolean;
  budget?: 'under-30' | '30-60' | '60-100' | 'over-100' | 'unsure';
  replacesOld?: 'replace' | 'keep' | 'new-space';
  /** Asked when the customer asks for a person (order stage). */
  fulfilment?: 'branch' | 'ship' | 'undecided';
  createdAt: Date;
}

// Design Project
export interface DesignProject {
  id: string;
  customerId: string;
  roomProfile: RoomProfile;
  uploadedImageUrl?: string;
  selectedProductId: string;
  selectedFabricId: string;
  generatedVersions: GeneratedVersion[];
  chatHistory: Message[];
  status: 'draft' | 'in-progress' | 'completed' | 'archived';
  createdAt: Date;
  updatedAt: Date;
}

// Generated Version (from Gemini)
export interface GeneratedVersion {
  id: string;
  imageUrl: string;
  prompt: string;
  modelUsed: string;
  createdAt: Date;
  isFavorite: boolean;
}

// Message in Conversation or Project Chat
export interface Message {
  id: string;
  sender: 'customer' | 'ai' | 'admin';
  text: string;
  timestamp: Date;
  type: 'text' | 'voice';
  voiceUrl?: string;
  attachments?: string[];
}

// Conversation (AI + Admin Chat)
export interface Conversation {
  id: string;
  customerId: string;
  projectId: string;
  messages: Message[];
  status: 'ai_active' | 'handoff_suggested' | 'human_assigned' | 'closed';
  assignedAdminId?: string;
  internalNotes: string;
  suggestedAiReplies: string[]; // drafts only, never auto-sent
  updatedAt: Date;
}

// Customer
export interface Customer {
  id: string;
  phone: string;
  name: string;
  email?: string;
  stage: 'new' | 'interested' | 'consultation' | 'quotation' | 'purchase' | 'follow-up';
  assignedAdminId?: string;
  projects: DesignProject[];
  uploadedImages: string[];
  preferences: Partial<RoomProfile>;
  tags: string[];
  internalNotes: string;
  createdAt: Date;
  updatedAt: Date;
}

// Admin User
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'admin' | 'manager' | 'support';
  permissions: string[];
  createdAt: Date;
}

// Generation Job (async, tracked by admin)
export interface GenerationJob {
  id: string;
  projectId: string;
  status: 'pending' | 'in-progress' | 'completed' | 'failed';
  progress: number; // 0-100
  createdAt: Date;
  completedAt?: Date;
  errorMessage?: string;
}

// AI Suggestion (from admin assistant)
export interface AdminAiSuggestion {
  id: string;
  type: 'customer_outreach' | 'hotlead' | 'conversation_draft' | 'analytics';
  title: string;
  description: string;
  actionText?: string;
  targetId?: string; // customer ID, conversation ID, etc.
  confidence: number; // 0-1
  createdAt: Date;
}

// Auth State
export interface AuthState {
  isAuthenticated: boolean;
  user?: AdminUser | Customer;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
}

// API Request/Response Types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

export interface CreateProductInput {
  name: string;
  sku: string;
  category: Product['category'];
  collection: string;
  dimensions: Product['dimensions'];
  compatibleFabrics: string[];
  tags: string[];
  images?: string[];
  referenceImages?: string[];
}

export interface CreateFabricInput {
  name: string;
  code: string;
  hex: string;
  collectionId: string;
  properties: Fabric['properties'];
  texture?: string;
}

export interface CreateCustomerInput {
  phone: string;
  name: string;
  email?: string;
}

export interface CreateConversationInput {
  customerId: string;
  projectId: string;
  initialMessage?: string;
}

// Type Literals (instead of enums for better tree-shaking)
export type CRMStageLiteral = 'new' | 'interested' | 'consultation' | 'quotation' | 'purchase' | 'follow-up';
export type ProjectStatusLiteral = 'draft' | 'in-progress' | 'completed' | 'archived';
export type ConversationStatusLiteral = 'ai_active' | 'handoff_suggested' | 'human_assigned' | 'closed';
export type AdminRoleLiteral = 'admin' | 'manager' | 'support';

/* ---------- shop categories ---------- */

/** What to do with furniture already in the customer's photo (see the API's catalog/categories.ts). */
export type ExistingPolicy = 'inherit' | 'sofas' | 'same-type' | 'none'

export interface CategoryAi {
  /** Short English noun phrase used inside the prompt ("pouf / ottoman"). */
  kind: string
  brief: string
  placement: string
  scale: string
  existing: ExistingPolicy
  avoid: string[]
  typicalSize?: { width: number; depth: number; height: number }
}

/** A category as customers see it: name, picture and how many products it holds. */
export interface ShopCategory {
  id: string
  name: string
  parentId: string | null
  image: string | null
  productCount: number
}

/** A category as the team edits it, including what the image model is told about it. */
export interface AdminCategory {
  id: string
  name: string
  parentId: string | null
  image?: string
  order: number
  status: 'active' | 'hidden'
  description: string
  ai: CategoryAi
  productCount: number
  childCount: number
}

export type CategoryInput = Omit<AdminCategory, 'id' | 'productCount' | 'childCount'> & { id?: string }
