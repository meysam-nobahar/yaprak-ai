import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'

export const JOURNEY_STEPS = [
  { n: 1, label: 'عکس اتاق', path: '/start' },
  { n: 2, label: 'سلیقهٔ شما', path: '/taste' },
  { n: 3, label: 'انتخاب مبل', path: '/recommendations' },
  { n: 4, label: 'پیش‌نمایش', path: '/studio' },
] as const

/**
 * The four steps as an upholstery seam: a knot per step, champagne stitches ahead, a green thread behind.
 * Every label stays visible; finished steps are links back.
 */
export function JourneyStepper({ step }: { step: number }) {
  return (
    <nav dir="rtl" aria-label="مراحل پروژه" className="flex items-center">
      {JOURNEY_STEPS.map((s, i) => {
        const active = s.n === step
        const done = s.n < step
        const knot = (
          <span className="flex items-center gap-2.5">
            <span
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-full text-label font-bold transition-all duration-500',
                active && 'bg-brand-gradient text-white shadow-[0_8px_20px_-8px_rgba(87,97,64,0.8)]',
                done && 'bg-leaf-soft text-brand-green ring-1 ring-brand-green/30',
                !active && !done && 'border border-champagne/60 bg-surface text-text-muted'
              )}
            >
              {done ? <Check className="size-4" strokeWidth={2} aria-hidden /> : toFa(s.n)}
            </span>
            <span className={cn('whitespace-nowrap text-label transition-colors', active ? 'font-bold text-text-primary' : done ? 'font-semibold text-text-secondary' : 'font-medium text-text-muted')}>
              {s.label}
            </span>
          </span>
        )
        return (
          <Fragment key={s.n}>
            {i > 0 && (
              <span aria-hidden className="relative mx-3 h-px w-8 lg:w-14">
                <span className="stitch absolute inset-0" />
                <span className={cn('absolute inset-y-0 start-0 bg-brand-green transition-[width] duration-700', s.n <= step ? 'w-full' : 'w-0')} />
              </span>
            )}
            {done ? (
              <Link to={s.path} aria-label={`بازگشت به ${s.label}`} className="rounded-full transition-opacity hover:opacity-75">{knot}</Link>
            ) : (
              <span aria-current={active ? 'step' : undefined}>{knot}</span>
            )}
          </Fragment>
        )
      })}
    </nav>
  )
}
