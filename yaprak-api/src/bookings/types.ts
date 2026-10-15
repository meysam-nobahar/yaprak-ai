export type BookingStatus = 'requested' | 'confirmed' | 'done' | 'cancelled' | 'no_show'

/** One consultation a signed-in customer asked for. Date and time are Tehran local time. */
export interface Booking {
  id: string
  customerId: string
  /** Copied at booking time so the list still reads well after the account is renamed. */
  name: string
  mobile: string
  /** "2026-10-20" (Gregorian, Tehran day). The panel shows it in Jalali. */
  date: string
  /** "14:30" */
  time: string
  durationMin: number
  topic?: string
  note?: string
  status: BookingStatus
  /** Team member in charge of this consultation. */
  assigneeId?: string
  /** Internal note written by the team; never shown to the customer. */
  adminNote?: string
  createdAt: string
  updatedAt: string
  /** Who cancelled it. */
  cancelledBy?: 'customer' | 'team'
}

/** Requested and confirmed bookings hold their slot; the rest free it. */
export const HOLDS_SLOT: BookingStatus[] = ['requested', 'confirmed']
