import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, RefObject } from 'react'
import { Hand, RotateCcw, RotateCw } from 'lucide-react'
import { ProductImage } from '@/components/Common/ProductImage'
import { hapticLand, hapticTick } from '@/lib/haptics'
import { createSpring, createVelocityTracker, rubberband } from '@/lib/spring'
import type { Spring } from '@/lib/spring'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'

export interface Spot { x: number; y: number; turn?: number }

interface SpotLayerProps {
  /** The photo underneath: spots are places in the picture itself, whatever part of it the frame shows. */
  image: RefObject<HTMLImageElement | null>
  spot?: Spot
  onChange: (spot: Spot) => void
  pieceName: string
  pieceImage?: string
  hint?: string
  className?: string
  /** Where the hint sits, when something covers the bottom of the frame. */
  hintClassName?: string
}

const KEY_STEP = 0.03
const TURN_STEP = 90
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
const wrapDeg = (d: number) => ((d % 360) + 360) % 360

/** Human-readable Persian label for the 8 discrete directions. */
const TURN_LABELS: Record<string, string> = {
  N: 'پشت به دوربین',
  NE: 'مورب راست-دور',
  E: 'رو به راست',
  SE: 'مورب راست-نزدیک',
  S: 'رو به دوربین',
  SW: 'مورب چپ-نزدیک',
  W: 'رو به چپ',
  NW: 'مورب چپ-دور',
}
function compassKey(deg: number): string {
  const d = wrapDeg(deg)
  if (d >= 337.5 || d < 22.5) return 'N'
  if (d < 67.5) return 'NE'
  if (d < 112.5) return 'E'
  if (d < 157.5) return 'SE'
  if (d < 202.5) return 'S'
  if (d < 247.5) return 'SW'
  if (d < 292.5) return 'W'
  return 'NW'
}

/** The part of the frame the picture covers with object-fit: cover (or all of it, when the frame already has its shape). */
function pictureBox(frame: DOMRect, img: HTMLImageElement | null) {
  const nw = img?.naturalWidth || frame.width
  const nh = img?.naturalHeight || frame.height
  const scale = Math.max(frame.width / nw, frame.height / nh)
  const w = nw * scale
  const h = nh * scale
  return { x: (frame.width - w) / 2, y: (frame.height - h) / 2, w, h }
}

/**
 * Lays over a room photo: a tap on the floor sets the piece down there, and the pin can be picked up and carried with the
 * finger. It follows 1:1 from where it was grabbed, resists past the edge of what can be seen, lands on a spring keeping
 * the finger's speed, and can be caught again while it is still moving. Arrow keys move it for those who do not tap.
 *
 * When a spot is set, two rotation buttons appear below the pin: each rotates the piece 90° clockwise or counterclockwise.
 * A red arrow drawn from the pin shows the direction the front of the piece faces.
 */
