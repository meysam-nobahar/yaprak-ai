import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { PointerEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Logo } from '@/components/Common/Logo'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { rememberOnboarding } from '@/lib/onboarding'

const SLIDES = [
  { image: '/images/brand/onboarding-home.webp', eyebrow: 'گالری مبل یاپراک', title: 'پیش از خرید، در خانهٔ خودتان ببینید', text: 'مبل را با پارچهٔ دلخواهتان، در نور و اندازهٔ واقعی اتاق خودتان ببینید؛ بعد با خیال راحت تصمیم بگیرید.' },
] as const

/**
 * The first-run introduction: one full-screen slide (photo and a line of what the app does) and one button.
 */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0)
  const start = useRef<number | null>(null)
  const next = useRef<HTMLButtonElement>(null)
  const last = i === SLIDES.length - 1
  const s = SLIDES[i]

  useEffect(() => { next.current?.focus() }, [])

  const finish = () => {
    rememberOnboarding()
    onDone()
  }
  const go = (to: number) => setI(Math.max(0, Math.min(SLIDES.length - 1, to)))

  // a swipe towards the reading direction's end (to the left in Persian) moves on
  const down = (e: PointerEvent<HTMLDivElement>) => { start.current = e.clientX }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (start.current === null) return
    const dx = e.clientX - start.current
    start.current = null
    if (Math.abs(dx) < 48) return
    go(dx < 0 ? i + 1 : i - 1)
  }

  // drawn at the root of the page, above the chat and every other sheet, whatever opens behind it
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="آشنایی با یاپراک"
      dir="rtl"
      lang="fa"
      data-surface="customer"
      onPointerDown={down}
      onPointerUp={up}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(i + 1)
        if (e.key === 'ArrowRight') go(i - 1)
        if (e.key === 'Escape') finish()
      }}
      className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-canvas md:items-center md:justify-center md:bg-ink/55 md:p-6 md:backdrop-blur-sm"
    >
      <div className="bg-canvas relative flex h-full w-full flex-col overflow-hidden md:h-auto md:max-h-[860px] md:max-w-[420px] md:rounded-2xl md:shadow-overlay">
        {/* the photograph fades into the page, so the words sit on calm linen */}
        <div className="relative h-[58dvh] min-h-72 shrink-0 md:h-[460px]">
          {SLIDES.map((sl, k) => (
            <img key={sl.image} src={sl.image} alt="" aria-hidden={k !== i} className={cn('absolute inset-0 size-full object-cover [mask-image:linear-gradient(to_bottom,black_62%,transparent)] transition-opacity duration-700 motion-reduce:transition-none', k === i ? 'opacity-100' : 'opacity-0')} />
          ))}
          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))]">
            <span className="glass rounded-full px-3 py-1.5"><Logo className="h-7" alt="یاپراک گالری" /></span>
            {!last && <button type="button" onClick={finish} className="glass inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-label font-semibold text-text-primary">بعداً</button>}
          </div>
        </div>

        <div className="relative z-10 -mt-10 flex flex-1 flex-col gap-3 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]" aria-live="polite">
          <span key={`e${i}`} className="rise-in flex items-center gap-2 text-label font-semibold text-brass-ink">
            {s.eyebrow}
          </span>
          <h2 key={`t${i}`} className="rise-in text-h1 font-bold leading-snug">{s.title}</h2>
          <p key={`p${i}`} className="rise-in text-body leading-relaxed text-text-secondary">{s.text}</p>

          <div className="mt-auto flex items-center justify-end gap-4 pt-6">
            <Button ref={next} size="lg" className="min-w-40" onClick={() => (last ? finish() : go(i + 1))}>
              شروع کنید <ArrowLeft aria-hidden />
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
