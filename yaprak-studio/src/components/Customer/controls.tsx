import type { ComponentType } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { toFa } from '@/utils/format'

interface SwitchRowProps {
  label: string
  description?: string
  icon?: ComponentType<{ className?: string }>
  checked: boolean
  onChange: (value: boolean) => void
}

export function SwitchRow({ label, description, icon: Icon, checked, onChange }: SwitchRowProps) {
  return (
    <Field orientation="horizontal" className="min-h-16 items-center rounded-sm border border-border-soft bg-surface-soft px-4 py-3">
      {Icon && <Icon className="size-5 shrink-0 text-text-secondary" aria-hidden />}
      <FieldContent>
        <FieldLabel htmlFor={`sw-${label}`}>{label}</FieldLabel>
        {description && <FieldDescription>{description}</FieldDescription>}
      </FieldContent>
      <Switch id={`sw-${label}`} checked={checked} onCheckedChange={onChange} />
    </Field>
  )
}

interface QuantityStepperProps {
  label: string
  value: number
  min?: number
  max?: number
  onChange: (value: number) => void
}

export function QuantityStepper({ label, value, min = 0, max = 20, onChange }: QuantityStepperProps) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex h-12 items-center justify-between rounded-sm border border-border bg-card px-1" role="group" aria-label={label}>
        <Button variant="ghost" size="icon-sm" aria-label={`افزایش ${label}`} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max}>
          <Plus aria-hidden />
        </Button>
        <span className="min-w-8 text-center text-body-lg font-bold" aria-live="polite">{toFa(value)}</span>
        <Button variant="ghost" size="icon-sm" aria-label={`کاهش ${label}`} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>
          <Minus aria-hidden />
        </Button>
      </div>
    </Field>
  )
}
