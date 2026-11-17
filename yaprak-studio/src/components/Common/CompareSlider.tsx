import { useCallback, useRef, useState } from 'react'
import type { HTMLAttributes, KeyboardEvent, PointerEvent } from 'react'
import { ChevronsLeftRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'

interface CompareSliderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  before: string
  after: string
  beforeAlt?: string
  afterAlt?: string
  initial?: number
  /** Pills in the top corners: before on the left, after on the right. */
  beforeLabel?: string
  afterLabel?: string
  /** Where the pills sit, when something floats over the top of the picture. */
  labelClassName?: string
  /** `contain` shows the whole picture, never cropped (the frame already has the picture's own shape). */
  fit?: 'cover' | 'contain'
}

/**
 * Before/after comparison: drag (mouse, touch or pen) or use the arrow keys.
 * "Before" is on the physical left and "after" on the right regardless of text direction, like the labels around it.
 */
export function CompareSlider({ before, after, beforeAlt = 'عکس اصلی اتاق', afterAlt = 'اتاق با مبل جدید', initial = 50, beforeLabel, afterLabel, labelClassName = 'top-3', fit = 'cover', className, ...rest }: CompareSliderProps) {
  const root = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState(initial)
  const dragging = useRef(false)

  const setFromX = useCallback((clientX: number) => {
    const box = root.current?.getBoundingClientRect()
    if (!box || box.width === 0) return
    setPos(Math.min(100, Math.max(0, ((clientX - box.left) / box.width) * 100)))
  }, [])

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    setFromX(e.clientX)
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => { if (dragging.current) setFromX(e.clientX) }
  const stop = () => { dragging.current = false }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 15 : 5
    if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - step))
    else if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + step))
    else if (e.key === 'Home') setPos(0)
    else if (e.key === 'End') setPos(100)
    else return
    e.preventDefault()
  }

  return (
    <div
      ref={root}
      dir="ltr"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      className={cn('relative aspect-[4/3] w-full cursor-ew-resize touch-pan-y select-none overflow-hidden', className)}
      {...rest}
    >
      <img src={after} alt={afterAlt} draggable={false} className={cn('absolute inset-0 size-full', fit === 'contain' ? 'object-contain' : 'object-cover')} />
      <img src={before} alt={beforeAlt} draggable={false} className={cn('absolute inset-0 size-full', fit === 'contain' ? 'object-contain' : 'object-cover')} style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
      {beforeLabel && <span className={cn('pointer-events-none absolute left-3 rounded-full bg-white/90 px-3 py-1 text-caption font-bold text-text-primary shadow-sm backdrop-blur', labelClassName)}>{beforeLabel}</span>}
      {afterLabel && <span className={cn('pointer-events-none absolute right-3 rounded-full bg-brand-green px-3 py-1 text-caption font-bold text-white shadow-sm', labelClassName)}>{afterLabel}</span>}
      <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_16px_rgba(0,0,0,0.25)]" style={{ left: `${pos}%` }} aria-hidden />
      <div
        role="slider"
        tabIndex={0}
        aria-label="مقایسهٔ قبل و بعد"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pos)}
        aria-valuetext={`${toFa(Math.round(pos))} درصد عکس اصلی`}
        onKeyDown={onKeyDown}
        className="absolute top-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-text-primary shadow-md outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
        style={{ left: `${pos}%` }}
      >
        <ChevronsLeftRight className="size-5" aria-hidden />
      </div>
    </div>
  )
}
