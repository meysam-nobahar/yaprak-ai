import type { Db } from '../db/store'
import type { Storage } from '../storage'

const DAY_MS = 86_400_000

/** "/files/generated/x.jpg" -> "generated/x.jpg"; anything that is not one of our own files (catalog images) is left alone. */
const fileKey = (url?: string | null) => (url && url.startsWith('/files/') ? url.slice('/files/'.length) : undefined)

async function removeFiles(storage: Storage, urls: (string | undefined | null)[]) {
  for (const k of new Set(urls.map(fileKey).filter((x): x is string => Boolean(x)))) await storage.remove(k).catch(() => undefined)
}

/**
 * Erases what a visitor who never signed up left behind, once it is older than `days`: their room photos, the previews
 * built from them and their idle chats. Work done by the team for a customer (staff previews) is never touched, and neither
 * is anything that belongs to an account. `days` = 0 turns it off.
 */
export async function purgeGuestData(db: Db, storage: Storage, days: number, now = Date.now()): Promise<{ jobs: number; uploads: number; conversations: number }> {
  const out = { jobs: 0, uploads: 0, conversations: 0 }
  if (days <= 0) return out
  const cutoff = now - days * DAY_MS
  const isGuest = (clientId: string) => !clientId.startsWith('staff-')

  const keptRoomIds = new Set(db.generations.filter((j) => Boolean(j.customerId)).map((j) => j.input.roomPhotoId))
  for (const j of db.generations.filter((x) => !x.customerId && isGuest(x.clientId) && Date.parse(x.createdAt) < cutoff && x.status !== 'queued' && x.status !== 'running')) {
    await removeFiles(storage, [j.result?.imageUrl])
    db.generations.remove(j.id)
    out.jobs += 1
  }
  for (const u of db.uploads.filter((x) => x.scope === 'room' && isGuest(x.clientId ?? '') && Date.parse(x.createdAt) < cutoff && !keptRoomIds.has(x.id))) {
    await removeFiles(storage, [u.url])
    db.uploads.remove(u.id)
    out.uploads += 1
  }
  for (const c of db.conversations.filter((x) => !x.customerId && x.status !== 'waiting_human' && x.status !== 'human' && Date.parse(x.lastMessageAt) < cutoff)) {
    for (const m of db.messages.filter((x) => x.conversationId === c.id)) db.messages.remove(m.id)
    db.conversations.remove(c.id)
    out.conversations += 1
  }
  return out
}

/**
 * Deletes an account and everything tied to it: previews and photos, chats, bot links. Quotes stay (they are the shop's
 * financial records) but lose the person's name and number.
 */
export async function deleteCustomerData(db: Db, storage: Storage, customerId: string): Promise<boolean> {
  const customer = db.customers.get(customerId)
  if (!customer) return false
  const jobs = db.generations.filter((j) => j.customerId === customerId)
  const clientIds = new Set(jobs.map((j) => j.clientId))
  for (const j of jobs) {
    await removeFiles(storage, [j.result?.imageUrl])
    db.generations.remove(j.id)
  }
  const roomIds = new Set(jobs.map((j) => j.input.roomPhotoId))
  for (const u of db.uploads.filter((x) => roomIds.has(x.id) || Boolean(x.clientId && clientIds.has(x.clientId) && x.scope === 'room'))) {
    await removeFiles(storage, [u.url])
    db.uploads.remove(u.id)
  }
  for (const c of db.conversations.filter((x) => x.customerId === customerId)) {
    for (const m of db.messages.filter((x) => x.conversationId === c.id)) db.messages.remove(m.id)
    db.conversations.remove(c.id)
  }
  for (const i of db.identities.filter((x) => x.customerId === customerId)) db.identities.remove(i.id)
  for (const q of db.quotes.filter((x) => x.customerId === customerId)) db.quotes.upsert({ ...q, customer: { name: 'مشتری حذف‌شده', phone: '' } })
  for (const b of db.bookings.filter((x) => x.customerId === customerId)) db.bookings.remove(b.id)
  for (const m of db.waOutbox.filter((x) => x.customerId === customerId)) db.waOutbox.remove(m.id)
  db.customers.remove(customerId)
  return true
}
