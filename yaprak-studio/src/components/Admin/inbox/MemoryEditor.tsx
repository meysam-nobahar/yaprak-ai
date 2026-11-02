import { useState } from 'react'
import { Brain, Check, Pencil, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import type { AssistantMemoryView } from '@/types/admin'
import { timeAgoFa } from '@/utils/time'

interface Props {
  memory: AssistantMemoryView | null
  onSave: (memory: { summary: string; facts: string[] }) => Promise<unknown>
}

/** What the assistant remembers about this customer. The team can correct or add to it. */
export function MemoryEditor({ memory, onSave }: Props) {
  const [editing, setEditing] = useState(false)
  const [summary, setSummary] = useState('')
  const [facts, setFacts] = useState<string[]>([])
  const [fact, setFact] = useState('')
  const [saving, setSaving] = useState(false)

  const start = () => {
    setSummary(memory?.summary ?? '')
    setFacts(memory?.facts ?? [])
    setFact('')
    setEditing(true)
  }

  const addFact = () => {
    const v = fact.trim().slice(0, 120)
    if (v && !facts.includes(v) && facts.length < 30) setFacts([...facts, v])
    setFact('')
  }

  const save = async () => {
    setSaving(true)
    try {
      await onSave({ summary: summary.trim(), facts })
      setEditing(false)
      toast.success('حافظه ذخیره شد')
    } catch (e) {
      toast.error('ذخیره نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setSaving(false)
    }
  }

  const empty = !memory || (!memory.summary && memory.facts.length === 0)

  return (
    <section aria-labelledby="mem-title" className="flex flex-col gap-3 rounded-xl border border-border-soft bg-card p-4">
      <header className="flex items-center justify-between gap-2">
        <h3 id="mem-title" className="flex items-center gap-2 text-label font-bold"><Brain className="size-4 text-brand-green" aria-hidden /> حافظهٔ دستیار</h3>
        {!editing && <Button variant="ghost" size="sm" onClick={start}><Pencil data-icon="inline-start" aria-hidden /> ویرایش</Button>}
      </header>

      {editing ? (
        <div className="flex flex-col gap-3">
          <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} maxLength={500} placeholder="خلاصهٔ خواسته‌ها و وضعیت مشتری" aria-label="خلاصهٔ حافظه" className="resize-none rounded-lg" />
          <ul className="flex flex-wrap gap-2" aria-label="واقعیت‌های ذخیره‌شده">
            {facts.map((f) => (
              <li key={f} className="flex h-8 items-center gap-1.5 rounded-full bg-accent ps-3 pe-1.5 text-caption">
                {f}
                <button type="button" aria-label={`حذف ${f}`} onClick={() => setFacts(facts.filter((x) => x !== f))} className="flex size-5 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-border-soft"><X className="size-3" aria-hidden /></button>
              </li>
            ))}
          </ul>
          <form onSubmit={(e) => { e.preventDefault(); addFact() }} className="flex items-center gap-2">
            <input value={fact} onChange={(e) => setFact(e.target.value)} maxLength={120} placeholder="واقعیت تازه، مثلاً: گربه دارد" aria-label="واقعیت تازه" className="h-10 min-w-0 flex-1 rounded-full border border-border bg-card px-4 text-label" />
            <Button type="submit" variant="outline" size="icon-sm" aria-label="افزودن"><Plus aria-hidden /></Button>
          </form>
          <div className="flex gap-2">
            <Button size="sm" onClick={save} disabled={saving}>{saving ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" aria-hidden />} ذخیره</Button>
            <Button size="sm" variant="outline" onClick={() => setEditing(false)}>انصراف</Button>
          </div>
        </div>
      ) : empty ? (
        <p className="text-caption leading-relaxed text-text-muted">هنوز چیزی در حافظه نیست. دستیار در طول گفتگو اطلاعات پایدار مشتری (اندازهٔ اتاق، رنگ مورد علاقه، حیوان خانگی…) را خودکار یاد می‌گیرد؛ می‌توانید خودتان هم اضافه کنید.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {memory.summary && <p className="text-label leading-relaxed">{memory.summary}</p>}
          {memory.facts.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {memory.facts.map((f) => <li key={f} className="rounded-full bg-accent px-3 py-1 text-caption text-text-secondary">{f}</li>)}
            </ul>
          )}
          <span className="text-caption text-text-muted">به‌روزرسانی: {timeAgoFa(memory.updatedAt)}</span>
        </div>
      )}
    </section>
  )
}
