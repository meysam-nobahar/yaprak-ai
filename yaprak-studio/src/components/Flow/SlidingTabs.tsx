import { cn } from '@/lib/utils'
import { hapticTick } from '@/lib/haptics'

interface SlidingTabsProps<T extends string> {
  label: string
  value: T
  options: { value: T; label: string; done?: boolean }[]
  onChange: (value: T) => void
  className?: string
}

/** Choices side by side with one pill that travels between them on a spring, so the eye follows the change. */
export function SlidingTabs<T extends string>({ label, value, options, onChange, className }: SlidingTabsProps<T>) {
  const index = Math.max(0, options.findIndex((o) => o.value === value))
  return (
    <div role="tablist" aria-label={label} className={cn('relative flex rounded-full bg-black/[0.05] p-1', className)}>
      {/* a right-to-left row: moving along it means moving left */}
      <span
        aria-hidden
        className="absolute inset-y-1 start-1 rounded-full bg-surface shadow-raised transition-transform duration-500 ease-[var(--ease-spring)] motion-reduce:transition-none"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${-index * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          data-coach={`tab-${o.value}`}
          aria-selected={o.value === value}
          onClick={() => { if (o.value !== value) hapticTick(); onChange(o.value) }}
          className={cn('press relative z-10 flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 text-label font-bold transition-colors duration-200', o.value === value ? 'text-text-primary' : 'text-text-secondary')}
        >
          {o.label}
          {o.done && <span aria-hidden className="size-1.5 rounded-full bg-brass" />}
        </button>
      ))}
    </div>
  )
}
