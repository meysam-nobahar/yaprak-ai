import { AtSign, MapPin, Phone } from 'lucide-react'
import { Reveal } from '@/components/Start/Reveal'
import { BRANCHES } from '@/lib/brand'

/** The two showrooms, with a call and a route one tap away. */
export function ShowroomStrip() {
  return (
    <Reveal as="section" className="flex flex-col gap-5" >
      <div className="flex flex-col gap-1">
        <h2 className="text-h2 font-bold">یاپراک را از نزدیک ببینید</h2>
        <p className="text-label text-text-secondary">نشستن روی مبل را هیچ عکسی جایگزین نمی‌کند. در دو شعبهٔ تهران منتظرتان هستیم.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {BRANCHES.map((b) => (
          <article key={b.id} className="flex flex-col gap-4 rounded-3xl border border-border-soft bg-surface p-6">
            <header className="flex flex-col gap-0.5">
              <h3 className="text-body-lg font-bold">{b.name}</h3>
              <p className="text-caption text-brass-ink">{b.area}</p>
            </header>
            <p className="flex items-start gap-2 text-label leading-relaxed text-text-secondary"><MapPin className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} aria-hidden />{b.address}</p>
            <div className="mt-auto flex flex-wrap gap-2">
              {b.phones.map((p) => (
                <a key={p.tel} href={`tel:${p.tel}`} dir="ltr" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-soft bg-surface-soft px-4 text-label font-semibold transition-colors hover:bg-accent"><Phone className="size-4" strokeWidth={1.5} aria-hidden />{p.label}</a>
              ))}
              <a href={`https://instagram.com/${b.instagram}`} target="_blank" rel="noreferrer" dir="ltr" aria-label={`اینستاگرام ${b.name}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-soft bg-surface-soft px-4 text-label font-semibold transition-colors hover:bg-accent"><AtSign className="size-4" strokeWidth={1.5} aria-hidden />{b.instagram}</a>
              <a href={b.map} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-green px-4 text-label font-semibold text-white transition-opacity hover:opacity-90"><MapPin className="size-4" strokeWidth={1.5} aria-hidden />مسیریابی</a>
            </div>
          </article>
        ))}
      </div>
    </Reveal>
  )
}
