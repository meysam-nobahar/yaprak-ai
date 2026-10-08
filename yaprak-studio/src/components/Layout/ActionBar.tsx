import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface ActionBarProps {
  children: ReactNode
  className?: string
  /** Keep the page's last content clear of the bar (default). Turn off for full-height layouts that already account for it. */
  spacer?: boolean
}

const VAR = '--action-bar-h'

/**
 * Sticks to the bottom of the viewport below xl (thumb zone), flows inline on desktop.
 * While it is fixed it publishes its own height as a CSS variable; the page shell turns that into bottom
 * padding, so the very end of the page can always scroll clear of the bar wherever the bar sits in the markup.
 */
export function ActionBar({ children, className, spacer = true }: ActionBarProps) {
  const bar = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = bar.current
    if (!el || !spacer) return
    const root = document.documentElement
    const update = () => root.style.setProperty(VAR, getComputedStyle(el).position === 'fixed' ? `${el.offsetHeight}px` : '0px')
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    window.addEventListener('resize', update)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', update)
      root.style.removeProperty(VAR)
    }
  }, [spacer])

  return (
    <div
      ref={bar}
      className={cn(
        // nearly opaque so nothing reads through it; a short fade above it softens the edge
        'fixed inset-x-0 bottom-[var(--bottom-nav-h)] z-40 flex flex-col gap-2 rounded-t-2xl border-t border-border-soft bg-surface/[0.97] px-4 pb-3 pt-3 shadow-[0_-8px_24px_rgba(25,28,24,0.08)] backdrop-blur-xl',
        'before:pointer-events-none before:absolute before:inset-x-0 before:-top-7 before:h-7 before:bg-gradient-to-t before:from-canvas/70 before:to-transparent before:content-[""]',
        'md:bottom-0 md:pb-safe xl:static xl:z-auto xl:rounded-none xl:border-0 xl:bg-transparent xl:p-0 xl:shadow-none xl:backdrop-blur-none xl:before:hidden',
        className
      )}
    >
      {children}
    </div>
  )
}
