import type { AdminUser } from '../contracts'
import type { Db } from '../db/store'

/** Open work a team member holds right now: conversations waiting for or held by them, and customers they own that are not yet bought. */
function load(db: Db, userId: string): number {
  const chats = db.conversations.filter((c) => c.assignedAdminId === userId && (c.status === 'waiting_human' || c.status === 'human')).length
  const customers = db.customers.filter((c) => c.ownerId === userId && (c.stage ?? 'new') !== 'purchase').length
  return chats * 3 + customers
}

/**
 * Who gets the next piece of work: the active team member with the least open work. Sales staff come before the
 * owner account (the owner is only picked when nobody else is active). Ties go to the one who joined first.
 */
export function pickOwner(db: Db): AdminUser | undefined {
  const active = db.users.filter((u) => u.active !== false)
  const staff = active.filter((u) => u.role !== 'admin')
  const pool = staff.length > 0 ? staff : active
  return [...pool].sort((a, b) => load(db, a.id) - load(db, b.id) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id))[0]
}
