import { useEffect, useRef } from 'react'
import type { PointerEvent } from 'react'
import { X } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { createSpring, createVelocityTracker, projectMomentum, rubberband } from '@/lib/spring'
import type { Spring } from '@/lib/spring'

interface PhotoViewerProps {
  open: boolean
  onClose: () => void
  src: string
  alt?: string
  title: string
}

/**
 * The picture on its own, on black, the way a phone's photo app shows it. It follows the finger downward and the black
 * fades with it; let go with enough speed or distance and it leaves, otherwise it settles back. Two fingers zoom it natively.
 */
export function PhotoViewer({ open, onClose, src, alt = '', title }: PhotoViewerProps) {
  const image = useRef<HTMLImageElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  const spring = useRef<Spring | null>(null)
  const velocity = useRef(createVelocityTracker())
  const drag = useRef<{ id: number; y: number; from: number } | null>(null)

  useEffect(() => {
    if (!open) return
    spring.current = createSpring(0, (y) => {
      if (image.current) image.current.style.transform = `translate3d(0, ${y}px, 0) scale(${1 - Math.min(Math.abs(y) / 2400, 0.12)})`
      if (backdrop.current) backdrop.current.style.opacity = String(1 - Math.min(Math.abs(y) / 420, 0.75))
    })
    return () => spring.current?.stop()
  }, [open])

  const down = (e: PointerEvent<HTMLImageElement>) => {
    if (!e.isPrimary) return
    drag.current = { id: e.pointerId, y: e.clientY, from: spring.current?.value ?? 0 }
    velocity.current.reset()
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent<HTMLImageElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dy = d.from + e.clientY - d.y
    velocity.current.add(e.clientY)
    spring.current?.set(dy < 0 ? rubberband(dy, window.innerHeight) : dy)
  }
  const up = (e: PointerEvent<HTMLImageElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    const v = velocity.current.get()
    const y = spring.current?.value ?? 0
    if (y + projectMomentum(v) > window.innerHeight * 0.3) {
      spring.current?.to(window.innerHeight, { velocity: v, response: 0.3, onRest: onClose })
    } else {
      spring.current?.to(0, { velocity: v, response: 0.35 })
    }
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay ref={backdrop} className="fixed inset-0 z-[70] bg-black data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content aria-describedby={undefined} dir="rtl" className="fixed inset-0 z-[70] flex items-center justify-center outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 motion-reduce:animate-none" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
          <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
          <img
            ref={image}
            src={src}
            alt={alt}
            draggable={false}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className="max-h-dvh max-w-full cursor-grab touch-pinch-zoom select-none object-contain will-change-transform active:cursor-grabbing"
          />
          <DialogPrimitive.Close aria-label="بستن" className="press absolute end-4 top-[max(1rem,env(safe-area-inset-top))] flex size-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xl">
            <X className="size-5" aria-hidden />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
