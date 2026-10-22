import { Reveal } from '@/components/Start/Reveal'

const IDEAS = [
  { src: '/images/start/idea-1.webp', title: 'روشن و آرام', cls: 'col-span-2 aspect-[16/10] sm:col-span-2 sm:row-span-2 sm:aspect-auto' },
  { src: '/images/start/idea-2.webp', title: 'ژاپندی', cls: 'aspect-[4/5]' },
  { src: '/images/start/idea-3.webp', title: 'مدولار، مدرن', cls: 'aspect-[4/5]' },
]

/** Three moods to get a feel for the taste; with the real before/after of the same room next to them. */
export function IdeaMosaic() {
  return (
    <Reveal as="section" className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-h2 font-extrabold tracking-tight">یک اتاق، دو پارچه</h2>
        <p className="text-label text-text-secondary">همین مبل، با دو پارچهٔ متفاوت؛ حس اتاق عوض می‌شود.</p>
      </div>
      <figure className="relative overflow-hidden rounded-[28px] border border-border-soft">
        <img src="/images/result-compare.jpg" alt="یک اتاق با دو پارچهٔ متفاوت روی مبل" loading="lazy" className="w-full" />
        <figcaption className="glass absolute inset-x-4 bottom-4 flex justify-between rounded-full px-4 py-2 text-caption font-semibold text-text-primary">
          <span>پارچهٔ سبز</span><span>پارچهٔ کِرم</span>
        </figcaption>
      </figure>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:grid-rows-2">
        {IDEAS.map((i) => (
          <figure key={i.src} className={`group relative overflow-hidden rounded-3xl ${i.cls}`}>
            <img src={i.src} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none" />
            <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent p-4 text-label font-bold text-white">{i.title}</figcaption>
          </figure>
        ))}
      </div>
    </Reveal>
  )
}
