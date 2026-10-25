import { LampFloor } from 'lucide-react'
import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/motion'
import { Eyebrow } from '@/components/Start/Eyebrow'

const ITEMS = [
  { src: '/images/start/mood-lounge.webp', title: 'گرم و پذیرا', meta: 'راحتی کرم · میز گرد گردو', wide: true },
  { src: '/images/start/mood-daybed.webp', title: 'مینیمال', meta: 'دی‌بد · کتان سفید', wide: false },
  { src: '/images/start/mood-lobby.webp', title: 'کلاسیک امروزی', meta: 'چوب گردو · طوسی ملایم', wide: true },
  { src: '/images/start/mood-sideboard.webp', title: 'رنگ جسور', meta: 'کنسول سبز · نور استودیو', wide: false },
  { src: '/images/start/mood-dining.webp', title: 'دور یک میز', meta: 'صندلی طوسی · نور شب', wide: true },
  { src: '/images/start/mood-lounger.webp', title: 'خلوت شخصی', meta: 'صندلی راحتی · چوب تیره', wide: false },
]

/**
 * Moods to borrow from. On a large screen the section holds still and the scroll wheel walks the row sideways;
 * on a phone, and with reduced motion, it is a row to swipe.
 */
export function HorizontalGallery() {
  const section = useRef<HTMLElement>(null)
  const track = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        const el = track.current
        const box = section.current
        if (!el || !box) return
        const distance = () => Math.max(0, el.scrollWidth - box.clientWidth)
        // right-to-left page: the row overflows to the left, so it travels to the right
        gsap.to(el, { x: () => distance(), ease: 'none', scrollTrigger: { trigger: box, start: 'top 80px', end: () => `+=${distance()}`, pin: true, scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1 } })
        gsap.utils.toArray<HTMLElement>('[data-hg-img]').forEach((img) => {
          gsap.fromTo(img, { xPercent: -8 }, { xPercent: 8, ease: 'none', scrollTrigger: { trigger: box, start: 'top 80px', end: () => `+=${distance()}`, scrub: true, invalidateOnRefresh: true } })
        })
      })
      return () => mm.revert()
    },
    { scope: section }
  )

  // a plain wrapper: ScrollTrigger leaves out the pin spacing when the pinned element sits directly in a flex column
  return (
    <div>
    <section ref={section} aria-labelledby="hg-h" className="flex flex-col justify-center gap-8 overflow-hidden py-4 lg:h-[calc(100vh-80px)]">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-5 sm:px-10 lg:px-16">
        <Eyebrow icon={LampFloor}>الهام بگیرید</Eyebrow>
        <h2 id="hg-h" className="text-[26px] font-bold leading-[1.5] sm:text-[32px]">حال‌وهوای خانهٔ شما کدام است؟</h2>
      </div>
      <div tabIndex={0} role="region" aria-labelledby="hg-h" className="overflow-x-auto scrollbar-none outline-none focus-visible:ring-2 focus-visible:ring-brand-green lg:overflow-visible">
        <div ref={track} className="flex w-max snap-x snap-mandatory gap-4 px-5 sm:gap-6 sm:px-10 lg:snap-none lg:px-16">
          {ITEMS.map((it) => (
            <figure key={it.src} className={`group relative h-[52vh] max-h-[560px] min-h-[340px] shrink-0 snap-start overflow-hidden rounded-[28px] bg-surface-soft ${it.wide ? 'w-[82vw] sm:w-[620px] lg:w-[min(56vw,820px)]' : 'w-[62vw] sm:w-[380px] lg:w-[min(30vw,420px)]'}`}>
              <img data-hg-img src={it.src} alt="" loading="lazy" className="absolute inset-0 h-full w-[116%] max-w-none object-cover -start-[8%] transition-[filter] duration-700 group-hover:brightness-105" />
              <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/65 to-transparent" />
              <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-6 text-white">
                <span className="text-[22px] font-bold">{it.title}</span>
                <span className="text-caption text-white/75">{it.meta}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
    </div>
  )
}
