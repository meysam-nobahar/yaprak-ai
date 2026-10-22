import { Camera, Sofa, Sparkles } from 'lucide-react'
import { Reveal } from '@/components/Start/Reveal'
import { toFa } from '@/utils/format'

const STEPS = [
  { icon: Camera, title: 'عکس بگذارید', text: 'با گوشی، از همان‌جا که هستید.' },
  { icon: Sparkles, title: 'سلیقه‌تان را بگویید', text: 'دو انتخاب ساده، همین.' },
  { icon: Sofa, title: 'اتاقتان را ببینید', text: 'مبل و پارچه، سر جای خودشان.' },
]

export function JourneySteps() {
  return (
    <ol className="grid gap-4 sm:grid-cols-3">
      {STEPS.map((s, i) => (
        <Reveal as="li" key={s.title} delay={i * 90} className="relative flex flex-col gap-4 rounded-3xl border border-border-soft bg-surface p-6">
          <span aria-hidden className="absolute end-5 top-4 text-[44px] font-extrabold leading-none text-[#B8996B]/25">{toFa(i + 1)}</span>
          <span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-brand-green"><s.icon className="size-6" strokeWidth={1.5} aria-hidden /></span>
          <div className="flex flex-col gap-1">
            <h3 className="text-body-lg font-bold">{s.title}</h3>
            <p className="text-label text-text-secondary">{s.text}</p>
          </div>
        </Reveal>
      ))}
    </ol>
  )
}
