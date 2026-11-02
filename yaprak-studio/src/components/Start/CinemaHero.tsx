import { Fragment, useEffect, useRef, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { gsap, prefersReducedMotion, useGSAP } from '@/lib/motion'
import { MOTION_OK, SCRUB_OK } from '@/lib/scroll'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'

const SCENES = [
  { src: '/images/start/hero-1.webp', caption: 'نشیمن روشن · مبل ال با کوسن‌های کتان' },
  { src: '/images/start/hero-2.webp', caption: 'عصر آرام · کاناپهٔ طوسی روشن، کوسن سبز' },
  { src: '/images/start/hero-3.webp', caption: 'چسترفیلد · کلاسیکی که کهنه نمی‌شود' },
  { src: '/images/start/hero-4.webp', caption: 'رو به باغ · خطوط ساده، پارچهٔ بافت‌دار' },
]

const SCENE_MS = 6500
const LINES = ['پیش از آنکه بخرید،', 'در خانهٔ خودتان ببینیدش.']

/**
 * The first screen, edge to edge: four rooms cross-fade with a slow camera push, the headline rises word by word,
 * and the whole hero sinks back as the page scrolls. With reduced motion it is one still photograph.
 */
export function CinemaHero({ onUpload, onSample }: { onUpload: () => void; onSample: () => void }) {
  const root = useRef<HTMLElement>(null)
  const [active, setActive] = useState(0)
  // photographs load as they are about to be needed: the one on screen and the next; never all four at once
  const [reach, setReach] = useState(1)
  const show = (i: number) => { setActive(i); setReach((r) => Math.max(r, Math.min(SCENES.length - 1, i + 1))) }
  const [still] = useState(prefersReducedMotion)
  const [paused, setPaused] = useState(false)

  // no slideshow in a background tab: it would jump several scenes at once on return
  useEffect(() => {
    const onVis = () => setPaused(document.visibilityState !== 'visible')
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add(MOTION_OK, () => {
        const tl = gsap.timeline({ defaults: { ease: 'expo.out' } })
        tl.from('[data-word]', { yPercent: 115, rotate: 4, duration: 1.2, stagger: 0.07 }, 0.15)
          .from('[data-hero-fade]', { autoAlpha: 0, y: 24, duration: 1, stagger: 0.1 }, 0.7)
          .from('[data-hero-bar]', { scaleX: 0, transformOrigin: 'right', duration: 1.2 }, 0.9)
      })
      mm.add(SCRUB_OK, () => {
        // scrolling away: the copy lifts and fades, the photograph settles deeper
        gsap.to('[data-hero-copy]', { yPercent: -18, autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } })
        gsap.to('[data-hero-media]', { scale: 1.08, yPercent: 8, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } })
      })
      return () => mm.revert()
    },
    { scope: root }
  )

  const next = () => show((active + 1) % SCENES.length)

  return (
    <section ref={root} aria-label="یاپراک گالری" className="relative isolate flex min-h-[max(560px,calc(100svh-3.5rem-var(--bottom-nav-h)-var(--action-bar-h,0px)))] flex-col overflow-hidden bg-[#1b1a16] text-white sm:min-h-[max(560px,calc(100svh-5rem-var(--bottom-nav-h)-var(--action-bar-h,0px)))] md:min-h-[max(560px,calc(100svh-5rem-var(--action-bar-h,0px)))]">
      <div data-hero-media className="absolute inset-0 -z-10">
        {SCENES.map((s, i) => (i <= reach || i === active) && (
          // phones get their own, taller crop of the same photograph
          <picture key={s.src}>
            <source media="(max-width: 767px)" srcSet={s.src.replace('.webp', '-sm.webp')} />
            <img
              src={s.src}
              alt=""
              fetchPriority={i === 0 ? 'high' : 'low'}
              className={cn('absolute inset-0 size-full object-cover transition-opacity duration-[1600ms] ease-out', i === active ? 'opacity-100' : 'opacity-0', !still && i === active && 'kenburns')}
            />
          </picture>
        ))}
      </div>
      <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/25 to-black/20" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-l from-black/55 via-transparent to-transparent max-md:hidden" />

      <div data-hero-copy className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-end gap-6 px-5 pb-24 pt-14 sm:px-10 sm:pb-28 lg:gap-7 lg:px-16">
        <p data-hero-fade className="flex items-center gap-3 text-label font-semibold tracking-wide text-white/80">
          <span data-hero-bar aria-hidden className="stitch h-px w-10" /> یاپراک گالری · تهران
        </p>
        <h1 className="max-w-3xl text-[clamp(26px,7.4vw,32px)] font-bold leading-[1.5] sm:text-[clamp(38px,6.5vh,46px)] lg:text-[clamp(42px,min(4.2vw,7.5vh),60px)]">
          {LINES.map((line, li) => (
            <span key={line} className="block">
              {line.split(' ').map((w, wi) => (
                <Fragment key={`${li}-${wi}`}>
                  {wi > 0 && ' '}
                  {/* the mask only cuts below the word (where it rises from); dots and marks above and below the letters stay whole */}
                  <span className="-mb-[0.4em] inline-block pb-[0.4em] align-bottom [clip-path:inset(-1em_-0.3em_0_-0.3em)]">
                    <span data-word className="inline-block">{w}</span>
                  </span>
                </Fragment>
              ))}
            </span>
          ))}
        </h1>
        <p data-hero-fade className="max-w-md text-body-lg text-white/80 sm:text-[18px]">یک عکس از اتاقتان کافی است تا مبل را در نور و اندازهٔ واقعی آن ببینید.</p>
        <div data-hero-fade className="flex flex-col gap-3 sm:flex-row">
          <button type="button" onClick={onUpload} className="btn-luxe group inline-flex h-14 cursor-pointer items-center justify-center gap-3 rounded-full px-8 text-body font-bold text-white transition-transform duration-300 hover:scale-[1.03] active:scale-[0.98]">
            عکس اتاق را بگذارید
            <span aria-hidden className="inline-block transition-transform duration-300 group-hover:-translate-x-1">←</span>
          </button>
          <button type="button" onClick={onSample} className="inline-flex h-14 cursor-pointer items-center justify-center rounded-full border border-white/35 bg-white/10 px-8 text-body font-bold text-white backdrop-blur-md transition-colors duration-300 hover:bg-white/20">
            یک اتاق آماده را امتحان کنید
          </button>
        </div>
        <p data-hero-fade className="flex items-center gap-2 text-caption text-white/70"><ShieldCheck className="size-4" strokeWidth={1.5} aria-hidden /> عکس شما خصوصی می‌ماند.</p>
      </div>

      {/* scene index: a thin bar per room, the current one fills over its time on screen */}
      <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-7xl flex-col items-start gap-2 px-5 pb-8 sm:px-10 lg:px-16">
        <p className="hidden items-center gap-3 text-caption text-white/80 sm:flex" aria-live="polite">
          <span className="tabular-nums text-white/55">{toFa(active + 1)} / {toFa(SCENES.length)}</span>
          <span key={active} className="caption-in">{SCENES[active].caption}</span>
        </p>
        <div className="flex w-full gap-2 sm:max-w-sm" role="tablist" aria-label="عکس‌های نمونه">
          {SCENES.map((s, i) => (
            <button key={s.src} type="button" role="tab" aria-selected={i === active} aria-label={s.caption} onClick={() => show(i)} className="group flex h-11 flex-1 cursor-pointer items-center">
              <span className="relative h-[3px] w-full overflow-hidden rounded-full bg-white/25">
                {i === active && (
                  <span
                    key={`${active}-${paused}`}
                    className={cn('absolute inset-y-0 right-0 rounded-full bg-white', still ? 'w-full' : 'scene-progress')}
                    style={{ animationDuration: `${SCENE_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }}
                    onAnimationEnd={next}
                  />
                )}
                {i < active && <span className="absolute inset-0 bg-white/60" />}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
