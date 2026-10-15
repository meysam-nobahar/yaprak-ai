import type { Fabric, Product, RoomProfile } from '@/types/models'

export interface ProductPick {
  product: Product
  score: number
  /** Why this sofa suits this customer, in the order of importance (at most three). */
  reasons: string[]
}

export interface FabricPick {
  fabric: Fabric
  score: number
  reason: string
}

const STYLE_FA: Record<RoomProfile['stylePreference'], string> = {
  minimal: 'مینیمال', modern: 'مدرن', classic: 'کلاسیک', scandinavian: 'اسکاندیناوی', japandi: 'ژاپندی', rustic: 'روستیک',
}
const ROOM_FA: Record<RoomProfile['type'], string> = { 'living-room': 'اتاق نشیمن', bedroom: 'اتاق خواب', office: 'دفتر کار', 'dining-room': 'پذیرایی' }

/** Styles that sit close enough to count as a partial match. */
const NEIGHBOURS: Record<RoomProfile['stylePreference'], RoomProfile['stylePreference'][]> = {
  minimal: ['modern', 'scandinavian', 'japandi'],
  modern: ['minimal', 'scandinavian'],
  classic: ['modern', 'rustic'],
  scandinavian: ['minimal', 'japandi', 'modern'],
  japandi: ['minimal', 'scandinavian'],
  rustic: ['classic'],
}

/** Swatches shown in the "colours I don't like" row, as hex so a fabric can be compared with them. */
export const DISLIKE_HEX: Record<string, string> = {
  olive: '#6B7A3A', sand: '#D8CBBB', taupe: '#8C7F76', brown: '#7A4A33', terracotta: '#B9533F', rose: '#C9A0AE', mustard: '#D6A63A',
}

const rgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const distance = (a: string, b: string) => {
  const [r1, g1, b1] = rgb(a)
  const [r2, g2, b2] = rgb(b)
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2)
}

const hasTag = (p: Product, style: RoomProfile['stylePreference']) => p.tags.includes(style) || p.tags.includes(STYLE_FA[style])
const isLShape = (p: Product) => p.tags.includes('ال‌شکل') || p.collection.includes('ال‌شکل')
const widthOf = (p: Product) => p.dimensions?.width ?? 0
const seatsCount = (p: Product) => {
  const n = p.seats.match(/[۰-۹0-9]+/)
  if (!n) return 0
  return Number(n[0].replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))))
}

const LIGHT_FA = { low: 'نور کم', medium: 'نور متوسط', high: 'نور زیاد' } as const

/**
 * What the suggestions were really built from: always the style, room type and light the customer chose, and the optional
 * answers (household, colours, how the sofa is used) only if they were given. The screen quotes this, so it never claims a signal we do not have.
 */
export function usedSignals(profile: Pick<RoomProfile, 'stylePreference' | 'type' | 'naturalLight' | 'hasPet' | 'hasChild' | 'colorPreferences' | 'dislikedColors' | 'sofaUses'> & { householdAnswered?: boolean }): string[] {
  const out = [`سبک ${STYLE_FA[profile.stylePreference]}`, ROOM_FA[profile.type], LIGHT_FA[profile.naturalLight] ?? 'نور اتاق']
  if (profile.householdAnswered || profile.hasPet || profile.hasChild) out.push('اعضای خانه')
  if (profile.colorPreferences.length > 0 || profile.dislikedColors.length > 0) out.push('رنگ‌های موردعلاقه و ناپسند')
  if (profile.sofaUses.length > 0) out.push('نوع استفاده از مبل')
  return out
}

