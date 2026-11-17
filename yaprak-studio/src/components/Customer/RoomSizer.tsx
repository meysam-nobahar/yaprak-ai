import { useId, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { Lightbulb, Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { hapticTick } from '@/lib/haptics'
import { parseNumber, toFa } from '@/utils/format'

import { comfortableSofa } from '@/lib/roomFit'
import type { RoomSize } from '@/lib/roomFit'

export type { RoomSize }

const PRESETS: { label: string; size: RoomSize }[] = [
  { label: 'کوچک', size: { length: 4, width: 3 } },
  { label: 'متوسط', size: { length: 5, width: 4 } },
  { label: 'بزرگ', size: { length: 6, width: 5 } },
]

const STEP = 0.5
const MIN = 1.5
const MAX = 20
/** The size the plan draws, dashed, before anything is known. */
const GHOST: RoomSize = { length: 5, width: 4 }
/** The drawing's side: a little smaller on the narrowest phones, so the numbers beside it keep their room. */
const planSize = () => (typeof window !== 'undefined' && window.innerWidth < 360 ? 124 : 164)
const SOFA_DEPTH_M = 0.9

const round = (n: number) => Math.round(n * 10) / 10
const snap = (n: number) => Math.min(MAX, Math.max(MIN, Math.round(n / STEP) * STEP))

/** A number with − and + either side, typed or tapped. */
function Side({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const id = useId()
  const [text, setText] = useState<string | null>(null)
  const set = (v: number) => onChange(round(Math.min(MAX, Math.max(0, v))))
  const step = 'press flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface-soft text-text-primary hover:bg-accent disabled:cursor-default disabled:opacity-40'
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-caption font-semibold text-text-secondary">{label}</label>
      <div className="flex max-w-48 items-center gap-1">
        <button type="button" aria-label={`${label} کمتر`} onClick={() => { hapticTick(); set(value - STEP) }} disabled={value <= MIN} className={step}>
          <Minus className="size-4" strokeWidth={1.75} aria-hidden />
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            placeholder="۰"
            value={text ?? (value ? toFa(value) : '')}
            // digits turn Persian as they are typed, so the field never shows two kinds of numbers
            onChange={(e) => { const t = toFa(e.target.value.replace(/[^\d٠-٩۰-۹.,٫]/g, '')); setText(t); set(parseNumber(t)) }}
            onBlur={() => setText(null)}
            className="h-10 w-full bg-transparent text-center text-h3 font-bold tabular-nums outline-none placeholder:text-text-muted"
          />
        </div>
        <button type="button" aria-label={`${label} بیشتر`} onClick={() => { hapticTick(); set((value || MIN) + STEP) }} className={step}>
          <Plus className="size-4" strokeWidth={1.75} aria-hidden />
        </button>
      </div>
    </div>
  )
}

/**
 * The room from above, to scale, with the sofa that suits it along one wall. It answers every number at once, and its
 * corner can be taken with a finger and pulled: the two sides follow, half a metre at a time, with a tick at each one.
 */
function FloorPlan({ value, onChange }: { value: RoomSize; onChange: (v: RoomSize) => void }) {
  const known = value.length > 0 && value.width > 0
  const shown = known ? value : GHOST
  /** The scale while a finger is on the corner; null otherwise. */
  const [held, setHeld] = useState<number | null>(null)
  const [plan] = useState(planSize)
  const drag = useRef<{ id: number; x: number; y: number; from: RoomSize; scale: number } | null>(null)

  // the drawing holds still while the finger is on it, so a pull reads as a change of size and not of zoom
  const scale = held ?? (plan - 36) / Math.max(5.5, shown.width, shown.length)
  const sofa = comfortableSofa(shown)
  const label = (n: number) => (n > 0 ? `${toFa(n)} متر` : 'چند متر؟')

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: shown, scale }
    setHeld(scale)
    if (!known) onChange(shown)
  }
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    // the room grows from its centre, so the corner moves half of what a side gains; the corner is on the left of the drawing
    const next = { width: snap(d.from.width + (2 * (d.x - e.clientX)) / d.scale), length: snap(d.from.length + (2 * (d.y - e.clientY)) / d.scale) }
    if (next.width !== value.width || next.length !== value.length) {
      hapticTick()
      onChange(next)
    }
  }
  const up = () => {
    drag.current = null
    setHeld(null)
  }

  const motion = held !== null ? '' : 'transition-all duration-500 ease-[var(--ease-spring)] motion-reduce:transition-none'

  return (
    <div data-coach="room-plan" className="bg-linen-gradient relative flex shrink-0 items-center justify-center overflow-hidden rounded-2xl" style={{ width: plan, height: plan }}>
      {/* a drawing of physical space, so physical sides on purpose */}
      <div
        className={cn('relative rounded-md border-2 bg-surface/90', known ? 'border-brand-ink shadow-raised' : 'border-dashed border-text-muted', motion)}
        style={{ width: shown.width * scale, height: shown.length * scale }}
      >
        <div
          aria-hidden
          className={cn('bg-brand-gradient absolute bottom-1 left-1/2 -translate-x-1/2 rounded-[3px] opacity-90', !known && 'opacity-30', motion)}
          style={{ width: Math.min(sofa, shown.width - 0.2) * scale, height: SOFA_DEPTH_M * scale }}
        />
        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-surface px-1.5 text-micro font-bold leading-5 shadow-raised">{label(value.width)}</span>
        <span className="absolute -right-1 top-1/2 -translate-y-1/2 translate-x-1/3 whitespace-nowrap rounded-full bg-surface px-1.5 text-micro font-bold leading-5 shadow-raised">{label(value.length)}</span>
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          className="absolute -left-3.5 -top-3.5 size-7 cursor-nwse-resize touch-none rounded-full border-2 border-surface bg-brass shadow-floating transition-transform duration-300 ease-[var(--ease-bounce)] before:absolute before:-inset-2 before:content-[''] active:scale-125"
        />
      </div>
    </div>
  )
}

