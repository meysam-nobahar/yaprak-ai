import { Check } from 'lucide-react'
import { STAGES } from '@/types/admin'
import type { Stage } from '@/types/admin'
import { cn } from '@/lib/utils'

interface Props {
  value: Stage
  onChange: (stage: Stage) => void
  disabled?: boolean
}

/** The funnel as five steps. One click moves the customer; steps already passed are filled in. */
export function StageStepper({ value, onChange, disabled }: Props) {
  const current = STAGES.findIndex((s) => s.value === value)
  return (
    <ol className="flex items-start" aria-label="مرحلهٔ فروش">
      {STAGES.map((s, i) => {
        const passed = i < current
        const active = i === current
        return (
          <li key={s.value} className="relative flex min-w-0 flex-1 flex-col items-center gap-2">
            {i > 0 && (
              <span
                aria-hidden
                className={cn('absolute end-1/2 top-[15px] h-0.5 w-full transition-colors duration-300 motion-reduce:transition-none', i <= current ? 'bg-brand-green' : 'bg-border-soft')}
              />
            )}
            <button
              type="button"
              disabled={disabled}
              onClick={() => !active && onChange(s.value)}
              aria-current={active ? 'step' : undefined}
              aria-label={`${s.label}${active ? ' (مرحلهٔ فعلی)' : ''}`}
              className={cn(
                'relative z-10 flex size-8 cursor-pointer items-center justify-center rounded-full border-2 text-caption font-bold transition-[background-color,border-color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green focus-visible:ring-offset-2 disabled:cursor-wait motion-reduce:transition-none',
                active && 'border-brand-green bg-brand-green text-white shadow-md',
                passed && 'border-brand-green bg-card text-brand-green',
                !active && !passed && 'border-border bg-card text-text-muted hover:border-brand-sage'
              )}
            >
              {passed ? <Check className="size-4" aria-hidden /> : i + 1}
            </button>
            <span className={cn('px-0.5 text-center text-[11px] leading-tight sm:text-caption', active ? 'font-bold text-text-primary' : 'text-text-secondary')}>{s.label}</span>
          </li>
        )
      })}
    </ol>
  )
}
