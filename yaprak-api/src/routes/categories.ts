import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { CategoryInputSchema, chainOf } from '../catalog/categories'
import type { Category } from '../catalog/categories'
import type { Db } from '../db/store'
import { badRequest, conflict, notFound } from '../lib/errors'
import type { Ctx } from './context'

/** ids of a category and everything below it */
function subtreeIds(categories: Category[], id: string): Set<string> {
  const ids = new Set<string>([id])
  let grew = true
  while (grew) {
    grew = false
    for (const c of categories) if (c.parentId && ids.has(c.parentId) && !ids.has(c.id)) { ids.add(c.id); grew = true }
  }
  return ids
}

const productsIn = (db: Db, ids: Set<string>) => db.products.filter((p) => p.status === 'active' && Boolean(p.categoryId) && ids.has(p.categoryId!))

/** What customers see: the active tree with how many products each branch holds, and a picture for each card. No AI texts. */
export function registerCategories(app: FastifyInstance, ctx: Ctx) {
  const { db } = ctx
  app.get('/api/catalog/categories', async () => {
    const all = db.categories.list()
    return all
      .filter((c) => c.status === 'active')
      .sort((a, b) => a.order - b.order)
      .map((c) => {
        const inside = productsIn(db, subtreeIds(all, c.id))
        const cover = c.image ?? inside.find((p) => p.images[0])?.images[0]
        return { id: c.id, name: c.name, parentId: c.parentId, image: cover ?? null, productCount: inside.length }
      })
  })
}

/** The team's side: add, edit, order and remove categories, and write what the image model is told about each. */
export function registerCategoriesAdmin(admin: FastifyInstance, ctx: Ctx) {
  const { db } = ctx

  const view = (c: Category, all: Category[]) => ({
    ...c,
    productCount: db.products.filter((p) => p.categoryId === c.id && p.status !== 'archived').length,
    childCount: all.filter((x) => x.parentId === c.id).length,
  })

  admin.get('/api/admin/categories', async () => {
    const all = db.categories.list()
    return all.sort((a, b) => a.order - b.order).map((c) => view(c, all))
  })

  const save = (id: string | undefined, body: unknown) => {
    const input = CategoryInputSchema.parse(body)
    const all = db.categories.list()
    const existing = id ? all.find((c) => c.id === id) : undefined
    if (id && !existing) throw notFound('دسته‌بندی پیدا نشد.')
    if (input.parentId) {
      if (!all.some((c) => c.id === input.parentId)) throw badRequest('PARENT_NOT_FOUND', 'دستهٔ والد پیدا نشد.')
      if (id && subtreeIds(all, id).has(input.parentId)) throw badRequest('PARENT_LOOP', 'یک دسته را نمی‌شود زیرمجموعهٔ خودش یا فرزندانش کرد.')
      if (chainOf(all, input.parentId).length >= 3) throw badRequest('TOO_DEEP', 'دسته‌بندی بیش از سه سطح نمی‌شود.')
    }
    const same = all.find((c) => c.id !== id && c.parentId === (input.parentId ?? null) && c.name.trim() === input.name.trim())
    if (same) throw conflict('DUPLICATE_CATEGORY', `در این بخش دسته‌ای به نام «${input.name}» هست.`)
    const now = new Date().toISOString()
    const siblings = all.filter((c) => c.parentId === (input.parentId ?? null))
    const order = input.order ?? existing?.order ?? (siblings.length ? Math.max(...siblings.map((c) => c.order)) + 1 : 0)
    const saved = db.categories.upsert({ ...(existing ?? { id: `cat-${randomUUID().slice(0, 8)}`, createdAt: now }), ...input, parentId: input.parentId ?? null, order, updatedAt: now } as Category)
    return view(saved, db.categories.list())
  }

  admin.post('/api/admin/categories', async (req, reply) => reply.code(201).send(save(undefined, req.body)))
  admin.put<{ Params: { id: string } }>('/api/admin/categories/:id', async (req) => save(req.params.id, req.body))

  /** New order for a group of siblings: the ids in the order they should appear. */
  admin.post('/api/admin/categories/reorder', async (req) => {
    const { ids } = z.object({ ids: z.array(z.string()).min(1).max(100) }).parse(req.body)
    ids.forEach((id, i) => {
      const c = db.categories.get(id)
      if (c && c.order !== i) db.categories.upsert({ ...c, order: i, updatedAt: new Date().toISOString() })
    })
    const all = db.categories.list()
    return all.sort((a, b) => a.order - b.order).map((c) => view(c, all))
  })

  admin.delete<{ Params: { id: string } }>('/api/admin/categories/:id', async (req, reply) => {
    const c = db.categories.get(req.params.id)
    if (!c) throw notFound('دسته‌بندی پیدا نشد.')
    const all = db.categories.list()
    if (all.some((x) => x.parentId === c.id)) throw conflict('HAS_CHILDREN', 'این دسته زیرمجموعه دارد. اول آن‌ها را پاک یا جابه‌جا کنید.')
    const used = db.products.filter((p) => p.categoryId === c.id).length
    if (used > 0) throw conflict('HAS_PRODUCTS', `${used} محصول در این دسته هست. اول آن‌ها را به دستهٔ دیگری ببرید (یا دسته را «پنهان» کنید).`)
    db.categories.remove(c.id)
    return reply.code(204).send()
  })
}
