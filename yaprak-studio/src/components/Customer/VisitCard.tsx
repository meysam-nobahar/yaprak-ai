import { CalendarCheck, MapPin, Phone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BRANCHES } from '@/lib/brand'

/** From the picture to the real thing: both showrooms, a call or a route one tap away, and a visit to book. */
export function VisitCard({ sofaName, onBook }: { sofaName?: string; onBook?: () => void }) {
  return (
    <section aria-labelledby="visit-h" className="relative isolate flex flex-col gap-4 overflow-hidden rounded-[28px] border border-border-soft bg-surface p-5">
      <span aria-hidden className="bg-tufting absolute inset-0 -z-10 opacity-70 [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
      <div className="flex flex-col gap-1">
        <p className="text-caption font-semibold text-[#8a6d3f]">در شوروم یاپراک</p>
        <h2 id="visit-h" className="text-body-lg font-bold">{sofaName ? `${sofaName} را از نزدیک ببینید` : 'از نزدیک ببینید'}</h2>
        <p className="text-caption text-text-muted">پارچه را لمس کنید و روی خود مبل بنشینید.</p>
      </div>
      <ul className="flex flex-col gap-2">
        {BRANCHES.map((b) => (
          <li key={b.id} className="flex items-center gap-3 rounded-2xl border border-border-soft bg-surface/90 p-3">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-label font-bold">{b.name}</span>
              <span className="truncate text-caption text-text-muted">{b.area}</span>
            </span>
            <a href={`tel:${b.phones[0].tel}`} aria-label={`تماس با ${b.name}`} className="flex size-10 items-center justify-center rounded-full border border-border-soft text-text-primary transition-colors hover:bg-leaf-soft"><Phone className="size-4" strokeWidth={1.6} aria-hidden /></a>
            <a href={b.map} target="_blank" rel="noreferrer" aria-label={`مسیریابی ${b.name}`} className="flex size-10 items-center justify-center rounded-full border border-border-soft text-text-primary transition-colors hover:bg-leaf-soft"><MapPin className="size-4" strokeWidth={1.6} aria-hidden /></a>
          </li>
        ))}
      </ul>
      {onBook && (
        <Button variant="secondary" size="lg" onClick={onBook}><CalendarCheck aria-hidden /> رزرو وقت بازدید</Button>
      )}
    </section>
  )
}
