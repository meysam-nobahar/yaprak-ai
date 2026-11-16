import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, ChevronLeft, ImageOff, SlidersHorizontal, Sun, TriangleAlert } from 'lucide-react'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { Segmented } from '@/components/Customer/ChoiceChips'
import { RoomSizer } from '@/components/Customer/RoomSizer'
import { Coach } from '@/components/Flow/Coach'
import { RoomPhotoButton } from '@/components/Flow/RoomPhotoButton'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { catalogService } from '@/services/catalog.service'
import { useProjectStore } from '@/store/project.store'
import { useFlowNavigate } from '@/lib/flowNav'
import { hapticTick } from '@/lib/haptics'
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
  { value: 'rustic', label: 'روستایی', hint: 'خودمانی و چوبی', image: '/images/start/statement.webp' },
]

const LIGHT_LEVELS: { value: RoomProfile['naturalLight']; label: string }[] = [
  { value: 'low', label: 'کم' },
  { value: 'medium', label: 'متوسط' },
  { value: 'high', label: 'زیاد' },
]

/**
 * Step two, over the customer's own room. The size of the room is the one thing we must know; the look, the kind of sofa,
 * the room and its light already have sensible answers and wait in a sheet for anyone who wants to change them.
 */
export function ProfilePage() {
  const go = useFlowNavigate()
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
  const summary = [style?.label, kind?.name ?? 'همهٔ مدل‌ها', ROOM_TYPES.find((r) => r.value === profile.type)?.label, `نور ${LIGHT_LEVELS.find((l) => l.value === profile.naturalLight)?.label}`].filter(Boolean).join(' · ')
  const hint = photoCheck?.hints[0]

  const next = () => {
    if (!sized) return setTried(true)
    go('/studio')
  }

  return (
    <CustomerShell step={2} variant="flow">
      <div className="side:grid side:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] side:items-start side:gap-4 lg:gap-10">
        <div className="room-stage relative h-[38dvh] min-h-56 overflow-hidden rounded-b-[1.75rem] bg-ink shadow-media side:sticky side:top-0 side:h-dvh side:rounded-none md:top-[4.25rem] md:h-[calc(100dvh-4.25rem)] lg:top-24 lg:h-[calc(100dvh-8.5rem)] lg:rounded-[1.75rem]">
          <img src={photo?.url ?? '/images/room-studio.jpg'} alt="عکس اتاق شما" className="size-full object-cover" />
          <span aria-hidden className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/30 to-transparent lg:hidden" />
          <RoomPhotoButton className="absolute end-3 top-[calc(4rem+env(safe-area-inset-top))] md:top-3" />
          {hint && (
            <p className="glass-dark absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-2xl px-3 py-2 text-caption text-white">
              <TriangleAlert className="size-4 shrink-0 text-brass-300" aria-hidden />
              <span className="min-w-0 flex-1">{hint}</span>
              <Link to="/start" className="shrink-0 font-bold underline-offset-2 hover:underline">تغییر عکس</Link>
            </p>
          )}
        </div>

        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pb-6 pt-5 lg:px-0 lg:pt-4">
          <header data-anim="head" className="flex flex-col gap-1">
            <h1 className="text-h1">اتاقتان چقدر جا دارد؟</h1>
            <p className="text-body text-text-secondary">تا مبل‌هایی نشان بدهیم که درست جا می‌شوند.</p>
          </header>

          <section data-anim="block" aria-label="ابعاد اتاق" className="flex flex-col gap-3">
            <RoomSizer value={profile.dimensions} onChange={(dimensions) => { setTried(false); patch({ dimensions }) }} />
          </section>

          <button
            type="button"
            data-anim="block"
            onClick={() => setMore(true)}
            className="press flex w-full cursor-pointer items-center gap-3 rounded-2xl p-2 text-start hover:bg-surface"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-leaf-soft text-brand-green"><SlidersHorizontal className="size-[18px]" strokeWidth={1.6} aria-hidden /></span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-label font-bold">سلیقه و جزئیات</span>
              <span className="truncate text-caption text-text-muted">{summary}</span>
            </span>
            <ChevronLeft className="size-5 shrink-0 text-text-muted" aria-hidden />
          </button>

          <ActionBar>
            {/* the message sits right above the button, never hidden under it */}
            {tried && !sized && <p role="alert" className="rise-in mb-2 flex items-center justify-center gap-2 rounded-full bg-surface px-3 py-2 text-label font-semibold text-warning-strong shadow-raised"><TriangleAlert className="size-4" aria-hidden /> یکی از اندازه‌ها را بزنید یا طول و عرض را بنویسید.</p>}
            <Button data-coach="taste-next" size="lg" className="w-full" onClick={next}>
              دیدن مبل‌های مناسب اتاقم <ArrowLeft aria-hidden />
            </Button>
          </ActionBar>
        </div>
      </div>

      <Coach
        id="taste"
        steps={[
          { target: 'room-presets', title: 'اندازهٔ اتاقتان را بزنید', text: 'اندازهٔ دقیق را نمی‌دانید؟ یکی از این سه گزینه کافی است.', gesture: 'tap', interactive: true, done: sized },
          { target: 'room-plan', title: 'می‌توانید گوشه را بکشید', text: 'با کشیدن نقطهٔ طلایی، اتاق همان لحظه بزرگ و کوچک می‌شود. مستطیل سبز مبلی است که راحت جا می‌شود.', gesture: 'drag', gestureAt: { x: 0.3, y: 0.3 }, interactive: true },
          { target: 'taste-next', title: 'برویم سراغ مبل‌ها', text: 'این دکمه مبل‌هایی را نشان می‌دهد که در اتاق شما جا می‌شوند.', gesture: 'tap', interactive: true, advanceOnClick: true },
        ]}
      />

      <Dialog open={more} onOpenChange={setMore}>
        <DialogContent dir="rtl" lang="fa" className="gap-6 sm:max-h-[85dvh] sm:max-w-2xl sm:overflow-y-auto sm:rounded-3xl sm:p-6">
          <div className="flex flex-col gap-1">
            <DialogTitle className="text-h3 font-bold">سلیقه و جزئیات</DialogTitle>
            <DialogDescription className="text-label text-text-muted">اختیاری است؛ پیشنهادها را دقیق‌تر می‌کند.</DialogDescription>
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="text-label font-bold">کدام حال‌وهوا را بیشتر دوست دارید؟</h2>
            <div role="radiogroup" aria-label="حال‌وهوا" className="grid grid-cols-3 gap-2">
              {STYLES.map((s) => {
                const on = profile.stylePreference === s.value
                return (
                  <button
                    key={s.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={(e) => { hapticTick(); patch({ stylePreference: s.value }); popOnce(e.currentTarget) }}
                    className={cn('group relative aspect-square cursor-pointer overflow-hidden rounded-2xl text-start outline-offset-4 transition-shadow sm:aspect-[4/3]', on ? 'shadow-[0_0_0_3px_var(--color-brand-green)]' : 'shadow-[0_0_0_1px_var(--color-border-soft)]')}
                  >
                    <img src={s.image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                    <span aria-hidden className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/70 to-transparent" />
                    <span className="absolute inset-x-0 bottom-0 p-2.5 text-label font-bold text-white">{s.label}</span>
                    {on && <span className="absolute end-2 top-2 flex size-6 items-center justify-center rounded-full bg-brand-green text-white shadow-md"><Check className="size-3.5" aria-hidden /></span>}
                  </button>
                )
              })}
            </div>
          </div>

          {pickable.length > 0 && (
            <div className="flex flex-col gap-3">
              <h2 className="text-label font-bold">چه مبلی می‌خواهید؟</h2>
              <div role="radiogroup" aria-label="نوع مبل" className="flex flex-wrap gap-2">
                {pickable.map((c) => {
                  const on = profile.categoryId === c.id
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={(e) => { hapticTick(); patch({ categoryId: on ? undefined : c.id }); popOnce(e.currentTarget) }}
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
            </div>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <h2 className="text-label font-bold">مبل برای کدام فضاست؟</h2>
              <Segmented label="نوع فضا" value={profile.type} options={ROOM_TYPES} onChange={(type) => patch({ type })} />
            </div>
            <div className="flex flex-col gap-2">
              <h2 className="flex items-center gap-2 text-label font-bold"><Sun className="size-4 text-champagne" aria-hidden /> نور اتاق</h2>
              <Segmented label="نور طبیعی اتاق" value={profile.naturalLight} options={LIGHT_LEVELS} onChange={(naturalLight) => patch({ naturalLight })} />
              <p className="text-caption text-text-muted">{photoCheck ? 'از روی عکس شما حدس زده‌ایم.' : 'اگر نمی‌دانید، «متوسط» بماند.'}</p>
            </div>
          </div>

          <Button size="lg" onClick={() => setMore(false)}>ذخیره</Button>
        </DialogContent>
      </Dialog>
    </CustomerShell>
  )
}
