import { useId, useState } from 'react'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { parseNumber, toFa } from '@/utils/format'

interface NumberInputProps {
  label: string
  value: number
  onChange: (next: number) => void
  suffix?: string
  className?: string
}

export function NumberInput({ label, value, onChange, suffix, className }: NumberInputProps) {
  const id = useId()
  const [text, setText] = useState(value ? toFa(value) : '')

  return (
    <Field className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="relative">
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            onChange(parseNumber(e.target.value))
          }}
          onBlur={() => setText(toFa(value))}
          className={suffix ? 'pe-14' : undefined}
        />
        {suffix && <span className="pointer-events-none absolute inset-y-0 end-4 flex items-center text-caption text-text-muted">{suffix}</span>}
      </div>
    </Field>
  )
}
