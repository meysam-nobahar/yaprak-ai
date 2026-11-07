import { Logo } from '@/components/Common/Logo'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * Shown while a page's code loads: the app's own header and the shape of a screen (a photo, a title, a line, the pill
 * button) in soft moving placeholders, so moving between screens never flashes white.
 */
export function PageFallback() {
  return (
    <div className="min-h-dvh bg-canvas" aria-busy="true" aria-label="در حال بارگذاری">
      <div className="sticky top-0 z-10 border-b border-border-soft/70 bg-surface/90">
        <div dir="ltr" className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-3 sm:h-[72px] sm:px-8">
          <Logo className="h-9 animate-breathe sm:h-12" alt="" />
          <Skeleton className="size-11 rounded-full" />
        </div>
      </div>
      <div dir="rtl" className="mx-auto flex max-w-6xl flex-col gap-5 px-4 pt-4 sm:px-8 sm:pt-8">
        <Skeleton className="aspect-[4/5] max-h-[56dvh] w-full rounded-2xl sm:aspect-[16/10]" />
        <Skeleton className="h-4 w-28 rounded-full" />
        <Skeleton className="h-9 w-4/5 max-w-md rounded-xl" />
        <Skeleton className="h-4 w-full max-w-lg rounded-full" />
        <Skeleton className="h-12 w-full max-w-xs rounded-full" />
      </div>
    </div>
  )
}
