import { useEffect, useState } from 'react'
import { Reveal } from '@/components/Start/Reveal'
import { catalogService } from '@/services/catalog.service'
import { fabricThumb } from '@/lib/catalog'
import type { Fabric } from '@/types/models'

/** A slow, hand-swept rail of real fabrics from the gallery; touch and wheel scroll it as well. */
export function FabricShowcase() {
  const [fabrics, setFabrics] = useState<Fabric[]>([])
  useEffect(() => { catalogService.getFabrics().then((f) => setFabrics(f.filter((x) => fabricThumb(x)).slice(0, 18))).catch(() => undefined) }, [])
  if (fabrics.length === 0) return null

  return (
    <Reveal as="section" className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-h2 font-extrabold tracking-tight">پارچه‌ها را از نزدیک ببینید</h2>
          <p className="text-label text-text-secondary">هر کدام را روی مبل خودتان امتحان کنید.</p>
        </div>
      </div>
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:px-0" aria-label="نمونهٔ پارچه‌ها">
        {fabrics.map((f) => (
          <li key={f.id} className="group w-28 shrink-0 snap-start sm:w-36">
            <div className="aspect-square overflow-hidden rounded-3xl border border-border-soft">
              <img src={fabricThumb(f)} alt={f.name} loading="lazy" className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-110 motion-reduce:transition-none" />
            </div>
            <p className="mt-2 truncate text-label font-semibold">{f.name}</p>
          </li>
        ))}
      </ul>
    </Reveal>
  )
}
