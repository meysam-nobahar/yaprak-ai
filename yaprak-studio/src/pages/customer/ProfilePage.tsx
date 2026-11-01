import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, ChevronDown, ImageOff, Ruler, SlidersHorizontal, Sparkles, Sun, TriangleAlert } from 'lucide-react'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { PageHeading } from '@/components/Layout/PageHeading'
import { Segmented } from '@/components/Customer/ChoiceChips'
import { RoomSizer } from '@/components/Customer/RoomSizer'
import { Button } from '@/components/ui/button'
import { catalogService } from '@/services/catalog.service'
import { useProjectStore } from '@/store/project.store'
import { popOnce } from '@/lib/motion'
import type { RoomProfile, ShopCategory } from '@/types/models'
import { pickableCategories } from '@/lib/categories'
import { toFa } from '@/utils/format'
import type { RoomType, StyleKey } from '@/types/journey'
import { cn } from '@/lib/utils'

const ROOM_TYPES: { value: RoomType; label: string }[] = [
  { value: 'living-room', label: 'نشیمن' },
  { value: 'dining-room', label: 'پذیرایی' },
  { value: 'bedroom', label: 'اتاق خواب' },
  { value: 'office', label: 'دفتر کار' },
]

/** Each look is shown as a photograph, so the customer chooses a feeling, not a word. */
const STYLES: { value: StyleKey; label: string; hint: string; image: string }[] = [
  { value: 'modern', label: 'مدرن', hint: 'خطوط صاف و تمیز', image: '/images/start/hero-1-sm.webp' },
  { value: 'minimal', label: 'مینیمال', hint: 'ساده و آرام', image: '/images/start/hero-4-sm.webp' },
  { value: 'classic', label: 'کلاسیک', hint: 'پرجزئیات و رسمی', image: '/images/start/hero-3-sm.webp' },
  { value: 'scandinavian', label: 'اسکاندیناوی', hint: 'روشن و گرم', image: '/images/start/hero-2-sm.webp' },
  { value: 'japandi', label: 'ژاپندی', hint: 'طبیعی و کم‌حرف', image: '/images/start/mood-lounger.webp' },
  { value: 'rustic', label: 'روستیک', hint: 'خودمانی و چوبی', image: '/images/start/statement.webp' },
]

const LIGHT_LEVELS: { value: RoomProfile['naturalLight']; label: string }[] = [
  { value: 'low', label: 'کم' },
  { value: 'medium', label: 'متوسط' },
  { value: 'high', label: 'زیاد' },
]

/**
 * Step two. The size of the room is the one thing we must know; the look, the kind of sofa, the room and its light
 * already have sensible answers and wait, folded, for anyone who wants to change them.
 */
