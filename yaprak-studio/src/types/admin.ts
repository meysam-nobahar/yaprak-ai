import type { Customer, Product, Fabric } from './models'

export type Stage = Customer['stage']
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
  city?: string | null
  province?: string | null
  address?: string | null
  /** Jalali, "1375/06/21". */
  birthDate?: string | null
  /** False for a lead added by hand who has not signed up. */
  registered?: boolean
  /** How many previews this customer has built. */
  previews?: number
  /** Staff member who registered this customer in the store. */
  registeredBy?: { id: string; name: string }
}

export type TimelineKind = 'signup' | 'login' | 'preview' | 'stage' | 'owner' | 'tags' | 'sms' | 'note' | 'lead' | 'chat' | 'quote' | 'booking' | 'whatsapp'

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
  memory: AssistantMemoryView | null
  conversations: { id: string; ticketNo: number; status: ChatStatus; lastMessageAt: string; lastMessagePreview: string }[]
}

export interface NewCustomerInput {
  name: string
  phone: string
  stage: Stage
  source?: string
}

export interface CrmFilter {
  /** A sales-funnel step (from the dashboard) and the period it was counted over. */
  funnel?: string
  days?: number
  query?: string
  stage?: Stage | 'all'
  ownerId?: string | 'all'
}

export type ChatStatus = 'ai' | 'waiting_human' | 'human' | 'resolved'

/** One row of the inbox. */
export interface InboxItem {
  id: string
  ticketNo: number
  status: ChatStatus
  unreadAdmin: number
  /** Team messages the customer has not opened yet (drives the read ticks). */
  unreadCustomer?: number
  lastMessageAt: string
  lastMessagePreview: string
  lastSender: 'customer' | 'ai' | 'admin' | 'system'
  messageCount: number
  createdAt: string
  handoffReason: 'customer' | 'keyword' | 'assistant' | 'admin' | null
  handoffAt: string | null
  resolvedAt: string | null
  assignedAdminId: string | null
  assignedName: string | null
  /** Answer-time status of a customer waiting for a person; null for every other conversation. */
  sla: ConversationSla | null
  /** null = a visitor who has not signed up. */
  customer: { id: string; name: string; mobile: string; age: number | null } | null
}

export interface ConversationSla {
  state: 'ok' | 'late' | 'critical'
  waitingMinutes: number
  elapsedMinutes: number
  slaMinutes: number
  criticalMinutes: number
  minutesLeft: number
}

export interface InboxCounts {
  all: number
  /** Waiting longer than the answer-time target. */
  atRisk: number
  unassigned: number
  waiting_human: number
  human: number
  ai: number
  resolved: number
}

export interface InboxMessage {
  id: string
  seq: number
  sender: 'customer' | 'ai' | 'admin' | 'system'
  text: string
  at: string
  adminName: string | null
}

export interface AssistantMemoryView {
  summary: string
  facts: string[]
  updatedAt: string
}

export interface InboxDetail {
  conversation: InboxItem
  messages: InboxMessage[]
  /** Private notes between team members. */
  notes: Note[]
  memory: AssistantMemoryView | null
  customer: { id: string; name: string; mobile: string; age: number | null; stage: Stage; tags: string[]; registered: boolean; previews: number } | null
}

export interface InboxFilter {
  status?: ChatStatus | 'all' | 'open'
  assigned?: 'all' | 'me' | 'none'
  query?: string
  /** Only conversations that are late or critical. */
  risk?: boolean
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
  /** Shown after the number, e.g. تومان. */
  unit?: string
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


export type { Product, Fabric }
