import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Leaf, Send } from 'lucide-react'
import { AdminPage } from '@/components/Admin/AdminPage'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { OpsInbox } from '@/components/Admin/OpsInbox'
import { adminAiService } from '@/services/adminOps.service'
import { gsap, prefersReducedMotion, useGSAP } from '@/lib/motion'
import type { AssistantMessage } from '@/types/admin'
import { clockFa } from '@/utils/time'
import { cn } from '@/lib/utils'

const QUICK = ['سرنخ‌های داغ امروز کدامند؟', 'کدام پارچه محبوب‌تر است؟', 'کدام گفتگوها منتظر پاسخ‌اند؟', 'گزارش این هفته را بده']

export function AssistantPage() {
  const navigate = useNavigate()
  const [messages, setMessages] = useState<AssistantMessage[]>(() => [
    { id: 'hello', role: 'assistant', text: 'سلام! درباره‌ی مشتریان، گفتگوها، پارچه‌ها و آمار فروش بپرسید. من فقط پیشنهاد و پیش‌نویس می‌دهم و پیامی را خودکار برای مشتری نمی‌فرستم.', at: new Date().toISOString() },
  ])
  const [draft, setDraft] = useState('')
  const [typing, setTyping] = useState(false)
  const log = useRef<HTMLDivElement>(null)

  useGSAP(() => {
    const el = log.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight })
    const last = el.querySelector('[data-msg]:last-of-type')
    if (last && messages.length > 1 && !prefersReducedMotion()) gsap.from(last, { autoAlpha: 0, y: 12, duration: 0.35, ease: 'power3.out', clearProps: 'opacity,visibility,transform' })
  }, { scope: log, dependencies: [messages.length, typing] })

  const ask = async (text: string) => {
    const q = text.trim()
    if (!q || typing) return
    setMessages((m) => [...m, { id: `u${Date.now()}`, role: 'user', text: q, at: new Date().toISOString() }])
    setDraft('')
    setTyping(true)
    try {
      const answer = await adminAiService.ask(q)
      setMessages((m) => [...m, answer])
    } catch (e) {
      setMessages((m) => [...m, { id: `e${Date.now()}`, role: 'assistant', text: e instanceof Error ? e.message : 'پاسخی دریافت نشد.', at: new Date().toISOString() }])
    } finally {
      setTyping(false)
    }
  }

  const submit = (e: FormEvent) => { e.preventDefault(); void ask(draft) }

  return (
    <AdminPage title="دستیار هوشمند" description="از داده‌های خودتان بپرسید و پیشنهاد بگیرید.">
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Card data-anim="block" className="h-[calc(100dvh-13rem)] min-h-[32rem] gap-0 overflow-hidden py-0">
          <div ref={log} role="log" aria-live="polite" aria-label="گفتگو با دستیار" className="flex flex-1 flex-col gap-4 overflow-y-auto bg-surface-soft/60 p-4 sm:p-6">
            {messages.map((m) => (
              <div key={m.id} data-msg className={cn('flex gap-3', m.role === 'user' && 'flex-row-reverse')}>
                {m.role === 'assistant' && <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-brand-green" aria-hidden><Leaf className="size-5" strokeWidth={1.5} /></span>}
                <div className={cn('flex max-w-[85%] flex-col gap-1', m.role === 'user' && 'items-end')}>
                  <p className={cn('rounded-lg px-4 py-3 text-body leading-relaxed', m.role === 'assistant' ? 'bg-card shadow-xs' : 'bg-brand-green text-white')}>{m.text}</p>
                  <span className="px-1 text-caption text-text-muted">{clockFa(m.at)}</span>
                </div>
              </div>
            ))}
            {typing && <p className="flex items-center gap-2 px-14 text-caption text-text-muted"><Spinner className="size-3.5" /> دستیار در حال بررسی داده‌هاست…</p>}
          </div>
          <div className="flex flex-col gap-3 border-t border-border-soft p-4">
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-none sm:mx-0 sm:flex-wrap sm:px-0">
              {QUICK.map((q) => <Button key={q} type="button" variant="outline" size="sm" className="shrink-0 rounded-full" onClick={() => ask(q)}>{q}</Button>)}
            </div>
            <form onSubmit={submit} className="flex items-center gap-2">
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="سؤال خود را بنویسید…" aria-label="سؤال شما" className="h-12 min-w-0 flex-1 rounded-full border border-border bg-card px-5 text-body placeholder:text-text-muted focus:border-brand-green" />
              <Button type="submit" size="icon-lg" className="rounded-full" disabled={!draft.trim() || typing} aria-label="ارسال سؤال"><Send className="-scale-x-100" aria-hidden /></Button>
            </form>
          </div>
        </Card>

        <div data-anim="aside" className="flex flex-col gap-4">
          <OpsInbox />
          <Card>
            <CardHeader className="px-5">
              <CardTitle>تنظیمات دستیار</CardTitle>
              <CardDescription>لحن، دانش، ساعت کاری، تحویل به انسان و حافظه در بخش تنظیمات تغییر می‌کند و برای دستیار مشتری هم اعمال می‌شود.</CardDescription>
            </CardHeader>
            <CardContent className="px-5">
              <Button variant="outline" onClick={() => navigate('/admin/settings')}>باز کردن تنظیمات دستیار</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminPage>
  )
}
