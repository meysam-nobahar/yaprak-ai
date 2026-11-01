import { API_ENABLED, apiFetch } from '@/lib/api'

export type ReminderState = 'overdue' | 'today' | 'soon' | 'later'

export interface ReminderRow {
  id: string
  quoteId: string
  number: string
  customerId: string
  customer: string
  phone: string
  amount: number
  dueAt: string
  note?: string
  sentAt?: string
  state: ReminderState
}

export interface ReminderSettings {
  /** Minutes before the due time at which the team is reminded. */
  offsets: number[]
  /** This person also gets the reminders by text message. */
  smsMe: boolean
  mobileHint: string | null
  canEditOffsets?: boolean
}

export interface RemindersData { items: ReminderRow[]; settings: ReminderSettings }

export const remindersService = {
  load: (): Promise<RemindersData> => (API_ENABLED ? apiFetch<RemindersData>('/api/admin/reminders') : Promise.resolve({ items: [], settings: { offsets: [1440, 120, 60], smsMe: false, mobileHint: null } })),
  save: (b: { offsets?: number[]; smsMe?: boolean; mobile?: string }) => apiFetch<Omit<ReminderSettings, 'canEditOffsets'>>('/api/admin/reminders/settings', { method: 'PUT', json: b }),
}
