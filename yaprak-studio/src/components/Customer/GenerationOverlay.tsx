import { useEffect, useRef, useState } from 'react'
import { Check, Leaf, Sparkles } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { Spinner } from '@/components/ui/spinner'
import { fabricSwatchStyle, productCover } from '@/lib/catalog'
import { gsap, prefersReducedMotion, useGSAP } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'
import { Logo } from '@/components/Common/Logo'
import { ProductImage } from '@/components/Common/ProductImage'
import { BotLinkCard } from '@/components/Customer/BotLinkCard'
import { RoomAmbient } from '@/components/Flow/RoomAmbient'
import type { Fabric, Product } from '@/types/models'

const STEPS = [
  { label: 'بررسی عکس اتاق', hint: 'نور، دیوارها و پرسپکتیو' },
  { label: 'جای‌گذاری مبل', hint: 'اندازه و موقعیت مناسب' },
  { label: 'پارچه و رنگ', hint: 'بافت پارچهٔ انتخابی شما' },
  { label: 'سایه و نورپردازی', hint: 'پرداخت نهایی، تا طبیعی دیده شود' },
]

const TIPS = [
  'عکس‌های روشن‌تر نتیجهٔ طبیعی‌تری می‌دهند.',
  'بعداً می‌توانید پارچه یا مدل را عوض کنید و نسخهٔ دیگری بسازید.',
  'هر نسخه نگه داشته می‌شود تا بتوانید مقایسه کنید.',
  'بعد از ساخت، می‌توانید مبل تک، پاف یا جلومبلی را هم اضافه کنید.',
]

interface GenerationOverlayProps {
  open: boolean
  progress: number
  roomUrl: string
  product?: Product
  fabric?: Fabric
  /** "نسخهٔ ۲" when editing, empty for the first build. */
  label?: string
}

/**
 * The wait, as something to watch. The customer's room starts pale, and a line of light crosses it with the real progress,
 * leaving the room in full colour behind it. Under it, on calm linen, the percentage and the steps being ticked off.
 * The whole screen on a phone, a card over the dimmed page on a large one.
 */
