import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Fades and lifts its children in once, when they first scroll into view. Shows at once without IntersectionObserver or with reduced motion. */
export function Reveal({ children, delay = 0, className, as: Tag = 'div' }: { children: ReactNode; delay?: number; className?: string; as?: 'div' | 'section' | 'li' }) {
  const ref = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined' || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches))

  useEffect(() => {
    const el = ref.current
    if (seen || !el) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 })
    io.observe(el)
    // never leave content hidden if the observer does not fire
    const t = window.setTimeout(() => setSeen(true), 4000)
    return () => { io.disconnect(); window.clearTimeout(t) }
  }, [seen])

  return (
    <Tag
      ref={ref as never}
      style={{ transitionDelay: seen ? `${delay}ms` : undefined }}
      className={cn('transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none', seen ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0', className)}
    >
      {children}
    </Tag>
  )
}
