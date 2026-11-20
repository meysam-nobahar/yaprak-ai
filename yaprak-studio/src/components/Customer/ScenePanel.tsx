import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Flower2, Lamp, Send, Sparkles, SunMedium, Wand2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { hapticTick } from '@/lib/haptics'
import { toFa } from '@/utils/format'

/** Ready changes: a tap writes the full request into the field, where it can still be changed before it is sent. */
const EDIT_IDEAS: { icon: LucideIcon; label: string; text: string }[] = [
  { icon: Sparkles, label: 'دیزاین خانه با هوش مصنوعی', text: 'کل اتاق را هماهنگ با این مبل بچینید: رنگ دیوار، فرش، پرده و نور' },
  { icon: Flower2, label: 'افزودن اکسسوری', text: 'چند کوسن، یک فرش و یک گلدان هماهنگ با مبل اضافه کنید' },
  { icon: Lamp, label: 'فرش را بردارید', text: 'فرش را از اتاق بردارید' },
  { icon: SunMedium, label: 'نور گرم‌تر', text: 'نور اتاق گرم‌تر و دلنشین‌تر باشد' },
]

interface SceneEditProps {
  busy: boolean
  onEdit: (instruction: string) => void
}

/**
 * Any other change, in the customer's own words, with ready ideas under the field. It comes right under the title:
 * after seeing the picture, changing it is what most people want next. Every change makes a new version; the old one stays.
 */
export function SceneEdit({ busy, onEdit }: SceneEditProps) {
  const [text, setText] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const ready = text.trim().length > 0 && !busy
  const send = () => {
    if (!ready) return
    hapticTick()
    onEdit(text.trim())
    setText('')
  }
  const submit = (e: FormEvent) => { e.preventDefault(); send() }

  return (
    <form data-anim="block" onSubmit={submit} aria-label="تغییر تصویر" className="flex flex-col gap-4 rounded-xl bg-surface p-4 shadow-raised">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-black/[0.05] text-text-secondary" aria-hidden><Wand2 className="size-5" strokeWidth={1.6} /></span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <label htmlFor="scene-edit" className="text-body-lg font-bold">چه چیزی را تغییر بدهیم؟</label>
          <p className="text-caption text-text-muted">هر تغییر یک نسخهٔ تازه می‌سازد؛ نسخهٔ فعلی سر جایش می‌ماند</p>
        </div>
      </div>

      {/* the field and its button in one frame: the button says what it does and lights up once there is something to send */}
      <div className="flex flex-col rounded-md border border-border-default bg-surface transition-colors focus-within:border-brand-green">
        <Textarea
          ref={field}
          id="scene-edit"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
          maxLength={300}
          rows={2}
          placeholder="هر تغییری که می‌خواهید را بنویسید؛ مثلاً دیوار را کرم روشن کنید"
          className="min-h-20 resize-none border-0 bg-transparent px-4 pt-3 text-body shadow-none focus-visible:ring-0"
        />
        <div className="flex items-center justify-between gap-3 px-3 pb-3">
          <span className="text-caption tabular-nums text-text-muted" aria-live="polite">{text.length > 0 ? `${toFa(text.length)} از ${toFa(300)}` : ''}</span>
          <Button type="submit" size="sm" disabled={!ready} className="gap-1.5 px-4">
            <Send className="rtl:-scale-x-100" aria-hidden /> ساختن نسخهٔ تازه
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-caption font-semibold text-text-secondary">یا یکی از این‌ها</span>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="پیشنهادها">
          {EDIT_IDEAS.map((idea) => {
            const on = text === idea.text
            return (
              <button
                key={idea.label}
                type="button"
                aria-pressed={on}
                onClick={() => { hapticTick(); setText(idea.text); field.current?.focus() }}
                className="press flex min-h-14 cursor-pointer items-center gap-2.5 rounded-md border border-border-soft bg-surface px-3 text-start transition-colors hover:bg-accent aria-pressed:border-brand-green aria-pressed:bg-accent"
              >
                <idea.icon className="size-[18px] shrink-0 text-text-secondary" strokeWidth={1.6} aria-hidden />
                <span className="min-w-0 text-caption font-semibold leading-snug text-text-primary">{idea.label}</span>
              </button>
            )
          })}
        </div>
      </div>
    </form>
  )
}
