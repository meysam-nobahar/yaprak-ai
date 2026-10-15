import { API_ENABLED, apiFetch } from '@/lib/api'

export type BookingStatus = 'requested' | 'confirmed' | 'done' | 'cancelled' | 'no_show'

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  requested: 'در انتظار تأیید',
  confirmed: 'تأیید شده',
  done: 'برگزار شد',
  cancelled: 'لغو شد',
  no_show: 'حضور نیافت',
}

export interface SlotDay {
  date: string
  times: string[]
}

export interface Slots {
  enabled: boolean
  slotMinutes: number
  days: SlotDay[]
}

/** What the customer sees of their own booking. */
export interface MyBooking {
  id: string
  date: string
  time: string
  durationMin: number
  topic: string | null
  status: BookingStatus
  createdAt: string
}

/** What the team sees. */
export interface AdminBooking extends MyBooking {
  customerId: string
  name: string
  mobile: string
  note?: string
  adminNote?: string
  assigneeId?: string
  assigneeName: string | null
  startsAt: string
  cancelledBy?: 'customer' | 'team'
}

export interface BookingPatch {
  status?: BookingStatus
  assigneeId?: string | null
  adminNote?: string
  date?: string
  time?: string
}

export interface IBookingsService {
  /** False when the app runs without a server (there is no one to book with). */
  readonly available: boolean
  slots(): Promise<Slots>
  mine(): Promise<MyBooking[]>
  create(input: { date: string; time: string; topic?: string; note?: string }): Promise<MyBooking>
  cancel(id: string): Promise<MyBooking>
  adminList(status?: BookingStatus): Promise<AdminBooking[]>
  adminUpdate(id: string, patch: BookingPatch): Promise<AdminBooking>
}

const http: IBookingsService = {
  available: true,
  slots: () => apiFetch<Slots>('/api/bookings/slots'),
  mine: () => apiFetch<MyBooking[]>('/api/bookings/mine'),
  create: (input) => apiFetch<MyBooking>('/api/bookings', { method: 'POST', json: input }),
  cancel: (id) => apiFetch<MyBooking>(`/api/bookings/${id}/cancel`, { method: 'POST' }),
  adminList: (status) => apiFetch<AdminBooking[]>(`/api/admin/bookings${status ? `?status=${status}` : ''}`),
  adminUpdate: (id, patch) => apiFetch<AdminBooking>(`/api/admin/bookings/${id}`, { method: 'PATCH', json: patch }),
}

const needsServer = () => Promise.reject(new Error('برای رزرو مشاوره، برنامه باید به سرور وصل باشد.'))

const offline: IBookingsService = {
  available: false,
  slots: async () => ({ enabled: false, slotMinutes: 30, days: [] }),
  mine: async () => [],
  create: needsServer,
  cancel: needsServer,
  adminList: async () => [],
  adminUpdate: needsServer,
}

export const bookingsService: IBookingsService = API_ENABLED ? http : offline
