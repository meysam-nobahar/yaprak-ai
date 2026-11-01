import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { badRequest, conflict, notFound } from '../lib/errors'
import type { Ctx } from './context'

const Name = z.string().trim().min(1, 'نام برچسب را بنویسید.').max(40, 'نام برچسب حداکثر ۴۰ حرف است.')

/** Tags are plain words on products and customers; this lists every one in use, and lets the team add, rename, merge and delete them everywhere at once. */
export function registerTagsAdmin(admin: FastifyInstance, { db }: Ctx) {
  const usage = () => {
    const map = new Map<string, { name: string; products: number; customers: number; registered: boolean }>()
    const row = (name: string) => {
      let r = map.get(name)
      if (!r) map.set(name, (r = { name, products: 0, customers: 0, registered: false }))
      return r
    }
    for (const p of db.products.list()) for (const t of new Set(p.tags)) row(t).products++
    for (const c of db.customers.list()) for (const t of new Set(c.tags ?? [])) row(t).customers++
    for (const t of db.tagRegistry.list()) row(t.id).registered = true
    return [...map.values()].sort((a, b) => b.products + b.customers - (a.products + a.customers) || a.name.localeCompare(b.name, 'fa'))
  }

  admin.get('/api/admin/tags', async () => usage())

  admin.post('/api/admin/tags', async (req, reply) => {
    const { name } = z.object({ name: Name }).parse(req.body)
    if (usage().some((t) => t.name === name)) throw conflict('TAG_EXISTS', `برچسب «${name}» از قبل هست.`)
    db.tagRegistry.upsert({ id: name, createdAt: new Date().toISOString(), by: req.adminUser?.name })
    return reply.code(201).send(usage())
  })

  /** Renames a tag everywhere. Giving it the name of an existing tag merges the two. */
  admin.put('/api/admin/tags', async (req) => {
    const { from, to } = z.object({ from: Name, to: Name }).parse(req.body)
    if (!usage().some((t) => t.name === from)) throw notFound('این برچسب پیدا نشد.')
    if (from === to) return usage()
    const swap = (tags: string[]) => [...new Set(tags.map((t) => (t === from ? to : t)))]
    for (const p of db.products.filter((x) => x.tags.includes(from))) db.products.upsert({ ...p, tags: swap(p.tags) })
    for (const c of db.customers.filter((x) => Boolean(x.tags?.includes(from)))) db.customers.upsert({ ...c, tags: swap(c.tags ?? []) })
    if (db.tagRegistry.get(from)) {
      db.tagRegistry.remove(from)
      db.tagRegistry.upsert({ id: to, createdAt: new Date().toISOString(), by: req.adminUser?.name })
    }
    return usage()
  })

  admin.delete<{ Querystring: { name?: string } }>('/api/admin/tags', async (req) => {
    const parsed = Name.safeParse(req.query.name)
    if (!parsed.success) throw badRequest('TAG_REQUIRED', 'نام برچسب را بدهید.')
    const name = parsed.data
    if (!usage().some((t) => t.name === name)) throw notFound('این برچسب پیدا نشد.')
    for (const p of db.products.filter((x) => x.tags.includes(name))) db.products.upsert({ ...p, tags: p.tags.filter((t) => t !== name) })
    for (const c of db.customers.filter((x) => Boolean(x.tags?.includes(name)))) db.customers.upsert({ ...c, tags: (c.tags ?? []).filter((t) => t !== name) })
    db.tagRegistry.remove(name)
    return usage()
  })
}
