import { useEffect, useRef, useState } from 'react'
import { Camera, Sofa, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'

const STEPS = [
  { icon: Camera, title: 'عکس بگذارید', text: 'با گوشی، از همان‌جا که ایستاده‌اید. نور روز، بدون فلاش.', image: '/images/start/scene-2.webp' },
  { icon: Sparkles, title: 'سلیقه‌تان را بگویید', text: 'دو انتخاب ساده: حال‌وهوای خانه و رنگی که دوست دارید.', image: '/images/start/scene-3.webp' },
  { icon: Sofa, title: 'اتاقتان را ببینید', text: 'مبل و پارچه، سر جای خودشان؛ با نور و ابعاد اتاق شما.', image: '/images/start/scene-4.webp' },
]

/**
 * How it works, told while scrolling: on a wide screen the photograph stays put and changes with the step being read;
 * on a phone every step carries its own photograph.
 */
export function StoryScroll() {
  const [active, setActive] = useState(0)
  const steps = useRef<(HTMLLIElement | null)[]>([])

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i)) }),
      { rootMargin: '-45% 0px -45% 0px' }
    )
    steps.current.forEach((el) => el && io.observe(el))
    return () => io.disconnect()
  }, [])

  return (
    <section className="mx-auto max-w-7xl px-5 sm:px-10 lg:px-16" aria-labelledby="story-h">
      <div className="mb-10 flex flex-col gap-3 lg:mb-0">
        <p className="flex items-center gap-3 text-label font-semibold text-[#8a6d3f]"><span aria-hidden className="h-px w-10 bg-[#C9A974]" /> چطور کار می‌کند</p>
        <h2 id="story-h" className="text-[30px] font-extrabold leading-tight tracking-tight sm:text-[40px]">سه قدم تا اتاق رؤیایی</h2>
      </div>
      <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
        <ol className="flex flex-col gap-14 lg:gap-0">
          {STEPS.map((s, i) => (
            <li key={s.title} ref={(el) => { steps.current[i] = el }} data-i={i} className="flex flex-col justify-center gap-5 lg:min-h-[78vh]">
              <img src={s.image} alt="" loading="lazy" className="aspect-[16/10] w-full rounded-[28px] object-cover lg:hidden" />
              <div className={cn('flex flex-col gap-4 transition-opacity duration-500 lg:opacity-30', active === i && 'lg:opacity-100')}>
                <span className="flex items-center gap-4">
                  <span className="text-[56px] font-extrabold leading-none text-[#C9A974]/70">{toFa(i + 1)}</span>
                  <span className="flex size-12 items-center justify-center rounded-full border border-border-soft bg-surface text-brand-green"><s.icon className="size-5" strokeWidth={1.5} aria-hidden /></span>
                </span>
                <h3 className="text-[26px] font-extrabold tracking-tight sm:text-[32px]">{s.title}</h3>
                <p className="max-w-md text-body-lg leading-relaxed text-text-secondary">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="hidden lg:block">
          <div className="sticky top-[calc(50vh-34vh+2.5rem)] h-[68vh] overflow-hidden rounded-[32px] bg-surface-soft shadow-[0_40px_80px_-40px_rgba(25,28,24,0.45)]">
            {STEPS.map((s, i) => (
              <img key={s.image} src={s.image} alt="" loading="lazy" className={cn('absolute inset-0 size-full object-cover transition-[opacity,transform] duration-[1100ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none', active === i ? 'scale-100 opacity-100' : 'scale-110 opacity-0')} />
            ))}
            <span className="glass absolute bottom-5 start-5 rounded-full px-4 py-2 text-caption font-bold text-text-primary">{toFa(active + 1)} از {toFa(STEPS.length)} · {STEPS[active].title}</span>
          </div>
        </div>
      </div>
    </section>
  )
}
