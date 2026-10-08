import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BedDouble, Briefcase, Check, Eye, ImageOff, Sofa, Sparkles, Sun, TriangleAlert, UtensilsCrossed } from 'lucide-react'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { PageHeading } from '@/components/Layout/PageHeading'
import { Segmented } from '@/components/Customer/ChoiceChips'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { catalogService } from '@/services/catalog.service'
import { useProjectStore } from '@/store/project.store'
import { productCover } from '@/lib/catalog'
import { popOnce } from '@/lib/motion'
import type { Product, RoomProfile } from '@/types/models'
import type { RoomType, StyleKey } from '@/types/journey'
import { cn } from '@/lib/utils'

const ROOM_TYPES: { value: RoomType; label: string; icon: typeof Sofa }[] = [
  { value: 'living-room', label: 'اتاق نشیمن', icon: Sofa },
  { value: 'dining-room', label: 'پذیرایی', icon: UtensilsCrossed },
  { value: 'bedroom', label: 'اتاق خواب', icon: BedDouble },
  { value: 'office', label: 'دفتر کار', icon: Briefcase },
]

const STYLES: { value: StyleKey; label: string; hint: string; tag: string }[] = [
  { value: 'modern', label: 'مدرن', hint: 'خطوط صاف و تمیز', tag: 'مدرن' },
  { value: 'minimal', label: 'مینیمال', hint: 'ساده و آرام', tag: 'مینیمال' },
  { value: 'classic', label: 'کلاسیک', hint: 'پرجزئیات و رسمی', tag: 'کلاسیک' },
  { value: 'scandinavian', label: 'اسکاندیناوی', hint: 'روشن و گرم', tag: 'اسکاندیناوی' },
  { value: 'japandi', label: 'ژاپندی', hint: 'طبیعی و کم‌حرف', tag: 'ژاپندی' },
  { value: 'rustic', label: 'روستیک', hint: 'خودمانی و چوبی', tag: 'روستیک' },
]

/** One recognisable catalog sofa for each look (see public/images/catalog). */
const STYLE_MODEL: Record<StyleKey, string> = {
  modern: 'prd-kia-l', minimal: 'prd-goodman', classic: 'prd-elena', scandinavian: 'prd-toya-l', japandi: 'prd-elf', rustic: 'prd-verta',
}

const LIGHT_LEVELS: { value: RoomProfile['naturalLight']; label: string }[] = [
  { value: 'low', label: 'کم' },
  { value: 'medium', label: 'متوسط' },
  { value: 'high', label: 'زیاد' },
]

