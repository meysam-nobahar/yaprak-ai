import { ArrowDown, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/Common'

/** The first screen: one photograph, one sentence, one thing to do. */
export function StartHero({ onUpload, onSample }: { onUpload: () => void; onSample: () => void }) {
  return (
    <section aria-label="یاپراک گالری" className="relative isolate overflow-hidden rounded-[28px] bg-brand-green sm:rounded-[32px]">
      <img src="/images/start/hero.webp" alt="" fetchPriority="high" className="hero-drift absolute inset-0 -z-10 size-full object-cover" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/30 to-black/10 md:bg-gradient-to-l md:from-black/70 md:via-black/30 md:to-transparent" />
      <div className="flex min-h-[520px] flex-col justify-end gap-6 p-6 text-white sm:min-h-[560px] sm:p-10 lg:min-h-[600px] lg:max-w-2xl lg:p-14">
        <p data-anim="head" className="flex items-center gap-2 text-label font-semibold text-white/85">
          <span aria-hidden className="h-px w-8 bg-[#B8996B]" /> یاپراک گالری · تهران
        </p>
        <h1 data-anim="head" className="text-[34px] font-extrabold leading-[1.25] tracking-tight sm:text-[44px] lg:text-[52px]">
          پیش از آنکه بخرید،<br />در خانهٔ خودتان ببینیدش.
        </h1>
        <p data-anim="head" className="max-w-md text-body-lg text-white/85">یک عکس از اتاقتان کافی است.</p>
        <div data-anim="head" className="flex flex-col gap-3 sm:flex-row">
          <Button variant="primary" size="lg" onClick={onUpload} className="bg-white text-brand-green hover:bg-white/90">عکس اتاق را بگذارید</Button>
          <Button variant="secondary" size="lg" onClick={onSample} className="glass border-white/30 bg-white/15 text-white hover:bg-white/25">یک اتاق آماده را امتحان کنید</Button>
        </div>
        <p data-anim="head" className="flex items-center gap-2 text-caption text-white/75"><ShieldCheck className="size-4" strokeWidth={1.5} aria-hidden /> عکس شما خصوصی می‌ماند.</p>
      </div>
      <ArrowDown aria-hidden className="float-soft absolute bottom-5 start-1/2 hidden size-5 -translate-x-1/2 text-white/70 lg:block" strokeWidth={1.5} />
    </section>
  )
}
