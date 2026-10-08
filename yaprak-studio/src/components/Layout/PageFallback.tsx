import { Leaf } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'

/** Shown while a page's code loads: the same frame as the real pages, so moving between steps never flashes white. */
export function PageFallback() {
  return (
    <div className="min-h-dvh bg-canvas sm:p-3 lg:p-4" aria-busy="true" aria-label="در حال بارگذاری">
      <div className="relative isolate mx-auto min-h-[calc(100dvh-1.5rem)] max-w-[1536px] overflow-clip border-border-soft bg-canvas sm:rounded-2xl sm:border sm:shadow-glass">
        <div className="ambient" aria-hidden><span /><span /><span /></div>
        <div className="relative z-10 flex h-14 items-center justify-between border-b border-border-soft bg-surface/80 px-4 sm:h-20 sm:px-8">
          <Leaf className="size-8 animate-breathe text-brand-green" strokeWidth={1.5} aria-hidden />
          <Skeleton className="h-9 w-28 rounded-full" />
        </div>
        <div className="relative z-10 flex flex-col gap-4 p-4 sm:p-8">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-full max-w-md" />
          <Skeleton className="h-5 w-full max-w-lg" />
          <Skeleton className="mt-4 h-64 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  )
}
