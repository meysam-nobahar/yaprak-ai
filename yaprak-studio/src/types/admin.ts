import type { Conversation, Customer, Product, Fabric } from './models'

export type Stage = Customer['stage']
export type ConversationStatus = Conversation['status']
export type Tone = 'amber' | 'red' | 'blue' | 'green' | 'gray'

export const STAGES: { value: Stage; label: string; dot: string }[] = [
  { value: 'new', label: 'جدید', dot: 'bg-info' },
  { value: 'interested', label: 'علاقه‌مند', dot: 'bg-chart-3' },
  { value: 'consultation', label: 'مشاوره', dot: 'bg-brand-sage' },
  { value: 'quotation', label: 'پیشنهاد قیمت', dot: 'bg-warning' },
  { value: 'purchase', label: 'خرید / پیگیری', dot: 'bg-success' },
]

export interface Note {
  id: string
  author: string
  text: string
  at: string
}

export interface CrmCustomer {
  id: string
  name: string
  phone: string
  stage: Stage
  ownerId?: string
  tags: string[]
  product?: string
  fabric?: { name: string; hex: string }
  badge?: { label: string; tone: Tone }
  lastActivityAt: string
  images: string[]
  notes: Note[]
  source?: string
  /** Set by the server for real customers. */
  age?: number | null
  /** False for a lead added by hand who has not signed up. */
  registered?: boolean
  /** How many previews this customer has built. */
  previews?: number
}

export type TimelineKind = 'signup' | 'login' | 'preview' | 'stage' | 'owner' | 'tags' | 'sms' | 'note' | 'lead'

export interface TimelineEvent {
  id: string
  at: string
  kind: TimelineKind
  title: string
  detail?: string
  by?: string
  image?: string
  status?: string
}

export interface PreviewItem {
  id: string
  at: string
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  before: string
  after: string | null
  product: string
  fabric: string
  hex: string
  room: string
}

/** One customer with everything the profile shows. */
export interface CrmDetail extends CrmCustomer {
  createdAt: string
  lastLoginAt: string | null
  timeline: TimelineEvent[]
  previewList: PreviewItem[]
}

export interface NewCustomerInput {
  name: string
  phone: string
  stage: Stage
  source?: string
}

export interface CrmFilter {
  query?: string
  stage?: Stage | 'all'
  ownerId?: string | 'all'
}

export interface AdminMessage {
  id: string
  sender: 'customer' | 'ai' | 'admin'
  text: string
  at: string
}

export interface AdminConversation {
  id: string
  customerId: string
  customerName: string
  status: ConversationStatus
  assignedAdminId?: string
  messages: AdminMessage[]
  internalNotes: string
  suggestedReplies: string[]
  unread: number
  updatedAt: string
}

export interface AdminProject {
  id: string
  customerId: string
  customerName: string
  title: string
  roomType: string
  status: 'draft' | 'in-progress' | 'completed' | 'archived'
  productName: string
  fabricName: string
  fabricHex: string
  versions: number
  image: string
  updatedAt: string
}

export interface TeamMember {
  id: string
  name: string
  email: string
  role: 'admin' | 'manager' | 'support'
  active: boolean
}

export interface AdminNotification {
  id: string
  title: string
  body: string
  at: string
  read: boolean
  href?: string
}

export interface Kpi {
  id: string
  label: string
  value: number
  suffix?: string
  delta: number
  hint: string
}

export interface ActivityItem {
  id: string
  text: string
  at: string
  kind: 'customer' | 'project' | 'conversation' | 'order'
}

export interface AssistantMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  at: string
}

export interface AssistantSettings {
  tone: 'formal' | 'friendly'
  draftsOnly: boolean
  dailyLimit: number
  suggestHandoff: boolean
}

export type { Product, Fabric }
