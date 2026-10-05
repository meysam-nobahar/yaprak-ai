import type { ComponentType, ReactNode } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'

export interface ChoiceOption<T extends string> {
  value: T
  label: string
  icon?: ComponentType<{ className?: string }>
  adornment?: ReactNode
}

interface BaseProps<T extends string> {
  options: ChoiceOption<T>[]
  label: string
  size?: 'sm' | 'default' | 'lg'
  className?: string
  /** Lay options out as an equal-width grid (good for 2-4 short options on phones). */
  grid?: 2 | 3
}

interface SingleProps<T extends string> extends BaseProps<T> {
  mode: 'single'
  value: T
  onChange: (value: T) => void
}

interface MultiProps<T extends string> extends BaseProps<T> {
  mode: 'multiple'
  value: string[]
  onChange: (value: string[]) => void
}

const GRID = { 2: 'grid grid-cols-2 sm:flex sm:flex-wrap', 3: 'grid grid-cols-3 sm:flex sm:flex-wrap' }

export function ChoiceChips<T extends string>(props: SingleProps<T> | MultiProps<T>) {
  const { options, label, size = 'lg', className, grid } = props
  const layout = cn('w-full', grid ? GRID[grid] : 'flex flex-wrap', className)

  const items = options.map((o) => (
    <ToggleGroupItem key={o.value} value={o.value} variant="chip" size={size} className={cn(grid && 'w-full sm:w-auto')}>
      {o.adornment}
      {o.icon && <o.icon className="size-[18px]" aria-hidden />}
      {o.label}
    </ToggleGroupItem>
  ))

  if (props.mode === 'single') {
    return (
      <ToggleGroup type="single" aria-label={label} spacing={3} value={props.value} onValueChange={(v) => v && props.onChange(v as T)} className={layout}>
        {items}
      </ToggleGroup>
    )
  }
  return (
    <ToggleGroup type="multiple" aria-label={label} spacing={3} value={props.value} onValueChange={props.onChange} className={layout}>
      {items}
    </ToggleGroup>
  )
}

interface SegmentedProps<T extends string> {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}

/** Compact segmented control for mutually exclusive 2-3 options. */
export function Segmented<T extends string>({ label, value, options, onChange, className }: SegmentedProps<T>) {
  return (
    <ToggleGroup
      type="single"
      aria-label={label}
      spacing={1}
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      className={cn('w-full rounded-sm border border-border bg-card p-1', className)}
    >
      {options.map((o) => (
        <ToggleGroupItem key={o.value} value={o.value} variant="segment" size="default" className="h-10 flex-1">
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
