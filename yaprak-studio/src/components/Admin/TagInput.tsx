import { useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

interface TagInputProps {
  label: string
  value: string[]
  onChange: (tags: string[]) => void
  suggestions?: string[]
  max?: number
  placeholder?: string
  hint?: string
  className?: string
}

const SEPARATORS = /[،,\n]/

/** Free-form chips: Enter or comma adds, Backspace removes the last, suggestions are one tap. */
export function TagInput({ label, value, onChange, suggestions = [], max = 12, placeholder = 'برچسب جدید…', hint, className }: TagInputProps) {
  const id = useId()
  const [text, setText] = useState('')

  const add = (raw: string) => {
    const incoming = raw.split(SEPARATORS).map((t) => t.trim()).filter(Boolean)
    if (!incoming.length) return
    const next = [...value]
    for (const t of incoming) if (!next.includes(t) && next.length < max) next.push(t)
    onChange(next)
    setText('')
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === '،' || e.key === ',') {
      e.preventDefault()
      add(text)
    } else if (e.key === 'Backspace' && !text && value.length) {
      onChange(value.slice(0, -1))
    }
  }

  const remaining = suggestions.filter((s) => !value.includes(s))

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <label htmlFor={id} className="flex items-baseline justify-between gap-3 text-label font-semibold">
        {label}
        <span className="text-caption font-normal text-text-muted">{toFa(value.length)} از {toFa(max)}</span>
      </label>
      <div className="flex min-h-12 flex-wrap items-center gap-2 rounded-sm border border-input bg-card p-2 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
        {value.map((t) => (
          <Badge key={t} variant="secondary" className="h-8 gap-1 rounded-full bg-accent ps-3 pe-1 text-label">
            {t}
            <button type="button" aria-label={`حذف برچسب ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="flex size-6 items-center justify-center rounded-full hover:bg-border-soft"><X className="size-3.5" aria-hidden /></button>
          </Badge>
        ))}
        <input
          id={id}
          value={text}
          onChange={(e) => { if (SEPARATORS.test(e.target.value)) add(e.target.value); else setText(e.target.value) }}
          onKeyDown={onKeyDown}
          onBlur={() => add(text)}
          placeholder={value.length ? '' : placeholder}
          disabled={value.length >= max}
          className="h-8 min-w-24 flex-1 bg-transparent px-2 text-body outline-none placeholder:text-text-muted"
        />
      </div>
      {hint && <p className="text-caption text-text-muted max-sm:hidden">{hint}</p>}
      {remaining.length > 0 && value.length < max && (
        <div className="flex flex-wrap gap-2" aria-label="پیشنهاد برچسب">
          {remaining.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-dashed border-border bg-card px-3 text-caption font-semibold text-text-secondary transition-colors hover:bg-accent">
              <Plus className="size-3.5" aria-hidden /> {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
