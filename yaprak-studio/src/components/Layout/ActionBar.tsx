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
 * The step's one main action in the thumb zone. On a phone it floats with no bar around it: the page fades out beneath it
 * only where the two overlap. A floating pill on tablets and small laptops, inline on desktop. While it is fixed it
 * publishes its height, so the end of the page can always scroll clear of it.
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
        'flow-dock pointer-events-none fixed inset-x-0 bottom-[var(--bottom-nav-h)] z-40 flex flex-col gap-2 bg-gradient-to-t from-canvas from-55% to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-8 *:pointer-events-auto',
        // tablet and small laptops: a floating glass pill in the middle
        'md:inset-x-0 md:bottom-6 md:mx-auto md:w-fit md:min-w-[22rem] md:max-w-[min(36rem,calc(100vw-3rem))] md:rounded-full md:bg-none md:p-2 md:chrome-glass md:[&_p]:px-2',
        'xl:static xl:z-auto xl:mx-0 xl:w-auto xl:min-w-0 xl:max-w-none xl:rounded-none xl:bg-none xl:p-0 xl:shadow-none xl:[backdrop-filter:none] xl:[background-color:transparent]',
        className
      )}
    >
      {children}
    </div>
  )
}
