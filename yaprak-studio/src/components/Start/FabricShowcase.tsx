import { useEffect, useState } from 'react'
import { catalogService } from '@/services/catalog.service'
import { fabricThumb } from '@/lib/catalog'
import { ScrollTrigger } from '@/lib/scroll'
import type { Fabric } from '@/types/models'

function Row({ fabrics, reverse }: { fabrics: Fabric[]; reverse?: boolean }) {
  return (
    <div dir="ltr" className="group overflow-hidden motion-reduce:overflow-x-auto">
      {/* the list twice, so the loop has no seam */}
      <ul className="marquee flex w-max gap-4 group-hover:[animation-play-state:paused]" style={{ animationDirection: reverse ? 'reverse' : 'normal' }}>
        {[...fabrics, ...fabrics].map((f, i) => (
          <li key={`${f.id}-${i}`} aria-hidden={i >= fabrics.length} className="w-32 shrink-0 sm:w-40">
            <div className="aspect-square overflow-hidden rounded-[24px] shadow-[0_18px_40px_-24px_rgba(25,28,24,0.5)]">
              <img src={fabricThumb(f)} alt={i < fabrics.length ? f.name : ''} loading="lazy" className="size-full object-cover transition-transform duration-700 hover:scale-110" />
            </div>
            <p dir="rtl" className="mt-2 truncate text-center text-label font-semibold text-text-secondary">{f.name}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Two slow rows of real fabrics drifting past in opposite directions; hovering stops them. */
export function FabricShowcase() {
  const [fabrics, setFabrics] = useState<Fabric[]>([])
  useEffect(() => {
    catalogService.getFabrics().then((f) => {
      setFabrics(f.filter((x) => fabricThumb(x)).slice(0, 24))
      // the rows push the sections below them down: scroll-linked motion there has to measure again
      requestAnimationFrame(() => ScrollTrigger.refresh())
    }).catch(() => undefined)
  }, [])
  if (fabrics.length < 4) return null
  const half = Math.ceil(fabrics.length / 2)

  return (
    <section aria-labelledby="fab-h" className="flex flex-col gap-10">
      <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-3 px-5 text-center sm:px-10">
        <p className="flex items-center gap-3 text-label font-semibold text-[#8a6d3f]"><span aria-hidden className="h-px w-10 bg-[#C9A974]" /> پارچه‌ها <span aria-hidden className="h-px w-10 bg-[#C9A974]" /></p>
        <h2 id="fab-h" className="text-[30px] font-extrabold leading-tight tracking-tight sm:text-[40px]">لمسش را ببینید</h2>
        <p className="text-body-lg text-text-secondary">هر کدام را روی مبل خودتان امتحان کنید.</p>
      </div>
      <div className="flex flex-col gap-6 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
        <Row fabrics={fabrics.slice(0, half)} />
        <Row fabrics={fabrics.slice(half)} reverse />
      </div>
    </section>
  )
}
