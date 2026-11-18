import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Pointer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { COACH_EVENT, coachSeen, rememberCoach } from '@/lib/coach'
import { hapticTick } from '@/lib/haptics'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'

export interface CoachStep {
  /** The element to show, marked with data-coach="this name" on the page. */
  target: string
  title: string
  text: string
  /** The finger that shows the movement. */
  gesture?: 'tap' | 'drag'
  /** Where the finger goes inside the target, as fractions of its size (the centre by default). */
  gestureAt?: { x: number; y: number }
  /** Put the finger on another element instead, when one exists. */
  gestureOn?: string
  /** The customer can really use the highlighted element during this step. */
  interactive?: boolean
  /** Becomes true when the customer has done what the step asks; the guide then moves on by itself. */
  done?: boolean
  /** A tap inside the target moves the guide on. */
  advanceOnClick?: boolean
  /** Prepares the page for this step, such as opening the right tab. */
  onEnter?: () => void
}

interface CoachProps {
  /** One guide per screen; each opens by itself once. */
  id: string
  steps: CoachStep[]
  /** Off while something else holds the screen, such as the first-run introduction. */
  enabled?: boolean
  /** How long the screen settles before the guide opens. */
  delay?: number
  /** Opens by itself on the first visit (default); off = only the help button opens it. */
  auto?: boolean
}

interface Box { top: number; left: number; width: number; height: number; radius: number }

const PAD = 6
const GAP = 16
const EDGE = 16
const MISSING_MS = 1500
const OTHER_LAYERS = '[role="dialog"]:not([data-coach-bubble]),[role="alertdialog"]'

