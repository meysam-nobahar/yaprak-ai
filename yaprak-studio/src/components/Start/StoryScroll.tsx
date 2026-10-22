import { useEffect, useRef, useState } from 'react'
import { Camera, Palette, Ruler, Sofa, Sparkles, Sun } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Eyebrow } from '@/components/Start/Eyebrow'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'

interface Step {
  icon: LucideIcon
  kicker: string
  /** The title, with the word that carries it set apart. */
  title: [string, string]
  text: string
  details: { icon: LucideIcon; label: string }[]
  image: string
}

const STEPS: Step[] = [
  {
    icon: Camera,
    kicker: 'قدم اول',
    title: ['یک', 'عکس'],
    text: 'با گوشی، از همان‌جا که ایستاده‌اید. همین برای شروع کافی است.',
    details: [{ icon: Sun, label: 'نور روز' }, { icon: Camera, label: 'از روبه‌رو' }, { icon: Sparkles, label: 'بدون فلاش' }],
    image: '/images/start/scene-2.webp',
  },
  {
    icon: Palette,
    kicker: 'قدم دوم',
    title: ['سلیقهٔ', 'شما'],
    text: 'حال‌وهوای خانه و رنگی که دوستش دارید؛ باقی‌اش با ما.',
    details: [{ icon: Palette, label: 'رنگ و پارچه' }, { icon: Sofa, label: 'مدل مبل' }],
    image: '/images/start/scene-3.webp',
  },
  {
    icon: Sofa,
    kicker: 'قدم سوم',
    title: ['اتاق', 'رؤیایی'],
    text: 'مبل و پارچه، سر جای خودشان؛ در نور و اندازهٔ واقعی اتاق شما.',
    details: [{ icon: Ruler, label: 'ابعاد واقعی' }, { icon: Sun, label: 'نور اتاق شما' }, { icon: Sparkles, label: 'چند نسخه' }],
    image: '/images/start/scene-4.webp',
  },
]

/**
 * How it works, told while scrolling. A stitched seam runs down beside the steps and fills as they are read; on a wide
 * screen the photograph waits in an arched frame (the alcoves of the rooms) and changes with the step. On a phone every
 * step carries its own arched photograph.
 */
