import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface FitBoxProps {
  /** Width over height of the picture inside. */
  ratio: number
  /** Where the box may sit (padding keeps it clear of floating bars). */
  areaClassName?: string
  className?: string
  children: ReactNode
}

/**
 * A box that is exactly the shape of the picture it holds, as large as the space allows. The whole picture is always
 * visible: nothing is cropped when the panel beside it grows or shrinks, so a place chosen on it is a place in the room.
 */
export function FitBox({ ratio, areaClassName, className, children }: FitBoxProps) {
  const area = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)

  useLayoutEffect(() => {
    const el = area.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const fit = (w: number, h: number) => {
      if (w <= 0 || h <= 0) return
      const byHeight = h * ratio
      setSize(byHeight <= w ? { w: Math.floor(byHeight), h: Math.floor(h) } : { w: Math.floor(w), h: Math.floor(w / ratio) })
    }
    const watch = new ResizeObserver(([entry]) => fit(entry.contentRect.width, entry.contentRect.height))
    watch.observe(el)
    return () => watch.disconnect()
  }, [ratio])

  return (
    <div ref={area} className={cn('absolute inset-0 flex items-center justify-center', areaClassName)}>
      <div data-coach="studio-stage" className={cn('room-stage relative shrink-0 overflow-hidden bg-ink', className)} style={size ? { width: size.w, height: size.h } : { width: '100%', height: '100%' }}>
        {children}
      </div>
    </div>
  )
}