export function SpotLayer({ image, spot, onChange, pieceName, pieceImage, hint = 'جای مبل را روی عکس بزنید', className, hintClassName }: SpotLayerProps) {
  const frame = useRef<HTMLDivElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const pos = useRef({ x: 0, y: 0 })
  const tracker = useRef({ x: createVelocityTracker(), y: createVelocityTracker() })
  const drag = useRef<{ id: number; dx: number; dy: number; px: number; py: number; moved: boolean } | null>(null)
  const latest = useRef(spot)
  const [dragging, setDragging] = useState(false)

  const [springs] = useState<{ x: Spring; y: Spring }>(() => {
    const paint = () => { if (pin.current) pin.current.style.transform = `translate3d(${pos.current.x}px, ${pos.current.y}px, 0)` }
    return {
      x: createSpring(0, (v) => { pos.current.x = v; paint() }),
      y: createSpring(0, (v) => { pos.current.y = v; paint() }),
    }
  })

  // from the place in the picture to the place on the screen: on load, and whenever the frame changes shape
  const place = useCallback(() => {
    const f = frame.current?.getBoundingClientRect()
    const s = latest.current
    if (!f || !s || drag.current) return
    const b = pictureBox(f, image.current)
    springs.x.set(b.x + s.x * b.w)
    springs.y.set(b.y + s.y * b.h)
  }, [image, springs])

  useEffect(() => { latest.current = spot }, [spot])

  useEffect(() => {
    const el = frame.current
    const img = image.current
    if (!el) return
    const ro = new ResizeObserver(place)
    ro.observe(el)
    img?.addEventListener('load', place)
    return () => { ro.disconnect(); img?.removeEventListener('load', place) }
  }, [image, place])

  useEffect(() => () => { springs.x.stop(); springs.y.stop() }, [springs])

  const commit = (x: number, y: number) => {
    const f = frame.current?.getBoundingClientRect()
    if (!f) return
    const b = pictureBox(f, image.current)
    // keep the existing turn when dragging to a new position
    onChange({ x: clamp((x - b.x) / b.w, 0, 1), y: clamp((y - b.y) / b.h, 0, 1), turn: spot?.turn })
  }

  const rotateCW = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!spot) return
    hapticTick()
    onChange({ ...spot, turn: wrapDeg((spot.turn ?? 0) + TURN_STEP) })
  }
  const rotateCCW = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!spot) return
    hapticTick()
    onChange({ ...spot, turn: wrapDeg((spot.turn ?? 0) - TURN_STEP) })
  }

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || !frame.current) return
    const f = frame.current.getBoundingClientRect()
    const px = e.clientX - f.left
    const py = e.clientY - f.top
    // near the pin it is picked up where it was touched; anywhere else it comes to the finger
    const near = spot && Math.hypot(px - pos.current.x, py - pos.current.y + 24) < 56
    drag.current = { id: e.pointerId, dx: near ? pos.current.x - px : 0, dy: near ? pos.current.y - py : 0, px, py, moved: false }
    tracker.current.x.reset()
    tracker.current.y.reset()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    if (near) {
      springs.x.stop()
      springs.y.stop()
    } else if (!spot) {
      springs.x.set(px)
      springs.y.set(py)
      commit(px, py)
    } else {
      springs.x.to(px, { response: 0.32 })
      springs.y.to(py, { response: 0.32 })
    }
  }

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || !frame.current) return
    const f = frame.current.getBoundingClientRect()
    const px = e.clientX - f.left
    const py = e.clientY - f.top
    if (!d.moved && Math.hypot(px - d.px, py - d.py) < 4) return
    d.moved = true
    const b = pictureBox(f, image.current)
    const minX = Math.max(0, b.x)
    const maxX = Math.min(f.width, b.x + b.w)
    const minY = Math.max(0, b.y)
    const maxY = Math.min(f.height, b.y + b.h)
    const soft = (v: number, a: number, z: number, size: number) => (v < a ? a + rubberband(v - a, size) : v > z ? z + rubberband(v - z, size) : v)
    const x = soft(px + d.dx, minX, maxX, f.width)
    const y = soft(py + d.dy, minY, maxY, f.height)
    tracker.current.x.add(x)
    tracker.current.y.add(y)
    springs.x.set(x)
    springs.y.set(y)
  }

  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || !frame.current) return
    drag.current = null
    setDragging(false)
    const f = frame.current.getBoundingClientRect()
    const b = pictureBox(f, image.current)
    const target = d.moved
      ? { x: clamp(pos.current.x, Math.max(0, b.x), Math.min(f.width, b.x + b.w)), y: clamp(pos.current.y, Math.max(0, b.y), Math.min(f.height, b.y + b.h)) }
      : { x: d.px + d.dx, y: d.py + d.dy }
    // the piece lands with the speed it was carried; a thrown one overshoots a little, as a real thing would
    const vx = tracker.current.x.get()
    const vy = tracker.current.y.get()
    const thrown = Math.hypot(vx, vy) > 400
    springs.x.to(target.x, { velocity: vx, response: 0.34, damping: thrown ? 0.8 : 1 })
    springs.y.to(target.y, { velocity: vy, response: 0.34, damping: thrown ? 0.8 : 1 })
    commit(target.x, target.y)
    hapticLand()
  }

  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    // R = rotate clockwise, Shift+R = counterclockwise
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault()
      if (!spot) return
      const delta = e.shiftKey ? -TURN_STEP : TURN_STEP
      onChange({ ...spot, turn: wrapDeg((spot.turn ?? 0) + delta) })
      return
    }
    const moves: Record<string, [number, number]> = { ArrowLeft: [-KEY_STEP, 0], ArrowRight: [KEY_STEP, 0], ArrowUp: [0, -KEY_STEP], ArrowDown: [0, KEY_STEP] }
    const m = moves[e.key]
    if (!m || !frame.current) return
    e.preventDefault()
    const from = spot ?? { x: 0.5, y: 0.7 }
    const next = { x: clamp(from.x + m[0], 0, 1), y: clamp(from.y + m[1], 0, 1), turn: spot?.turn }
    const f = frame.current.getBoundingClientRect()
    const b = pictureBox(f, image.current)
    springs.x.to(b.x + next.x * b.w)
    springs.y.to(b.y + next.y * b.h)
    onChange(next)
  }

  // direction arrow SVG: points from the pin in the direction of `turn`
  const turnDeg = spot?.turn
  const arrowSvg = turnDeg !== undefined && (
    <svg
      className="pointer-events-none absolute size-16"
      style={{ left: 0, bottom: 0, transform: `translate(-50%, 50%) rotate(${turnDeg}deg)`, transformOrigin: '50% 0%' }}
      viewBox="0 0 32 48"
      aria-hidden
    >
      {/* shaft */}
      <line x1="16" y1="0" x2="16" y2="-32" stroke="white" strokeWidth="5" strokeLinecap="round" />
      <line x1="16" y1="0" x2="16" y2="-32" stroke="#FF2D55" strokeWidth="3" strokeLinecap="round" />
      {/* arrowhead */}
      <polygon points="16,-36 10,-26 22,-26" fill="#FF2D55" stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )

  // direction label for accessibility
  const turnLabel = turnDeg !== undefined ? TURN_LABELS[compassKey(turnDeg)] : undefined

  return (
    <div
      ref={frame}
      role="slider"
      tabIndex={0}
      aria-label={`جای ${pieceName} روی عکس`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={spot ? Math.round(spot.x * 100) : 50}
      aria-valuetext={spot ? `${toFa(Math.round(spot.x * 100))}٪ از چپ، ${toFa(Math.round(spot.y * 100))}٪ از بالا${turnLabel ? `، جهت: ${turnLabel}` : ''}` : 'هنوز انتخاب نشده'}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={keys}
      className={cn('absolute inset-0 cursor-crosshair touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brass', className)}
    >
      {/* a place in the picture, so physical left and top on purpose */}
      <div ref={pin} className={cn('pointer-events-none absolute left-0 top-0 will-change-transform', !spot && 'invisible')}>
        {/* the piece hangs above the point on the floor where it will stand */}
        <div data-carried={dragging} className="absolute bottom-0 left-0 flex w-max origin-bottom -translate-x-1/2 flex-col items-center transition-transform duration-300 ease-[var(--ease-bounce)] data-[carried=true]:-translate-y-2 data-[carried=true]:scale-110 motion-reduce:transition-none">
          <span className="flex max-w-48 items-center gap-2 rounded-full bg-surface py-1 pe-3 ps-1 shadow-floating">
            <span className="bg-stage flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full"><ProductImage src={pieceImage} alt="" className="size-full object-contain mix-blend-multiply" /></span>
            <span className="truncate text-caption font-bold text-text-primary">{pieceName}</span>
          </span>
          <span className="h-3 w-0.5 bg-surface shadow-sm" />
          {/* direction arrow drawn from the pin */}
          <span className="relative">
            {arrowSvg}
            <span data-spot-pin className="ring-pulse relative block size-3.5 rounded-full border-2 border-surface bg-brass shadow-sm" />
          </span>
        </div>
        {/* rotation controls: appear below the pin when a spot is set */}
        {spot && !dragging && (
          <div className="pointer-events-auto absolute left-1/2 top-full mt-2 flex -translate-x-1/2 items-center gap-1">
            <button
              type="button"
              onClick={rotateCCW}
              aria-label="چرخش ۹۰° پادساعتگرد"
              className="press flex size-8 cursor-pointer items-center justify-center rounded-full bg-surface/90 shadow-floating backdrop-blur-sm transition-transform hover:scale-110 active:scale-95"
            >
              <RotateCcw className="size-4 text-text-primary" />
            </button>
            {turnDeg !== undefined && (
              <span className="whitespace-nowrap rounded-full bg-surface/90 px-2 py-0.5 text-[10px] font-bold tabular-nums text-text-muted shadow-floating backdrop-blur-sm">
                {toFa(Math.round(turnDeg))}°
              </span>
            )}
            <button
              type="button"
              onClick={rotateCW}
              aria-label="چرخش ۹۰° ساعتگرد"
              className="press flex size-8 cursor-pointer items-center justify-center rounded-full bg-surface/90 shadow-floating backdrop-blur-sm transition-transform hover:scale-110 active:scale-95"
            >
              <RotateCw className="size-4 text-text-primary" />
            </button>
          </div>
        )}
      </div>
      {!spot && (
        <span key={pieceName} className={cn('glass-dark rise-in pointer-events-none absolute inset-x-0 bottom-4 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-full py-1.5 pe-4 ps-1.5 text-caption font-semibold text-white', hintClassName)}>
          <span className="bg-stage flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full">
            {pieceImage ? <ProductImage src={pieceImage} alt="" className="size-full object-contain mix-blend-multiply" /> : <Hand className="size-4 text-text-primary" aria-hidden />}
          </span>
          <span className="truncate">{hint}</span>
        </span>
      )}
    </div>
  )
}
