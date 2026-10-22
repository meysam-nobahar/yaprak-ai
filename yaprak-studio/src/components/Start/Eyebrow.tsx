import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Section kicker: a champagne seam, a small piece of furniture drawn in line, and the label. */
export function Eyebrow({ icon: Icon, children, center, className }: { icon: LucideIcon; children: string; center?: boolean; className?: string }) {
  return (
    <p className={cn('flex items-center gap-3 text-label font-semibold text-[#8a6d3f]', center && 'justify-center', className)}>
      <span aria-hidden className="stitch h-px w-10" />
      <span aria-hidden className="flex size-7 items-center justify-center rounded-full border border-champagne/50 bg-surface text-champagne">
        <Icon className="size-3.5" strokeWidth={1.5} />
      </span>
      {children}
      {center && <span aria-hidden className="stitch h-px w-10" />}
    </p>
  )
}