/** Fabrics ranked for this household; the first one is what a sofa gets by default. */
export function pickFabrics(profile: RoomProfile | Omit<RoomProfile, 'createdAt'>, fabrics: Fabric[], allowed?: string[]): FabricPick[] {
  const pool = fabrics.filter((f) => !allowed || allowed.length === 0 || allowed.includes(f.id))
  const wantsLight = profile.colorPreferences.includes('light')
  const wantsDark = profile.colorPreferences.includes('dark')
  const wantsWarm = profile.colorPreferences.includes('warm')
  const wantsNeutral = profile.colorPreferences.includes('neutral')
  const disliked = profile.dislikedColors.map((c) => DISLIKE_HEX[c]).filter(Boolean)

  return pool
    .map((f) => {
      const pr = f.properties
      let score = pr.durability
      let reason = 'رنگ و بافتش با سبک انتخابی شما می‌خواند.'
      let best = 0
      const note = (weight: number, text: string) => {
        score += weight
        if (weight > best) { best = weight; reason = text }
      }
      if (profile.hasPet) {
        if (pr.petFriendly) note(6, 'بافتش در برابر چنگ حیوان خانگی مقاوم است.')
        else score -= 2
      }
      if (profile.hasChild) {
        if (pr.antiStain) note(6, 'ضدلک است و با وجود کودک راحت تمیز می‌شود.')
        else if (pr.waterResistant) note(4, 'در برابر ریختن مایعات مقاوم است.')
        else score -= 2
      }
      if (profile.sofaUses.includes('sleep') && pr.durability >= 4) note(3, 'برای خواب مهمان و استفادهٔ زیاد بادوام است.')
      if (wantsLight) { if (pr.lightness >= 4) note(4, 'رنگ روشنش اتاق را بازتر نشان می‌دهد.'); else if (pr.lightness <= 2) score -= 2 }
      if (wantsDark) { if (pr.lightness <= 2) note(4, 'رنگ تیره‌اش با سلیقهٔ شما می‌خواند.'); else if (pr.lightness >= 4) score -= 2 }
      if (wantsWarm && pr.warmth >= 4) note(3, 'تُن گرمش به اتاق حس صمیمی می‌دهد.')
      if (wantsNeutral && pr.warmth === 3) note(3, 'رنگ خنثایش با هر دکوری هماهنگ می‌شود.')
      if (profile.naturalLight === 'low' && pr.lightness >= 4) note(3, 'اتاق شما کم‌نور است و این رنگ روشن آن را روشن‌تر می‌کند.')
      if (profile.naturalLight === 'high' && pr.lightness <= 2) note(2, 'در نور زیاد اتاق شما رنگ عمیقش بهتر دیده می‌شود.')
      if (disliked.some((d) => distance(d, f.hex) < 70)) score -= 8
      return { fabric: f, score, reason }
    })
    .sort((a, b) => b.score - a.score)
}

/**
 * Picks up to `count` sofas. Every point of the score comes from something the customer said, so the
 * reasons list is simply the points that were awarded.
 */
export function pickProducts(profile: RoomProfile | Omit<RoomProfile, 'createdAt'>, products: Product[], count = 3): ProductPick[] {
  const style = profile.stylePreference
  const area = profile.dimensions.length * profile.dimensions.width
  const small = area > 0 && area < 16
  const large = area >= 28
  const familyUse = profile.sofaUses.includes('guests') || profile.sofaUses.includes('sleep')

  const scored = products
    .filter((p) => p.category === 'sofa')
    .map((p) => {
      let score = 0
      const why: { w: number; text: string }[] = []
      const add = (w: number, text: string) => { score += w; why.push({ w, text }) }

      if (hasTag(p, style)) add(6, `سبک ${STYLE_FA[style]} که انتخاب کردید`)
      else if (NEIGHBOURS[style].some((s) => hasTag(p, s))) add(3, `به سبک ${STYLE_FA[style]} نزدیک است`)

      if (small && !isLShape(p) && (widthOf(p) === 0 || widthOf(p) <= 240)) add(4, 'اندازه‌اش برای اتاق کوچک شما مناسب است')
      if (small && isLShape(p)) score -= 3
      if (large && (isLShape(p) || seatsCount(p) >= 5)) add(4, 'در اتاق بزرگ شما جا باز می‌کند و فضا را پر می‌کند')
      if (!small && !large && area > 0 && isLShape(p)) add(1, 'چیدمان ال‌شکل از فضای اتاق شما خوب استفاده می‌کند')

      if (profile.sofaUses.includes('sleep') && (isLShape(p) || p.tags.includes('ماژولار'))) add(4, 'برای خواب مهمان جای کافی دارد')
      if (familyUse && seatsCount(p) >= 4) add(2, 'برای پذیرایی از مهمان‌ها نشست کافی دارد')
      if (profile.sofaUses.includes('tv') && isLShape(p)) add(2, 'برای تماشای تلویزیون راحت و جمع‌وجور می‌نشینید')
      if (profile.hasChild && p.tags.includes('ماژولار')) add(2, 'ماژول‌ها قابل جابه‌جایی‌اند و برای خانهٔ پرتحرک خوب است')

      if (profile.type === 'bedroom' || profile.type === 'office') {
        if (!isLShape(p)) add(2, `قد و اندازه‌اش برای ${ROOM_FA[profile.type]} متناسب‌تر است`)
        else score -= 2
      }
      return { product: p, score, why }
    })
    .sort((a, b) => b.score - a.score)

  // Keep the three picks different from each other: at most two L-shaped, and not three of one collection.
  const chosen: typeof scored = []
  for (const s of scored) {
    if (chosen.length >= count) break
    if (isLShape(s.product) && chosen.filter((c) => isLShape(c.product)).length >= 2) continue
    chosen.push(s)
  }
  for (const s of scored) {
    if (chosen.length >= count) break
    if (!chosen.includes(s)) chosen.push(s)
  }

  return chosen.map((c) => ({
    product: c.product,
    score: c.score,
    reasons: c.why.sort((a, b) => b.w - a.w).slice(0, 3).map((w) => w.text),
  }))
}
