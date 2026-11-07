import { useState } from 'react'
import { cn } from '@/lib/utils'

const FALLBACK = '/images/brand/home-hero-sm.webp'

/**
 * A trace of the customer's own room behind the screen: the photograph, blurred until only its light is left, under a
 * veil so thick that it is felt rather than seen. Luxury is restraint, so keep this quiet. It sits still, and it falls back to the shop's own room when a saved photo can no longer be loaded.
 */
export function RoomAmbient({ src, className }: { src?: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null)
  const url = src && src !== failed ? src : FALLBACK
  return (
    <div aria-hidden className={cn('room-ambient pointer-events-none fixed inset-0 -z-10 overflow-hidden', className)}>
      <img src={url} alt="" onError={() => setFailed(url)} className="size-full scale-125 object-cover blur-[64px] saturate-[1.1]" />
      <span className="absolute inset-0 bg-canvas/90" />
    </div>
  )
}
