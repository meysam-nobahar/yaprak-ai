import { useRef } from 'react'
import { gsap, useGSAP } from '@/lib/motion'
import { MOTION_OK, SCRUB_OK } from '@/lib/scroll'

/** The last word: a full-width room drifting slower than the page, with one invitation on it. */
export function FinalCta({ onUpload }: { onUpload: () => void }) {
  const root = useRef<HTMLElement>(null)
  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add(MOTION_OK, () => {
        gsap.from('[data-fc-copy] > *', { autoAlpha: 0, y: 30, stagger: 0.12, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: root.current, start: 'top 70%' } })
      })
      mm.add(SCRUB_OK, () => {
        gsap.fromTo('[data-fc-img]', { yPercent: -12 }, { yPercent: 12, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: true } })
      })
      return () => mm.revert()
    },
    { scope: root }
  )

  return (
    <section ref={root} className="relative isolate mx-3 overflow-hidden rounded-[32px] sm:mx-6 lg:mx-10">
      <img data-fc-img src="/images/start/cta.webp" alt="" loading="lazy" className="absolute inset-x-0 -top-[15%] -z-10 h-[130%] w-full object-cover" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-black/45" />
      <div data-fc-copy className="flex min-h-[460px] flex-col items-center justify-center gap-6 px-6 py-20 text-center text-white sm:min-h-[560px]">
        <h2 className="text-[28px] font-bold leading-[1.5] sm:text-[40px]">اتاقتان منتظر است.</h2>
        <p className="max-w-md text-body-lg text-white/80">یک عکس، دو انتخاب، و مبل در خانهٔ خودتان.</p>
        <button type="button" onClick={onUpload} className="btn-luxe inline-flex h-14 cursor-pointer items-center justify-center rounded-full px-9 text-body font-bold text-white transition-transform duration-300 hover:scale-[1.04] active:scale-[0.98]">عکس اتاق را بگذارید</button>
      </div>
    </section>
  )
}
