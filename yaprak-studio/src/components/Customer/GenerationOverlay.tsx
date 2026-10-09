import { useEffect, useRef, useState } from 'react'
import { Check, Leaf } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { fabricSwatchStyle, productCover } from '@/lib/catalog'
import { gsap, prefersReducedMotion, useGSAP } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'
import { ProductImage } from '@/components/Common/ProductImage'
import { BotLinkCard } from '@/components/Customer/BotLinkCard'
import type { Fabric, Product } from '@/types/models'

const STEPS = [
  { label: 'بررسی عکس اتاق', hint: 'نور، دیوارها و پرسپکتیو' },
  { label: 'جای‌گذاری مبل', hint: 'اندازه و موقعیت مناسب' },
  { label: 'پارچه و رنگ', hint: 'بافت پارچه‌ی انتخابی شما' },
  { label: 'سایه و نورپردازی', hint: 'لمس نهایی برای طبیعی‌شدن' },
]

const TIPS = [
  'عکس‌های روشن‌تر نتیجه‌ی طبیعی‌تری می‌دهند.',
  'می‌توانید بعداً پارچه یا مدل را عوض کنید و نسخه‌ی دیگری بسازید.',
  'هر نسخه در همین صفحه نگه داشته می‌شود تا مقایسه کنید.',
  'ملاحظات چیدمان را هم می‌توانید در نسخه‌ی بعد اضافه کنید.',
]

interface GenerationOverlayProps {
  open: boolean
  progress: number
  roomUrl: string
  product?: Product
  fabric?: Fabric
  /** "نسخه‌ی ۲" when editing, empty for the first build. */
  label?: string
}

/** Full-attention waiting screen: the customer's own room, softly scanned, with what is being built. */
export function GenerationOverlay({ open, progress, roomUrl, product, fabric, label }: GenerationOverlayProps) {
  const [tip, setTip] = useState(0)
  const checks = useRef<HTMLOListElement>(null)
  const current = Math.min(STEPS.length - 1, Math.floor(progress / 25))
  const percent = Math.round(Math.min(progress, 99))

  useEffect(() => {
    if (!open) return
    const id = setInterval(() => setTip((t) => (t + 1) % TIPS.length), 4200)
    return () => clearInterval(id)
  }, [open])

  useGSAP(
    () => {
      if (!open || prefersReducedMotion() || !checks.current) return
      const done = checks.current.querySelectorAll('[data-done="true"] [data-check]')
      gsap.fromTo(done, { scale: 0.4 }, { scale: 1, duration: 0.4, ease: 'back.out(2.4)', overwrite: true })
    },
    { scope: checks, dependencies: [current, open] }
  )

  return (
    <Dialog open={open}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        dir="rtl"
        lang="fa"
        className="max-w-[min(94vw,26rem)] gap-0 overflow-hidden rounded-2xl border-0 p-0 sm:max-w-md"
      >
        <div className="relative aspect-[16/10] overflow-hidden bg-brand-green">
          <img src={roomUrl} alt="" className="size-full scale-105 object-cover blur-[3px] brightness-90" />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-brand-green/80 via-brand-green/10 to-transparent" />
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-transparent via-white/35 to-transparent motion-safe:animate-scan" />

          <div className="absolute inset-x-4 bottom-4 flex items-center gap-3 rounded-xl bg-white/85 p-2 pe-4 shadow-md backdrop-blur-md">
            {product && <ProductImage src={productCover(product)} className="size-12 shrink-0 rounded-lg" />}
            <div className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="truncate text-body font-bold">{product?.name ?? 'مبل شما'}</span>
              <span className="truncate text-caption text-text-secondary">{fabric ? `پارچه‌ی ${fabric.name}` : 'پارچه‌ی انتخابی'}</span>
            </div>
            {fabric && <span className="size-9 shrink-0 rounded-full border-2 border-white shadow-sm" style={fabricSwatchStyle(fabric)} aria-hidden />}
          </div>
        </div>

        <div className="flex max-h-[min(60dvh,34rem)] flex-col gap-5 overflow-y-auto p-6">
          <div className="flex items-end justify-between gap-3">
            <div className="flex flex-col gap-1">
              <DialogTitle className="flex items-center gap-2 text-h3 font-bold">
                <Leaf className="size-5 text-brand-green motion-safe:animate-breathe" strokeWidth={1.6} aria-hidden />
                {label ? `در حال ساخت ${label}` : 'در حال ساخت پیش‌نمایش'}
              </DialogTitle>
              <DialogDescription className="text-caption text-text-muted">معمولاً ۲۰ تا ۴۰ ثانیه؛ لطفاً صفحه را نبندید.</DialogDescription>
            </div>
            <span className="text-[32px] font-extrabold leading-none text-brand-green" aria-live="off">
              {toFa(percent)}<span className="text-body font-bold">٪</span>
            </span>
          </div>

          <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="پیشرفت ساخت" className="h-2 overflow-hidden rounded-full bg-border-soft">
            <div
              className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-brand-green),var(--color-brand-sage),var(--color-brand-green))] bg-[length:200%_100%] transition-[width] duration-700 ease-out motion-safe:animate-shimmer"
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
                      done ? 'border-brand-green bg-brand-green text-white' : active ? 'border-brand-green text-brand-green' : 'border-border-default text-transparent'
                    )}
                  >
                    {done ? <Check className="size-4" aria-hidden /> : active ? <Spinner className="size-4" /> : null}
                  </span>
                  <span className="flex min-w-0 flex-col leading-tight">
                    <span className={cn('text-body transition-colors', done || active ? 'font-semibold text-text-primary' : 'text-text-muted')}>{s.label}</span>
                    {active && <span className="text-caption text-text-muted">{s.hint}</span>}
                  </span>
                </li>
              )
            })}
          </ol>

          {open && <BotLinkCard variant="overlay" />}

          <p key={tip} className="min-h-10 rounded-lg bg-surface-soft px-4 py-3 text-caption leading-relaxed text-text-secondary motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-500">
            {TIPS[tip]}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
