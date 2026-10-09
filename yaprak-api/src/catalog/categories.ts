import { createHash } from 'node:crypto'
import { z } from 'zod'
import { DimensionsSchema } from '../contracts'
import type { Product } from '../contracts'

/**
 * What to do with furniture that is already in the customer's photo:
 *  - inherit: ask the parent category (the root default is `sofas`)
 *  - sofas: remove every sofa / loveseat (and an armchair in the way), then place the new piece
 *  - same-type: remove only pieces of the same kind as the new one, keep everything else
 *  - none: keep everything, the new piece is an addition (a pouf, a children's sofa)
 */
export const EXISTING_POLICIES = ['inherit', 'sofas', 'same-type', 'none'] as const
export type ExistingPolicy = (typeof EXISTING_POLICIES)[number]
export type ResolvedPolicy = Exclude<ExistingPolicy, 'inherit'>

/** The part of a category that is read by the image model. Written in English, short and concrete. */
export const CategoryAiSchema = z.object({
  /** Short English noun phrase for what this is ("L-shaped sectional sofa", "pouf / ottoman"). Used in sentences of the prompt. */
  kind: z.string().trim().max(60).default(''),
  /** What this kind of furniture is and how it looks, beyond what each product says. */
  brief: z.string().trim().max(600).default(''),
  /** Where and how it is normally placed in a room. */
  placement: z.string().trim().max(500).default(''),
  /** Typical sizes and proportions in real-world terms. */
  scale: z.string().trim().max(400).default(''),
  existing: z.enum(EXISTING_POLICIES).default('inherit'),
  /** Things the model must not do for this kind of furniture. */
  avoid: z.array(z.string().trim().min(1).max(120)).max(10).default([]),
  /** Used when a product has no dimensions of its own (cm). */
  typicalSize: DimensionsSchema.optional(),
})
export type CategoryAi = z.infer<typeof CategoryAiSchema>

export const CategorySchema = z.object({
  id: z.string(),
  name: z.string().min(2),
  parentId: z.string().nullable().default(null),
  /** Picture shown on the customer's choice cards; when empty the first product's photo is used. */
  image: z.string().optional(),
  order: z.number().int().default(0),
  status: z.enum(['active', 'hidden']).default('active'),
  /** A note for the team (Persian). Never sent to the model. */
  description: z.string().max(300).default(''),
  ai: CategoryAiSchema.default(() => CategoryAiSchema.parse({})),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type Category = z.infer<typeof CategorySchema>

export const CategoryInputSchema = CategorySchema.omit({ id: true, createdAt: true, updatedAt: true, order: true }).extend({
  name: z.string().trim().min(2, 'نام دسته‌بندی را بنویسید.').max(60),
  image: z.string().max(300).optional(),
  order: z.number().int().min(0).max(9999).optional(),
})
export type CategoryInput = z.infer<typeof CategoryInputSchema>

/** What a product gets from its category, frozen into the job so a later edit never changes an old result. */
export interface ResolvedGuidance {
  categoryId: string
  /** Names from the root to this category, for the admin and for the prompt heading. */
  path: string[]
  kind: string
  brief: string
  placement: string
  scale: string
  existing: ResolvedPolicy
  avoid: string[]
  typicalSize?: { width: number; depth: number; height: number }
  /** Short fingerprint, so results can be traced to the guidance they were built with. */
  hash: string
}

const MAX_DEPTH = 4

/** The category and its ancestors, nearest first. Loops and missing parents end the chain instead of hanging. */
export function chainOf(categories: Category[], id: string | null | undefined): Category[] {
  const out: Category[] = []
  let cur = id ? categories.find((c) => c.id === id) : undefined
  while (cur && out.length < MAX_DEPTH && !out.some((c) => c.id === cur!.id)) {
    out.push(cur)
    cur = cur.parentId ? categories.find((c) => c.id === cur!.parentId) : undefined
  }
  return out
}

const nearest = <T>(chain: Category[], pick: (c: Category) => T | undefined | '' ): T | undefined => {
  for (const c of chain) {
    const v = pick(c)
    if (v !== undefined && v !== '') return v as T
  }
  return undefined
}

/**
 * Layers a category on top of its parents: the brief and the avoid list add up (general first, specific last),
 * while placement, scale, kind, size and the existing-furniture policy come from the nearest category that sets them.
 */
export function resolveGuidance(categories: Category[], id: string | null | undefined): ResolvedGuidance | undefined {
  const chain = chainOf(categories, id)
  if (chain.length === 0) return undefined
  const rootFirst = [...chain].reverse()
  const brief = rootFirst.map((c) => c.ai.brief).filter(Boolean).join(' ')
  const avoid = [...new Set(rootFirst.flatMap((c) => c.ai.avoid))]
  const policy = nearest<ExistingPolicy>(chain, (c) => (c.ai.existing === 'inherit' ? undefined : c.ai.existing)) ?? 'sofas'
  const body = {
    categoryId: chain[0].id,
    path: rootFirst.map((c) => c.name),
    kind: nearest<string>(chain, (c) => c.ai.kind) ?? '',
    brief,
    placement: nearest<string>(chain, (c) => c.ai.placement) ?? '',
    scale: nearest<string>(chain, (c) => c.ai.scale) ?? '',
    existing: policy as ResolvedPolicy,
    avoid,
    typicalSize: nearest<NonNullable<CategoryAi['typicalSize']>>(chain, (c) => c.ai.typicalSize),
  }
  return { ...body, hash: createHash('sha1').update(JSON.stringify(body)).digest('hex').slice(0, 8) }
}

/** Dimensions to speak about: the product's own, else the category's typical size. */
export function effectiveDimensions(product: { dimensions?: Product['dimensions'] }, guidance?: ResolvedGuidance): Product['dimensions'] | undefined {
  return product.dimensions && product.dimensions.width > 0 ? product.dimensions : guidance?.typicalSize
}

/** {{product_name}}, {{width}}, {{depth}}, {{height}} may be used inside category texts; anything else is dropped. */
export function fillCategoryText(text: string, product: { name: string; dimensions?: Product['dimensions'] }, guidance?: ResolvedGuidance): string {
  const d = effectiveDimensions(product, guidance)
  const values: Record<string, string> = { product_name: product.name, width: d ? String(d.width) : '', depth: d ? String(d.depth) : '', height: d ? String(d.height) : '' }
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, key: string) => values[key] ?? '')
}

