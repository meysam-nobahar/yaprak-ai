import { Check } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { popOnce } from '@/lib/motion'
import { useProjectStore } from '@/store/project.store'
import type { SampleRoom } from '@/types/journey'
import { cn } from '@/lib/utils'

/** Ready-made rooms to try without a photo: a swipe rail on a phone, three large tiles on a wide screen. */
export function SampleRail({ samples, onPicked }: { samples: SampleRoom[] | null; onPicked?: (sample: SampleRoom) => void }) {
  const photo = useProjectStore((s) => s.photo)
  const setPhoto = useProjectStore((s) => s.setPhoto)

  return (
    <div className="-mx-4 flex snap-x snap-mandatory -my-2 gap-3 overflow-x-auto px-4 py-2 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0">
      {samples === null
        ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="aspect-[4/5] w-[44%] shrink-0 rounded-2xl sm:w-auto" />)
        : samples.map((s) => {
            const selected = Boolean(photo?.isSample && photo.url === s.image)
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={selected}
                onClick={(e) => {
                  setPhoto({ url: s.image, label: s.title, isSample: true }, s.title)
                  useProjectStore.getState().setPhotoCheck(null)
                  if (s.size) useProjectStore.getState().patchProfile({ dimensions: s.size })
                  popOnce(e.currentTarget)
                  onPicked?.(s)
                }}
                className={cn('press group relative aspect-[4/5] w-[44%] shrink-0 snap-start cursor-pointer overflow-hidden rounded-2xl bg-surface-soft text-start shadow-raised sm:w-auto', selected && 'ring-2 ring-brand-green ring-offset-2 ring-offset-canvas')}
              >
                <img src={s.image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none" />
                <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/60 to-transparent" />
                <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 p-3 text-white">
                  <span className="text-body font-bold">{s.title}</span>
                  <span className="truncate text-caption text-white/85">{s.subtitle}</span>
                </span>
                {selected && <span className="absolute end-3 top-3 flex size-8 items-center justify-center rounded-full bg-brand-green text-white"><Check className="size-4" aria-hidden /></span>}
              </button>
            )
          })}
    </div>
  )
}