export function ProfilePage() {
  const navigate = useNavigate()
  const profile = useProjectStore((s) => s.profile)
  const patch = useProjectStore((s) => s.patchProfile)
  const photo = useProjectStore((s) => s.photo)
  const photoCheck = useProjectStore((s) => s.photoCheck)
  const [categories, setCategories] = useState<ShopCategory[]>([])
  const [more, setMore] = useState(false)
  const [tried, setTried] = useState(false)

  useEffect(() => {
    catalogService.getCategories().then(setCategories).catch(() => setCategories([]))
  }, [])

  // what the shop sells; a choice that no longer exists is forgotten
  const pickable = useMemo(() => pickableCategories(categories), [categories])
  useEffect(() => {
    if (categories.length > 0 && profile.categoryId && !pickable.some((c) => c.id === profile.categoryId)) patch({ categoryId: undefined })
  }, [categories, pickable, profile.categoryId, patch])

  const sized = profile.dimensions.length > 0 && profile.dimensions.width > 0
  const style = STYLES.find((s) => s.value === profile.stylePreference)
  const kind = pickable.find((c) => c.id === profile.categoryId)
  const summary = [style?.label, kind?.name ?? 'همهٔ مدل‌ها', ROOM_TYPES.find((r) => r.value === profile.type)?.label, `نور ${LIGHT_LEVELS.find((l) => l.value === profile.naturalLight)?.label}`].filter(Boolean)

  const next = () => {
    if (!sized) {
      setTried(true)
      document.getElementById('q-size')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    navigate('/studio')
  }

  return (
    <CustomerShell step={2}>
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-14">
        <div className="flex min-w-0 flex-col gap-10">
          <PageHeading eyebrow="اندازهٔ اتاق" icon={Ruler} title="اتاقتان چقدر جا دارد؟" description="با ابعاد اتاق، مبلی پیشنهاد می‌دهیم که درست سر جایش بنشیند." />

          <section data-anim="block" id="q-size" aria-label="ابعاد اتاق" className="flex scroll-mt-28 flex-col gap-3">
            <RoomSizer value={profile.dimensions} onChange={(dimensions) => patch({ dimensions })} />
            {tried && !sized && <p role="alert" className="flex items-center gap-2 text-label font-semibold text-warning-strong"><TriangleAlert className="size-4" aria-hidden /> طول و عرض اتاق را بنویسید یا یکی از اندازه‌های آماده را بزنید.</p>}
          </section>

          {/* the rest is optional and already answered */}
          <section data-anim="block" aria-labelledby="q-more" className="flex flex-col gap-6">
            <button
              type="button"
              id="q-more"
              aria-expanded={more}
              onClick={() => setMore(!more)}
              className="group flex w-full cursor-pointer flex-wrap items-center gap-x-4 gap-y-3 rounded-[24px] border border-border-soft bg-surface/70 p-4 text-start transition-colors hover:bg-surface sm:p-5"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-leaf-soft text-brand-green"><SlidersHorizontal className="size-5" strokeWidth={1.6} aria-hidden /></span>
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="flex items-center gap-2 text-body-lg font-bold">سلیقه و جزئیات <span className="rounded-full bg-surface-soft px-2.5 py-0.5 text-caption font-semibold text-text-muted">اختیاری</span></span>
                <span className="flex flex-wrap gap-1.5">
                  {summary.map((s) => <span key={s} className="rounded-full border border-border-soft bg-surface px-2.5 py-0.5 text-caption font-semibold text-text-secondary">{s}</span>)}
                </span>
              </span>
              <span className="flex items-center gap-1 text-label font-semibold text-brand-green">
                {more ? 'بستن' : 'تغییر'}
                <ChevronDown className={cn('size-4 transition-transform duration-300', more && 'rotate-180')} aria-hidden />
              </span>
            </button>

            <div className={cn('grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]', more ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')} inert={!more}>
              <div className="flex min-h-0 flex-col gap-10 overflow-hidden">
                <div className="flex flex-col gap-4">
                  <h2 className="text-h3 font-bold">کدام حال‌وهوا را بیشتر دوست دارید؟</h2>
                  <div role="radiogroup" aria-label="حال‌وهوا" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {STYLES.map((s) => {
                      const on = profile.stylePreference === s.value
                      return (
                        <button
                          key={s.value}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={(e) => { patch({ stylePreference: s.value }); popOnce(e.currentTarget) }}
                          className={cn('group relative aspect-[4/5] cursor-pointer overflow-hidden rounded-[22px] text-start outline-offset-4 transition-shadow sm:aspect-[4/3]', on ? 'shadow-[0_0_0_3px_var(--color-brand-green)]' : 'shadow-[0_0_0_1px_var(--color-border-soft)]')}
                        >
                          <img src={s.image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none" />
                          <span aria-hidden className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
                          <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 p-4 text-white">
                            <span className="text-body-lg font-bold">{s.label}</span>
                            <span className="text-caption text-white/80">{s.hint}</span>
                          </span>
                          {on && <span className="absolute end-3 top-3 flex size-8 items-center justify-center rounded-full bg-brand-green text-white shadow-md"><Check className="size-4" aria-hidden /></span>}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {pickable.length > 0 && (
                  <div className="flex flex-col gap-4">
                    <h2 className="text-h3 font-bold">چه مبلی می‌خواهید؟</h2>
                    <div role="radiogroup" aria-label="نوع مبل" className="flex flex-wrap gap-2">
                      {pickable.map((c) => {
                        const on = profile.categoryId === c.id
                        return (
                          <button
                            key={c.id}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={(e) => { patch({ categoryId: on ? undefined : c.id }); popOnce(e.currentTarget) }}
                            className={cn('inline-flex h-14 cursor-pointer items-center gap-3 rounded-full border bg-surface pe-5 ps-1.5 transition-colors', on ? 'border-brand-green bg-leaf-soft' : 'border-border-soft hover:border-border-default')}
                          >
                            <span className="bg-stage flex size-11 items-center justify-center overflow-hidden rounded-full">
                              {c.image ? <img src={c.image} alt="" loading="lazy" className="size-full object-contain p-1 mix-blend-multiply" /> : <ImageOff className="size-4 text-text-muted" aria-hidden />}
                            </span>
                            <span className="flex flex-col leading-snug">
                              <span className="text-label font-bold">{c.name}</span>
                              <span className="text-caption text-text-muted">{toFa(c.productCount)} مدل</span>
                            </span>
                            {on && <Check className="size-4 text-brand-green" aria-hidden />}
                          </button>
                        )
                      })}
                    </div>
                    <p className="text-caption text-text-muted">انتخاب نکنید تا از همهٔ مدل‌ها پیشنهاد بدهیم.</p>
                  </div>
                )}

                <div className="grid gap-6 sm:grid-cols-2">
                  <div className="flex flex-col gap-3">
                    <h2 className="text-label font-bold">مبل برای کدام فضاست؟</h2>
                    <Segmented label="نوع فضا" value={profile.type} options={ROOM_TYPES} onChange={(type) => patch({ type })} />
                  </div>
                  <div className="flex flex-col gap-3">
                    <h2 className="flex items-center gap-2 text-label font-bold"><Sun className="size-4 text-champagne" aria-hidden /> نور اتاق</h2>
                    <Segmented label="نور طبیعی اتاق" value={profile.naturalLight} options={LIGHT_LEVELS} onChange={(naturalLight) => patch({ naturalLight })} />
                    <p className="text-caption text-text-muted">{photoCheck ? 'از روی عکس شما حدس زدیم.' : 'اگر نمی‌دانید، «متوسط» بماند.'}</p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        <aside data-anim="aside" className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          <div className="relative hidden overflow-hidden rounded-[28px] lg:block">
            <img src={photo?.url ?? '/images/room-studio.jpg'} alt="اتاق شما" className="aspect-[4/5] w-full object-cover" />
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/60 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5 text-white">
              <span className="flex flex-col leading-snug">
                <span className="text-caption text-white/75">اتاق شما</span>
                <span className="text-body-lg font-bold">{sized ? `${toFa(profile.dimensions.length)} × ${toFa(profile.dimensions.width)} متر` : (photo?.label ?? 'عکس اتاق')}</span>
              </span>
              <Link to="/start" className="glass inline-flex min-h-10 items-center rounded-full px-4 text-caption font-semibold text-text-primary">تغییر عکس</Link>
            </div>
          </div>
          {photoCheck?.hints.map((h) => (
            <p key={h} className="hidden items-start gap-2 rounded-2xl bg-warning/10 p-3 text-caption text-text-secondary lg:flex">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden /> {h}
            </p>
          ))}

          <ActionBar>
            <Button size="lg" className="w-full" onClick={next}>
              <Sparkles aria-hidden /> پیشنهاد مبل برای من <ArrowLeft aria-hidden />
            </Button>
            {!sized && <p className="text-center text-caption text-text-muted">اول ابعاد اتاق را بنویسید.</p>}
          </ActionBar>
        </aside>
      </div>
    </CustomerShell>
  )
}
