import { Armchair } from 'lucide-react'
import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/motion'
import { MOTION_OK, SCRUB_OK } from '@/lib/scroll'
import { Eyebrow } from '@/components/Start/Eyebrow'

const TEXT = 'مبل فقط یک وسیله نیست؛ جایی است که عصرها رویش می‌نشینید و بچه‌ها کنارش بزرگ می‌شوند. چنین انتخابی را نباید به حدس سپرد.'

/** A sentence that lights up word by word as it is read, beside a photograph that opens from a narrow frame. */
export function Statement() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add(MOTION_OK, () => {
        gsap.fromTo('[data-sw]', { opacity: 0.28 }, { opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: '[data-sw-wrap]', start: 'top 80%', end: 'bottom 45%', scrub: true } })
      })
      mm.add(SCRUB_OK, () => {
        gsap.fromTo('[data-st-frame]', { clipPath: 'inset(16% 22% 16% 22% round 200px)' }, { clipPath: 'inset(0% 0% 0% 0% round 32px)', ease: 'none', scrollTrigger: { trigger: '[data-st-frame]', start: 'top 90%', end: 'center 55%', scrub: true } })
        gsap.fromTo('[data-st-img]', { scale: 1.3, yPercent: -6 }, { scale: 1, yPercent: 6, ease: 'none', scrollTrigger: { trigger: '[data-st-frame]', start: 'top bottom', end: 'bottom top', scrub: true } })
      })
      return () => mm.revert()
    },
    { scope: root }
  )

  return (
    <section ref={root} className="mx-auto grid max-w-7xl items-center gap-10 px-5 sm:px-10 lg:grid-cols-[1.15fr_1fr] lg:gap-20 lg:px-16">
      <div className="flex flex-col gap-6">
        <Eyebrow icon={Armchair}>فلسفهٔ ما</Eyebrow>
        <p data-sw-wrap className="text-[22px] font-bold leading-[1.8] text-text-primary sm:text-[28px] lg:text-[32px]">
          {TEXT.split(' ').map((w, i) => <span key={i} data-sw className="inline">{w} </span>)}
        </p>
      </div>
      <div data-st-frame className="relative aspect-[3/4] overflow-hidden rounded-[32px] bg-surface-soft">
        <img data-st-img src="/images/start/statement.webp" alt="مادر و دختر روی مبل راحتی چوبی در حیاط" loading="lazy" className="absolute inset-0 size-full object-cover" />
      </div>
    </section>
  )
}
