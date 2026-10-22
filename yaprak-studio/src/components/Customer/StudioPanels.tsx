import { Plus } from 'lucide-react'
import { Textarea } from '@/components/ui/textarea'

const NOTE_SUGGESTIONS = ['فاصله از دیوار ۴۰ سانتی‌متر', 'فرش بدون تغییر بماند', 'میز جلوی مبل حفظ شود', 'نور پنجره بیشتر دیده شود']

interface NotesFieldProps {
  notes: string
  onChange: (value: string) => void
}

export function NotesField({ notes, onChange }: NotesFieldProps) {
  const add = (text: string) => {
    if (notes.includes(text)) return
    onChange(notes.trim() ? `${notes.trim()}؛ ${text}` : text)
  }

  return (
    <section className="flex flex-col gap-4" aria-label="ملاحظات چیدمان">
      <Textarea
        value={notes}
        onChange={(e) => onChange(e.target.value)}
        rows={4}
        aria-label="ملاحظات چیدمان"
        placeholder="مثلاً: مبل زیر پنجره قرار بگیرد"
        className="min-h-28 resize-none rounded-sm bg-card p-4 text-body leading-relaxed"
      />
      <div className="flex flex-col gap-2">
        <span className="text-caption text-text-muted">پیشنهاد سریع</span>
        <div className="flex flex-wrap gap-2">
          {NOTE_SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              className="inline-flex min-h-10 items-center gap-1 rounded-full border border-border bg-card px-3 text-caption font-semibold transition-colors hover:bg-accent"
            >
              <Plus className="size-3.5" aria-hidden /> {s}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