/* ---------- the built-in categories (seeded once; the team edits them afterwards) ---------- */

const NOW = '2026-01-01T00:00:00.000Z'
const ai = (over: Partial<CategoryAi>): CategoryAi => CategoryAiSchema.parse(over)

export const ROOT_CATEGORY_ID = 'cat-furniture'

export const seedCategories: Category[] = [
  {
    id: ROOT_CATEGORY_ID, name: 'مبلمان', parentId: null, order: 0, status: 'active', description: 'دستهٔ اصلی؛ تنظیمات این‌جا به همهٔ زیردسته‌ها می‌رسد مگر خودشان عوض کنند.',
    ai: ai({ kind: 'sofa', brief: 'Upholstered living-room furniture sold by Yaprak. Reproduce the reference photo faithfully and keep real-world proportions.', existing: 'sofas' }),
    createdAt: NOW, updatedAt: NOW,
  },
  {
    id: 'cat-set', name: 'ست مبلمان', parentId: ROOT_CATEGORY_ID, order: 1, status: 'active', description: 'سرویس کامل مبل (مبل و صندلی‌های هماهنگ).',
    ai: ai({
      kind: 'sofa set (a sofa with matching armchairs)',
      brief: 'A matching set: the pieces share the same fabric, legs and style.',
      placement: 'Arrange the pieces as one conversation group around the coffee table when there is one: the main sofa against the longest free wall, the armchairs angled toward it.',
      scale: 'A full set fills most of the seating area; keep each piece at its real size and leave walking space between them.',
      existing: 'sofas', typicalSize: { width: 220, depth: 95, height: 85 },
    }),
    createdAt: NOW, updatedAt: NOW,
  },
  {
    id: 'cat-single', name: 'تک نفره', parentId: ROOT_CATEGORY_ID, order: 2, status: 'active', description: 'صندلی و مبل یک‌نفره.',
    ai: ai({
      kind: 'single-seat armchair',
      brief: 'A single armchair, not a sofa.',
      placement: 'Angled toward the room in a corner, beside a window, or next to the main sofa. Do not put it in the middle of a long wall that a sofa already uses.',
      scale: 'About 75-90 cm wide, with a seat roughly 45 cm high.',
      existing: 'same-type', typicalSize: { width: 80, depth: 85, height: 85 },
    }),
    createdAt: NOW, updatedAt: NOW,
  },
  {
    id: 'cat-two', name: 'دو نفره', parentId: ROOT_CATEGORY_ID, order: 3, status: 'active', description: 'مبل دو نفره (لاوسیت).',
    ai: ai({ kind: 'two-seat sofa (loveseat)', placement: 'Against a wall or under a window, or opposite the main seating.', scale: 'About 140-170 cm wide.', existing: 'sofas', typicalSize: { width: 150, depth: 85, height: 85 } }),
    createdAt: NOW, updatedAt: NOW,
  },
  {
    id: 'cat-three', name: 'سه نفره', parentId: ROOT_CATEGORY_ID, order: 4, status: 'active', description: 'مبل سه نفره.',
    ai: ai({ kind: 'three-seat sofa', placement: 'Centered against the longest free wall, facing the room, with the coffee table in front.', scale: 'About 190-240 cm wide.', existing: 'sofas', typicalSize: { width: 210, depth: 90, height: 85 } }),
    createdAt: NOW, updatedAt: NOW,
  },
  {
    id: 'cat-l', name: 'مبل ال', parentId: ROOT_CATEGORY_ID, order: 5, status: 'active', description: 'مبل ال‌شکل و ماژولار.',
    ai: ai({
      kind: 'L-shaped sectional sofa',
      brief: 'An L-shaped sectional: one long run plus a chaise or return. The chaise side must match the reference photo.',
      placement: 'In a corner, or with the long side against the longest free wall; the chaise extends into the room without blocking a door or a walkway.',
      scale: 'The long side is about 250-330 cm and the chaise side about 150-180 cm. It is the largest piece in the room.',
      existing: 'sofas', typicalSize: { width: 285, depth: 167, height: 85 },
    }),
    createdAt: NOW, updatedAt: NOW,
  },
  {
    id: 'cat-sleeper', name: 'مبل تختخواب‌شو', parentId: ROOT_CATEGORY_ID, order: 6, status: 'active', description: 'مبل تخت‌شو؛ در تصویر به‌صورت مبل بسته نشان داده می‌شود.',
    ai: ai({
      kind: 'sofa bed',
      brief: 'A sofa that converts into a bed. Show it folded in sofa mode, never unfolded.',
      placement: 'Against a wall with enough free floor in front for it to open.',
      scale: 'About 190-220 cm wide and a little deeper than an ordinary sofa.',
      existing: 'sofas', avoid: ['showing the bed unfolded', 'adding bedding or pillows that are not in the reference'], typicalSize: { width: 200, depth: 95, height: 85 },
    }),
    createdAt: NOW, updatedAt: NOW,
  },
  {
    id: 'cat-kids', name: 'مبلمان کودک', parentId: ROOT_CATEGORY_ID, order: 7, status: 'active', description: 'مبل و صندلی کودک.',
    ai: ai({
      kind: "children's sofa or armchair",
      brief: "A small piece of furniture for a child. It must look child-sized next to adult furniture.",
      placement: 'On a free part of the floor, near the play area or a window, facing the room. It does not replace anything.',
      scale: 'Seat about 25-30 cm high and the whole piece about 50-70 cm wide.',
      existing: 'none', avoid: ['adult proportions', 'making it as large as an ordinary armchair'], typicalSize: { width: 70, depth: 55, height: 50 },
    }),
    createdAt: NOW, updatedAt: NOW,
  },
  {
    id: 'cat-pouf', name: 'پاف', parentId: ROOT_CATEGORY_ID, order: 8, status: 'active', description: 'پاف و زیرپایی.',
    ai: ai({
      kind: 'pouf / ottoman',
      brief: 'A small soft stool or ottoman, not a sofa.',
      placement: 'In front of the main sofa as a footrest, or beside it; on the rug when there is one. Never in a walkway or in front of a door.',
      scale: 'About 40-50 cm tall and 45-70 cm wide.',
      existing: 'none', avoid: ['replacing or removing the existing sofa', 'making it larger than a coffee table'], typicalSize: { width: 55, depth: 55, height: 42 },
    }),
    createdAt: NOW, updatedAt: NOW,
  },
]

/** Best first guess of a category for a product that has none (the team can change it afterwards). */
export function guessCategoryId(p: Pick<Product, 'id' | 'collection' | 'tags' | 'seats'>): string {
  if (p.collection.includes('ال‌شکل') || p.tags.includes('ال‌شکل') || p.tags.includes('ماژولار')) return 'cat-l'
  if (p.id === 'prd-elf' || /(^|[^۰-۹0-9])(۲|2)\s*نفر/.test(p.seats)) return 'cat-two'
  return 'cat-three'
}