/** The first question screen: two taps and the customer is on their way to the first preview. */
export function ProfilePage() {
  const navigate = useNavigate()
  const profile = useProjectStore((s) => s.profile)
  const patch = useProjectStore((s) => s.patchProfile)
  const photo = useProjectStore((s) => s.photo)
  const photoCheck = useProjectStore((s) => s.photoCheck)
  const [products, setProducts] = useState<Product[] | null>(null)

  useEffect(() => {
    catalogService.getProducts().then(setProducts).catch(() => setProducts([]))
  }, [])

  // a real photo of a sofa in each style, so the customer chooses by looking, not by the name of the style
  const covers = useMemo(() => {
    const map: Record<string, string | undefined> = {}
    const used = new Set<string>()
    for (const s of STYLES) {
      // a hand-picked model per style so the six cards look different; the first tagged model is the fallback
      const picked = (products ?? []).find((p) => p.id === STYLE_MODEL[s.value] && productCover(p))
      const hit = picked ?? (products ?? []).find((p) => p.tags.includes(s.tag) && productCover(p) && !used.has(p.id))
      if (hit) used.add(hit.id)
      map[s.value] = hit ? productCover(hit) : undefined
    }
    return map
  }, [products])

  const next = () => navigate('/recommendations')

  return (
    <CustomerShell step={2}>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-8">
        <div className="flex min-w-0 flex-col gap-8">
          <PageHeading
            eyebrow="مرحله‌ی ۲ از ۴"
            title="فقط دو انتخاب، بقیه‌اش با ما"
            description="اول پیش‌نمایش را ببینید؛ سؤال‌های دقیق‌تر را بعد از دیدن نتیجه می‌پرسیم."
          />

          <section data-anim="block" aria-labelledby="q-room" className="flex flex-col gap-4">
            <h2 id="q-room" className="flex items-center gap-3 text-h3 font-bold">
              <span className="flex size-8 items-center justify-center rounded-full bg-brand-green text-label text-white">۱</span>
              مبل برای کدام فضاست؟
            </h2>
            <div role="radiogroup" aria-labelledby="q-room" className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {ROOM_TYPES.map((r) => {
                const on = profile.type === r.value
                return (
                  <button
                    key={r.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={(e) => { patch({ type: r.value }); popOnce(e.currentTarget) }}
                    className={cn(
                      'lift relative flex min-h-28 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 p-4 text-label font-bold transition-colors',
                      on ? 'border-brand-green bg-accent text-brand-green' : 'border-border-soft bg-surface hover:border-border-default'
                    )}
                  >
                    {on && <Check className="absolute end-3 top-3 size-4" aria-hidden />}
                    <r.icon className="size-7" strokeWidth={1.5} aria-hidden />
                    {r.label}
                  </button>
                )
              })}
            </div>
          </section>

          <section data-anim="block" aria-labelledby="q-style" className="flex flex-col gap-4">
            <h2 id="q-style" className="flex items-center gap-3 text-h3 font-bold">
              <span className="flex size-8 items-center justify-center rounded-full bg-brand-green text-label text-white">۲</span>
              کدام حال‌وهوا را بیشتر دوست دارید؟
            </h2>
            <div role="radiogroup" aria-labelledby="q-style" className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {STYLES.map((s) => {
                const on = profile.stylePreference === s.value
                return (
                  <button
                    key={s.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={(e) => { patch({ stylePreference: s.value }); popOnce(e.currentTarget) }}
                    className={cn(
                      'lift group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border-2 bg-surface text-start',
                      on ? 'border-brand-green shadow-sm' : 'border-border-soft hover:border-border-default'
                    )}
                  >
                    <span className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-surface-soft">
                      {covers[s.value] ? (
                        <img src={covers[s.value]} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                      ) : (
                        <ImageOff className="size-6 text-text-muted" aria-hidden />
                      )}
                      {on && (
                        <span className="absolute end-2 top-2 flex size-7 items-center justify-center rounded-full bg-brand-green text-white shadow-xs">
                          <Check className="size-4" aria-hidden />
                        </span>
                      )}
                    </span>
                    <span className="flex flex-col gap-0.5 p-3">
                      <span className="text-body font-bold">{s.label}</span>
                      <span className="text-caption text-text-muted">{s.hint}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>

        <aside data-anim="aside" className="flex flex-col gap-4 xl:sticky xl:top-4 xl:self-start">
          <div className="relative hidden overflow-hidden rounded-xl xl:block">
            <img src={photo?.url ?? '/images/room-studio.jpg'} alt="اتاق شما" className="h-56 w-full object-cover" />
            <span className="absolute start-3 top-3 inline-flex items-center gap-2 rounded-full bg-surface/90 px-4 py-2 text-label font-semibold">
              <Eye className="size-4" aria-hidden /> اتاق شما
            </span>
          </div>

          <Card className="gap-3 p-4">
            <p className="flex items-center gap-2 text-label font-bold"><Sun className="size-4 text-warning" aria-hidden /> نور اتاق</p>
            <Segmented label="نور طبیعی اتاق" value={profile.naturalLight} options={LIGHT_LEVELS} onChange={(naturalLight) => patch({ naturalLight })} />
            <p className="text-caption text-text-muted">
              {photoCheck ? 'از روی عکس شما حدس زدیم؛ اگر درست نیست، عوضش کنید.' : 'اگر ندانید، «متوسط» را بگذارید.'}
            </p>
            {photoCheck?.hints.map((h) => (
              <p key={h} className="flex items-start gap-2 rounded-sm bg-warning/10 p-3 text-caption text-text-secondary">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden /> {h}
              </p>
            ))}
          </Card>

          <ActionBar>
            <div className="flex flex-col gap-3">
              <Button size="lg" className="w-full" onClick={next}>
                <Sparkles aria-hidden /> پیشنهاد مبل برای من <ArrowLeft aria-hidden />
              </Button>
              <Button variant="outline" size="lg" className="hidden w-full xl:inline-flex" onClick={() => navigate('/start')}>
                <ArrowRight aria-hidden /> تغییر عکس
              </Button>
            </div>
          </ActionBar>
        </aside>
      </div>
    </CustomerShell>
  )
}