export function StoryScroll() {
  const [active, setActive] = useState(0)
  const steps = useRef<(HTMLLIElement | null)[]>([])
  const ActiveIcon = STEPS[active].icon

  // the step being read is the one under the middle of the screen (checked once per frame while scrolling, so a fast
  // scroll cannot skip one)
  useEffect(() => {
    let raf = 0
    const pick = () => {
      raf = 0
      const mid = window.innerHeight / 2
      let best = 0
      let bestDist = Infinity
      steps.current.forEach((el, i) => {
        if (!el) return
        const r = el.getBoundingClientRect()
        const d = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid))
        if (d < bestDist) { bestDist = d; best = i }
      })
      setActive(best)
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(pick) }
    pick()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(raf) }
  }, [])

  return (
    <section className="relative isolate overflow-clip py-20 sm:py-28" aria-labelledby="story-h">
      <span aria-hidden className="bg-tufting absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]" />
      <div className="mx-auto max-w-7xl px-5 sm:px-10 lg:px-16">
        <div className="mb-14 flex flex-col items-center gap-4 text-center lg:mb-6">
          <Eyebrow icon={Sofa} center>چطور کار می‌کند</Eyebrow>
          <h2 id="story-h" className="text-[28px] font-bold leading-[1.5] sm:text-[38px]">
            سه قدم تا <span className="text-brand-gradient">اتاق رؤیایی</span>
          </h2>
          <p className="max-w-md text-body-lg text-text-secondary">از یک عکس ساده تا دیدن مبل، با پارچهٔ دلخواه، در خانهٔ خودتان.</p>
        </div>

        <div className="grid gap-16 lg:grid-cols-2 lg:gap-24">
          <div className="relative">
            {/* the seam: champagne stitches, filled with green down to the step being read */}
            <span aria-hidden className="absolute inset-y-[38vh] start-[27px] hidden w-px lg:block" style={{ backgroundImage: 'repeating-linear-gradient(to bottom, var(--color-champagne) 0 6px, transparent 6px 12px)' }} />
            <span aria-hidden className="absolute start-[27px] top-[38vh] hidden w-px bg-gradient-to-b from-brand-green to-leaf transition-[height] duration-700 ease-out lg:block" style={{ height: `calc((100% - 76vh) * ${active / (STEPS.length - 1)})` }} />
            <ol className="flex flex-col gap-20 lg:gap-0">
              {STEPS.map((s, i) => {
                const on = active === i
                return (
                  <li key={s.kicker} ref={(el) => { steps.current[i] = el }} data-i={i} className="relative flex flex-col justify-center gap-6 lg:min-h-[76vh] lg:ps-20">
                    <div className="relative mx-auto aspect-[4/5] w-full max-w-sm rounded-t-full border border-champagne/40 p-2 lg:hidden">
                      <img src={s.image} alt="" loading="lazy" className="size-full rounded-t-full object-cover" />
                    </div>

                    {/* the knot on the seam */}
                    <span aria-hidden className={cn('absolute start-0 top-1/2 hidden size-14 -translate-y-1/2 items-center justify-center rounded-full border transition-all duration-500 lg:flex', on ? 'bg-brand-gradient border-transparent text-white shadow-[0_12px_30px_-10px_rgba(107,118,80,0.8)]' : 'border-champagne/50 bg-surface text-champagne')}>
                      <s.icon className="size-5" strokeWidth={1.5} />
                    </span>

                    <div className={cn('relative flex flex-col gap-5 transition-opacity duration-700 lg:opacity-35', on && 'lg:opacity-100')}>
                      {/* the step number, large and drawn only in outline, behind the words */}
                      <span aria-hidden className="pointer-events-none absolute -top-20 end-0 select-none text-[140px] font-bold leading-none text-transparent opacity-50 [-webkit-text-stroke:1px_var(--color-champagne)] sm:text-[170px]">{toFa(i + 1)}</span>
                      <p className="relative flex items-center gap-3 text-label font-semibold text-[#8a6d3f]">
                        {s.kicker}
                        <span aria-hidden className="stitch h-px w-12" />
                        <span className="text-text-muted">{toFa(i + 1)} از {toFa(STEPS.length)}</span>
                      </p>
                      <h3 className="relative text-[32px] font-bold leading-[1.45] sm:text-[42px]">
                        {s.title[0]} <span className="text-brand-gradient">{s.title[1]}</span>
                      </h3>
                      <p className="relative max-w-md text-[17px] leading-[1.9] text-text-secondary">{s.text}</p>
                      <ul className="relative flex flex-wrap gap-2">
                        {s.details.map((d) => (
                          <li key={d.label} className="inline-flex items-center gap-2 rounded-full border border-border-soft bg-surface/80 px-4 py-2 text-label font-semibold text-text-secondary backdrop-blur-sm">
                            <d.icon className="size-4 text-brand-green" strokeWidth={1.5} aria-hidden />
                            {d.label}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>

          <div className="hidden lg:block">
            <div className="sticky top-[calc(50vh-36vh+2.5rem)]">
              {/* an arched alcove in a fine champagne frame, like the niches in the rooms */}
              <div className="relative mx-auto h-[72vh] max-w-[480px] rounded-t-full border border-champagne/50 p-3">
                <div className="relative size-full overflow-hidden rounded-t-full bg-surface-soft shadow-[0_50px_90px_-50px_rgba(25,28,24,0.55)]">
                  {STEPS.map((s, i) => (
                    <img key={s.image} src={s.image} alt="" loading="lazy" className={cn('absolute inset-0 size-full object-cover transition-[opacity,transform] duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none', active === i ? 'scale-100 opacity-100' : 'scale-110 opacity-0')} />
                  ))}
                  <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/45 to-transparent" />
                </div>
                <div className="glass shine absolute -start-6 bottom-12 flex items-center gap-3 rounded-2xl py-3 pe-5 ps-3">
                  <span className="bg-brand-gradient flex size-10 items-center justify-center rounded-xl text-white">
                    <ActiveIcon className="size-5" strokeWidth={1.5} aria-hidden />
                  </span>
                  <span className="flex flex-col leading-snug">
                    <span className="text-caption text-text-muted">{STEPS[active].kicker}</span>
                    <span key={active} className="caption-in text-label font-bold">{STEPS[active].title.join(' ')}</span>
                  </span>
                </div>
                <span aria-hidden className="absolute -end-4 top-1/3 h-24 w-px bg-gradient-to-b from-transparent via-champagne to-transparent" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