export function GenerationOverlay({ open, progress, roomUrl, product, fabric, label }: GenerationOverlayProps) {
  const [tip, setTip] = useState(0)
  const checks = useRef<HTMLOListElement>(null)
  const current = Math.min(STEPS.length - 1, Math.floor(progress / 25))
  const percent = Math.round(Math.min(progress, 99))
  // the room colours from the right, the way the page reads; a little of it is always lit, so it is moving from the first moment
  const lit = Math.max(percent, 6)

  useEffect(() => {
    if (!open) return
    const id = setInterval(() => setTip((t) => (t + 1) % TIPS.length), 4200)
    return () => clearInterval(id)
  }, [open])

  useGSAP(
    () => {
      if (!open || prefersReducedMotion() || !checks.current) return
      const done = checks.current.querySelectorAll('[data-done="true"] [data-check]')
      gsap.fromTo(done, { scale: 0.4 }, { scale: 1, duration: 0.45, ease: 'back.out(2.4)', overwrite: true })
    },
    { scope: checks, dependencies: [current, open] }
  )

  return (
    <DialogPrimitive.Root open={open}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] hidden bg-ink/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 md:block" />
        <DialogPrimitive.Content
          dir="rtl"
          lang="fa"
          onEscapeKeyDown={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-surface outline-none duration-300 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 motion-reduce:animate-none md:inset-auto md:left-1/2 md:top-1/2 md:max-h-[92dvh] md:w-[30rem] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[1.75rem] md:shadow-overlay"
        >
          <RoomAmbient src={roomUrl} className="absolute z-0" />
          <div className="relative h-[48dvh] min-h-52 shrink-0 overflow-hidden bg-ink md:h-64" dir="ltr">
            {/* the same photograph twice: pale underneath, in colour above, with the edge between them moving */}
            <img src={roomUrl} alt="" className="absolute inset-0 size-full object-cover brightness-105 grayscale-[0.85]" />
            <img
              src={roomUrl}
              alt=""
              className="absolute inset-0 size-full object-cover transition-[clip-path] duration-700 ease-out motion-reduce:transition-none"
              style={{ clipPath: `inset(0 0 0 ${100 - lit}%)` }}
            />
            <span aria-hidden className="absolute inset-y-0 w-px -translate-x-1/2 bg-white shadow-[0_0_18px_6px_rgba(214,185,138,0.85)] transition-[left] duration-700 ease-out motion-reduce:transition-none" style={{ left: `${100 - lit}%` }}>
              <Sparkles className="absolute top-[38%] left-1/2 size-6 -translate-x-1/2 text-white drop-shadow-[0_0_8px_rgba(214,185,138,1)] motion-safe:animate-breathe" strokeWidth={1.6} />
            </span>
            <span aria-hidden className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/35 to-transparent" />
            <Logo tone="light" alt="" className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] h-6 drop-shadow-[0_1px_4px_rgba(0,0,0,0.4)]" />

            {/* what is being made, sitting on the picture it is being made for */}
            <div dir="rtl" className="glass absolute inset-x-4 bottom-9 flex items-center gap-3 rounded-2xl p-2 pe-3">
              <span className="bg-stage flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl">
                {product && <ProductImage src={productCover(product)} className="size-full object-contain p-0.5 mix-blend-multiply" />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate text-body font-bold text-text-primary">{product?.name ?? 'مبل شما'}</span>
                <span className="truncate text-caption text-text-secondary">{fabric ? `پارچهٔ ${fabric.name}` : 'پارچهٔ انتخابی'}</span>
              </span>
              {fabric && <span className="size-9 shrink-0 rounded-full border-2 border-white shadow-sm" style={fabricSwatchStyle(fabric)} aria-hidden />}
            </div>
          </div>

          <div className="relative z-10 -mt-6 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto rounded-t-[1.75rem] bg-canvas px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-6">
            <div className="flex items-end justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <DialogPrimitive.Title className="flex items-center gap-2 text-h3 font-bold">
                  <Leaf className="size-5 shrink-0 text-brand-green motion-safe:animate-breathe" strokeWidth={1.6} aria-hidden />
                  {label ? `در حال ساخت ${label}` : 'در حال ساخت تصویر شما'}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="text-caption text-text-muted">معمولاً کمتر از یک دقیقه؛ لطفاً صفحه را نبندید.</DialogPrimitive.Description>
              </div>
              <span className="text-brand-gradient shrink-0 text-display leading-none tabular-nums" aria-live="off">
                {toFa(percent)}<span className="text-body font-bold">٪</span>
              </span>
            </div>

            <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="پیشرفت ساخت" className="h-2 shrink-0 overflow-hidden rounded-full bg-border-soft">
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-olive-700),var(--color-brass-300),var(--color-olive-500))] bg-[length:200%_100%] transition-[width] duration-700 ease-out motion-safe:animate-shimmer"
                style={{ width: `${Math.max(percent, 4)}%` }}
              />
            </div>

            <ol ref={checks} className="flex flex-col gap-3">
              {STEPS.map((s, i) => {
                const done = i < current || progress >= 100
                const active = i === current && !done
                return (
                  <li key={s.label} data-done={done} className="flex items-center gap-3">
                    <span
                      data-check
                      className={cn(
                        'flex size-7 shrink-0 items-center justify-center rounded-full border transition-colors',
                        done ? 'bg-brand-gradient border-transparent text-white' : active ? 'border-brand-green bg-leaf-soft text-brand-green' : 'border-champagne/50 text-transparent'
                      )}
                    >
                      {done ? <Check className="size-4" aria-hidden /> : active ? <Spinner className="size-4" /> : null}
                    </span>
                    <span className="flex min-w-0 flex-col leading-tight">
                      <span className={cn('text-body transition-colors', done || active ? 'font-semibold text-text-primary' : 'text-text-muted')}>{s.label}</span>
                      {active && <span className="rise-in text-caption text-text-muted">{s.hint}</span>}
                    </span>
                  </li>
                )
              })}
            </ol>

            <p key={tip} className="rise-in mt-auto rounded-2xl bg-brass-50 px-4 py-3 text-caption leading-relaxed text-text-secondary">{TIPS[tip]}</p>

            {open && <BotLinkCard variant="overlay" />}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