/** The one question that matters before choosing a sofa: how big the room is. */
export function RoomSizer({ value, onChange }: { value: RoomSize; onChange: (v: RoomSize) => void; photoUrl?: string }) {
  const ok = value.length > 0 && value.width > 0
  const sofa = ok ? comfortableSofa(value) : 0
  const area = ok ? round(value.length * value.width) : 0
  return (
    <div className="flex flex-col gap-3">
      {/* most people know the feel of their room before its numbers */}
      <div data-coach="room-presets" className="grid grid-cols-3 gap-2">
        {PRESETS.map((p) => {
          const on = p.size.length === value.length && p.size.width === value.width
          return (
            <button
              key={p.label}
              type="button"
              aria-pressed={on}
              onClick={() => { hapticTick(); onChange(p.size) }}
              className={cn('press flex h-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border text-label font-bold', on ? 'border-transparent bg-brand-green text-white shadow-brand' : 'border-border-soft bg-surface text-text-primary hover:border-border-default')}
            >
              {p.label}
              <span className={cn('text-caption font-semibold tabular-nums', on ? 'text-white/80' : 'text-text-muted')}>{toFa(p.size.length)}×{toFa(p.size.width)} متر</span>
            </button>
          )
        })}
      </div>

      <div className="flex items-center gap-3 rounded-3xl border border-border-soft bg-surface p-2 pe-3 shadow-raised">
        <FloorPlan value={value} onChange={onChange} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Side label="عرض اتاق (متر)" value={value.width} onChange={(width) => onChange({ ...value, width })} />
          <Side label="طول اتاق (متر)" value={value.length} onChange={(length) => onChange({ ...value, length })} />
        </div>
      </div>

      <p className="flex items-start gap-2.5 px-1 text-label leading-relaxed text-text-secondary" aria-live="polite">
        <Lightbulb className="mt-0.5 size-4 shrink-0 text-brass" strokeWidth={1.75} aria-hidden />
        <span>
          {ok ? (
            <>حدود <b className="font-bold text-text-primary">{toFa(area)} متر مربع</b>؛ مبلی تا حدود <b className="font-bold text-brand-ink">{toFa(sofa)} متر</b> راحت کنار دیوار جا می‌شود.</>
          ) : (
            'از گوشه تا گوشهٔ اتاق را اندازه بگیرید. تقریبی هم کافی است.'
          )}
        </span>
      </p>
    </div>
  )
}
