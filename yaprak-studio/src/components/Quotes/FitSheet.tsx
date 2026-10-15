import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

/**
 * Shows the A5 sheet at its real proportions on any screen: when the space is narrower than the paper, the whole sheet is
 * scaled down instead of squeezing the table, so the layout is the one that will be printed.
 */
export function FitSheet({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ scale: 1, height: 0 })

  useLayoutEffect(() => {
    const o = outer.current
    const i = inner.current
    if (!o || !i) return
    const measure = () => {
      const scale = Math.min(1, o.clientWidth / Math.max(1, i.offsetWidth))
      setFit((f) => (Math.abs(f.scale - scale) < 0.005 && Math.abs(f.height - i.offsetHeight * scale) < 1 ? f : { scale, height: i.offsetHeight * scale }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(o)
    ro.observe(i)
    return () => ro.disconnect()
  }, [])

  return (
    <div ref={outer} className="flex w-full items-start justify-center overflow-hidden" style={fit.height ? { height: fit.height } : undefined}>
      <div ref={inner} className="w-max shrink-0 origin-top" style={{ transform: `scale(${fit.scale})` }}>
        {children}
      </div>
    </div>
  )
}
