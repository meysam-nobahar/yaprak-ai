import { cn } from '@/lib/utils'

/** The Yaprak Gallery logo (picture, transparent background). Pass the height in a class, e.g. `h-10`. */
export function Logo({ className, alt = 'یاپراک گالری' }: { className?: string; alt?: string }) {
  return <img src="/images/logo-sm.webp" alt={alt} width={379} height={160} decoding="async" className={cn('h-10 w-auto select-none object-contain', className)} />
}