/** The first element with this name that can actually be seen: a page may mark one for phones and one for large screens. */
function findTarget(name: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-coach="${name}"]`)) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return el
  }
  return null
}

function measure(el: HTMLElement): Box {
  const r = el.getBoundingClientRect()
  const declared = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 12
  return {
    top: Math.round(r.top - PAD),
    left: Math.round(r.left - PAD),
    width: Math.round(r.width + PAD * 2),
    height: Math.round(r.height + PAD * 2),
    radius: Math.min(declared + PAD, (Math.min(r.width, r.height) + PAD * 2) / 2),
  }
}

/**
 * Teaches a screen on the screen itself. Everything dims except the real element, a finger shows the movement, and on an
 * interactive step the customer does it for real on that element: doing it moves the guide on. The spotlight follows its
 * target through scrolling and layout changes, steps aside while a sheet is open, and can always be skipped.
 */
export function Coach({ id, steps, enabled = true, delay = 700, auto = true }: CoachProps) {
  const [index, setIndex] = useState<number | null>(null)
  const [box, setBox] = useState<Box | null>(null)
  const [paused, setPaused] = useState(false)
  const [bubbleHeight, setBubbleHeight] = useState(0)
  const [fingerAt, setFingerAt] = useState<{ x: number; y: number } | null>(null)
  const hasBox = box !== null
  const bubble = useRef<HTMLDivElement>(null)
  const primary = useRef<HTMLButtonElement>(null)
  const latestSteps = useRef(steps)
  const missingSince = useRef<number | null>(null)
  const wasDone = useRef(false)

  const step = index === null ? undefined : steps[index]
  const count = steps.length
  const last = index !== null && index === count - 1

  useEffect(() => { latestSteps.current = steps }, [steps])

  const close = useCallback(() => {
    setIndex(null)
    setBox(null)
  }, [])

  const advance = useCallback(() => {
    setIndex((i) => {
      if (i === null) return null
      if (i + 1 >= latestSteps.current.length) {
        setBox(null)
        return null
      }
      return i + 1
    })
  }, [])

  // opens by itself on the first visit, and whenever the help button asks
  useEffect(() => {
    if (!enabled || !auto || coachSeen(id)) return
    const timer = window.setTimeout(() => {
      rememberCoach(id)
      setIndex(0)
    }, delay)
    return () => window.clearTimeout(timer)
  }, [enabled, auto, id, delay])

  useEffect(() => {
    if (!enabled) return
    const replay = () => {
      rememberCoach(id)
      setIndex(0)
    }
    window.addEventListener(COACH_EVENT, replay)
    return () => window.removeEventListener(COACH_EVENT, replay)
  }, [enabled, id])

  // each step: prepare the page, bring the target into view, and take the keyboard unless the page itself should have it
  useEffect(() => {
    if (index === null) return
    const current = latestSteps.current[index]
    if (!current) return
    current.onEnter?.()
    missingSince.current = null
    wasDone.current = Boolean(current.done)
    const timer = window.setTimeout(() => {
      const el = findTarget(current.target)
      if (el) {
        const r = el.getBoundingClientRect()
        if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: 'center', behavior: 'instant' })
      }
      primary.current?.focus({ preventScroll: true })
    }, 60)
    return () => window.clearTimeout(timer)
  }, [index])

  // the spotlight stays on its target whatever moves; a target that never appears is passed over
  useEffect(() => {
    if (!step) return
    let frame = 0
    const follow = () => {
      setPaused(Boolean(document.querySelector(OTHER_LAYERS)))
      const el = findTarget(step.target)
      if (el) {
        missingSince.current = null
        const next = measure(el)
        setBox((b) => (b && b.top === next.top && b.left === next.left && b.width === next.width && b.height === next.height ? b : next))
        const on = step.gestureOn ? document.querySelector<HTMLElement>(step.gestureOn) : null
        const area = (on ?? el).getBoundingClientRect()
        const at = on ? { x: 0.5, y: 0.5 } : step.gestureAt ?? { x: 0.5, y: 0.5 }
        const point = { x: Math.round(area.left + area.width * at.x), y: Math.round(area.top + area.height * at.y) }
        setFingerAt((f) => (f && f.x === point.x && f.y === point.y ? f : point))
      } else {
        const now = performance.now()
        if (missingSince.current === null) missingSince.current = now
        else if (now - missingSince.current > MISSING_MS) {
          missingSince.current = null
          advance()
        }
      }
      frame = requestAnimationFrame(follow)
    }
    frame = requestAnimationFrame(follow)
    return () => cancelAnimationFrame(frame)
  }, [step, advance])

  // done what was asked: a moment to see the result, then on
  useEffect(() => {
    if (!step?.done || wasDone.current) return
    wasDone.current = true
    hapticTick()
    const timer = window.setTimeout(advance, 750)
    return () => window.clearTimeout(timer)
  }, [step?.done, advance])

  const stepIndex = index
  const target = step?.target
  const onClick = step?.advanceOnClick
  useEffect(() => {
    if (stepIndex === null || !onClick || !target) return
    let timer = 0
    const listen = (e: MouseEvent) => {
      const el = findTarget(target)
      if (el && e.target instanceof Node && el.contains(e.target)) timer = window.setTimeout(advance, 350)
    }
    document.addEventListener('click', listen, true)
    return () => {
      document.removeEventListener('click', listen, true)
      window.clearTimeout(timer)
    }
  }, [stepIndex, onClick, target, advance])

  useEffect(() => {
    if (index === null) return
    const keys = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [index, close])

  useLayoutEffect(() => {
    const el = bubble.current
    if (!el) return
    const ro = new ResizeObserver(() => setBubbleHeight(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [index, paused, hasBox])

  if (index === null || !step || !box || paused) return null

  // beside the target where there is room; over its lower part when the target fills the screen
  const screenH = window.innerHeight
  const below = screenH - (box.top + box.height)
  // until the bubble has been measured, its usual height keeps it from opening on the wrong side and jumping
  const height = bubbleHeight || 176
  const fitsBelow = below >= height + GAP + EDGE
  const fitsAbove = box.top >= height + GAP + EDGE
  const side: 'below' | 'above' | 'inside' = fitsBelow ? 'below' : fitsAbove ? 'above' : 'inside'
  const top = side === 'below' ? box.top + box.height + GAP : side === 'above' ? box.top - height - GAP : Math.max(EDGE, screenH - height - EDGE)
  const screenW = window.innerWidth
  const width = Math.min(screenW - EDGE * 2, 384)
  const left = Math.min(screenW - width - EDGE, Math.max(EDGE, box.left + box.width / 2 - width / 2))
  const arrow = Math.min(width - 28, Math.max(28, box.left + box.width / 2 - left))

  // on a step that asks for something, everything but the opening stays out of reach; on the others the whole page does
  const x1 = box.left
  const y1 = box.top
  const x2 = box.left + box.width
  const y2 = box.top + box.height
  const cutout = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x1}px ${y1}px, ${x2}px ${y1}px, ${x2}px ${y2}px, ${x1}px ${y2}px, ${x1}px ${y1}px)`

  const nudge = () => {
    bubble.current?.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 260, easing: 'ease-out' })
  }

  return createPortal(
    <div dir="rtl" lang="fa" data-surface="customer" className="pointer-events-auto">
      <div onPointerDown={nudge} className="fixed inset-0 z-[65] touch-none" style={step.interactive ? { clipPath: cutout } : undefined} aria-hidden />

      <div
        aria-hidden
        className="coach-hole pointer-events-none fixed z-[65] transition-all duration-500 ease-[var(--ease-spring)] motion-reduce:transition-none"
        style={{ top: box.top, left: box.left, width: box.width, height: box.height, borderRadius: box.radius }}
      />

      {step.gesture && fingerAt && (
        <div key={`${index}-${step.gesture}`} aria-hidden className="pointer-events-none fixed z-[66]" style={{ top: fingerAt.y, left: fingerAt.x }}>
          <span className={cn('coach-finger block', step.gesture === 'drag' ? 'coach-finger-drag' : 'coach-finger-tap')}>
            <span className="coach-ripple" />
            <Pointer className="size-9 fill-surface text-ink drop-shadow-[0_4px_8px_rgba(0,0,0,0.45)]" strokeWidth={1.5} />
          </span>
        </div>
      )}

      <div
        ref={bubble}
        role="dialog"
        data-coach-bubble
        aria-label="راهنمای این صفحه"
        className="fixed z-[67] flex flex-col gap-3 rounded-3xl bg-surface p-4 shadow-overlay transition-[top] duration-500 ease-[var(--ease-spring)] motion-reduce:transition-none"
        style={{ top, left, width }}
      >
        {side !== 'inside' && (
          <span aria-hidden className={cn('absolute size-4 -translate-x-1/2 rotate-45 rounded-[3px] bg-surface', side === 'below' ? '-top-1.5' : '-bottom-1.5')} style={{ left: arrow }} />
        )}
        <div key={index} className="rise-in flex flex-col gap-1" aria-live="polite">
          <p className="text-caption font-semibold text-brass-ink">مرحلهٔ {toFa(index + 1)} از {toFa(count)}</p>
          <h2 className="text-body-lg font-bold leading-snug">{step.title}</h2>
          <p className="text-label leading-relaxed text-text-secondary">{step.text}</p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1" aria-hidden>
            {steps.map((s, i) => (
              <span key={`${s.target}-${i}`} className={cn('h-1.5 rounded-full transition-all duration-500 ease-[var(--ease-spring)]', i === index ? 'w-5 bg-brand-green' : 'w-1.5 bg-olive-200')} />
            ))}
          </div>
          <div className="flex items-center gap-1">
            {!last && <Button type="button" variant="ghost" size="sm" onClick={close}>رد کردن</Button>}
            <Button ref={primary} type="button" size="sm" variant={step.interactive && !last ? 'secondary' : 'default'} onClick={advance}>{last ? 'متوجه شدم' : 'بعدی'}</Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
