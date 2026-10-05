import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface ActionBarProps {
  children: ReactNode
  className?: string
  /** Reserve the bar's height in the page flow (default). Turn off for full-height layouts that already account for it. */
  spacer?: boolean
}

/**
 * Sticks to the bottom of the viewport below xl (thumb zone), flows inline on desktop.
 * While it is fixed it leaves an in-flow spacer of exactly its own height, so the last
 * block of the page can always scroll clear of it no matter how tall the bar becomes.
 */
export function ActionBar({ children, className, spacer = true }: ActionBarProps) {
  const bar = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(96)

  useEffect(() => {
    const el = bar.current
    if (!el) return
    const update = () => setHeight(el.offsetHeight)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <>
      {spacer && <div aria-hidden className="xl:hidden" style={{ height }} />}
      <div
        ref={bar}
        className={cn(
          'fixed inset-x-0 bottom-0 z-40 flex flex-col gap-2 border-t border-border-soft bg-surface/95 px-4 pt-3 pb-safe backdrop-blur',
          'xl:static xl:z-auto xl:border-0 xl:bg-transparent xl:p-0 xl:backdrop-blur-none',
          className
        )}
      >
        {children}
      </div>
    </>
  )
}
