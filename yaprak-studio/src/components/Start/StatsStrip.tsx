import { useEffect, useRef, useState } from 'react'
import { toFa } from '@/utils/format'

const STATS = [
  { value: 67, label: 'پارچهٔ واقعی' },
  { value: 16, label: 'مدل مبل' },
  { value: 10, label: 'کلکسیون' },
  { value: 2, label: 'شعبه در تهران' },
]

function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [n, setN] = useState(to)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setN(0)
    let raf = 0
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      const t0 = performance.now()
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / 1100)
        setN(Math.round(to * (1 - Math.pow(1 - p, 3))))
        if (p < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }, { threshold: 0.6 })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [to])

  return <span ref={ref}>{toFa(n)}</span>
}

/** Four quiet numbers about the gallery. */
export function StatsStrip() {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-border-soft bg-border-soft sm:grid-cols-4">
      {STATS.map((s) => (
        <div key={s.label} className="flex flex-col items-center gap-1 bg-surface px-4 py-6 text-center">
          <dt className="order-2 text-caption text-text-muted">{s.label}</dt>
          <dd className="order-1 text-[32px] font-extrabold leading-none tracking-tight text-brand-green"><CountUp to={s.value} /></dd>
        </div>
      ))}
    </dl>
  )
}
