import { Plus } from 'lucide-react'
import { Textarea } from '@/components/ui/textarea'

const NOTE_SUGGESTIONS = ['جای مبل فعلی', 'کنار پنجره', 'رو به تلویزیون', 'گوشهٔ اتاق', 'مبل قبلی برداشته شود', 'فرش و میز بمانند']

interface NotesFieldProps {
  /** For a link elsewhere on the page that jumps here. */
  id?: string
  notes: string
  onChange: (value: string) => void
}

export function NotesField({ id, notes, onChange }: NotesFieldProps) {
  const add = (text: string) => {
    if (notes.includes(text)) return
    onChange(notes.trim() ? `${notes.trim()}؛ ${text}` : text)
  }

  return (
    <section className="flex flex-col gap-3" aria-label="توضیح برای چیدمان">
      <Textarea
        id={id}
        value={notes}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        aria-label="توضیح برای چیدمان"
        placeholder="مثلاً: مبل زیر پنجره، رو به تلویزیون"
        className="min-h-16 resize-none rounded-2xl bg-card px-4 py-3 text-body leading-relaxed"
      />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          {NOTE_SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              aria-pressed={notes.includes(s)}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-full border border-border-soft bg-card px-3 text-caption font-semibold text-text-secondary transition-colors hover:border-brand-green/40 hover:text-text-primary aria-pressed:border-brand-green aria-pressed:bg-leaf-soft aria-pressed:text-brand-ink"
            >
              <Plus className="size-3.5" aria-hidden /> {s}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
