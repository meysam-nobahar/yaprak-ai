import { useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Plus, RotateCcw, RotateCw, Trash2 } from 'lucide-react'
import { PlanShape } from '@/components/Catalog/ArrangementPlan'
import { Button } from '@/components/ui/button'
import { arrangementSize, corners, nextSlot, planBounds, planPieces } from '@/lib/modular'
import type { PlanPiece } from '@/lib/modular'
import { cn } from '@/lib/utils'
import type { ArrangementItem, Modular } from '@/types/models'
import { toFa } from '@/utils/format'

interface Props {
  modular: Modular
  items: ArrangementItem[]
  onChange: (items: ArrangementItem[]) => void
}

const SNAP = 12
const GRID = 50

type Box = { minX: number; maxX: number; minY: number; maxY: number }
const boxOf = (p: Pick<PlanPiece, 'x' | 'y' | 'rotation' | 'module'>): Box => {
  const c = corners(p)
  return { minX: Math.min(...c.map((q) => q[0])), maxX: Math.max(...c.map((q) => q[0])), minY: Math.min(...c.map((q) => q[1])), maxY: Math.max(...c.map((q) => q[1])) }
}

/** The smallest move (within SNAP cm) that lines an edge of `me` up with an edge of another piece, per axis. */
function snapOffset(me: Box, others: Box[]): { dx: number; dy: number } {
  let dx = 0
  let dy = 0
  let bx = SNAP + 1
  let by = SNAP + 1
  for (const o of others) {
    // only pieces that face each other on the other axis can touch
    const overlapY = me.minY < o.maxY + SNAP && me.maxY > o.minY - SNAP
    const overlapX = me.minX < o.maxX + SNAP && me.maxX > o.minX - SNAP
    if (overlapY) for (const d of [o.maxX - me.minX, o.minX - me.maxX, o.minX - me.minX, o.maxX - me.maxX]) if (Math.abs(d) < bx) { bx = Math.abs(d); dx = d }
    if (overlapX) for (const d of [o.maxY - me.minY, o.minY - me.maxY, o.minY - me.minY, o.maxY - me.maxY]) if (Math.abs(d) < by) { by = Math.abs(d); dy = d }
  }
  return { dx: bx <= SNAP ? dx : 0, dy: by <= SNAP ? dy : 0 }
}

/**
 * The arrangement drawn from above, at true size: drag a module to move it (it snaps to the edges of the others), turn it
 * with the buttons, and add modules from the list. The wall is at the top, the front of the sofa at the bottom.
 */
export function PlanEditor({ modular, items, onChange }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const drag = useRef<{ index: number; dx: number; dy: number } | null>(null)
  const pieces = useMemo(() => planPieces(modular, { items }), [modular, items])

  // the view only grows while dragging, so the drawing never jumps under the finger
  const [view, setView] = useState(() => frame(pieces))
  const refit = (next: PlanPiece[]) => setView(frame(next))

  const toPlan = (e: { clientX: number; clientY: number }) => {
    const el = svg.current
    const m = el?.getScreenCTM()
    if (!el || !m) return { x: 0, y: 0 }
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    return { x: p.x, y: p.y }
  }

  const patch = (index: number, change: Partial<ArrangementItem>) => onChange(items.map((it, i) => (i === index ? { ...it, ...change } : it)))

  const snapped = (index: number, item: ArrangementItem): ArrangementItem => {
    const p = pieces[index]
    if (!p) return item
    const others = pieces.filter((_q, i) => i !== index).map(boxOf)
    const { dx, dy } = snapOffset(boxOf({ ...p, x: item.x, y: item.y, rotation: item.rotation }), others)
    return { ...item, x: Math.round(item.x + dx), y: Math.round(item.y + dy) }
  }

  const down = (e: ReactPointerEvent<SVGGElement>, piece: PlanPiece) => {
    const index = pieces.indexOf(piece)
    setSelected(index)
    const at = toPlan(e)
    drag.current = { index, dx: at.x - piece.x, dy: at.y - piece.y }
    svg.current?.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  const move = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current
    if (!d) return
    const at = toPlan(e)
    patch(d.index, { x: Math.round(at.x - d.dx), y: Math.round(at.y - d.dy) })
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    const next = items.map((it, i) => (i === d.index ? snapped(i, it) : it))
    onChange(next)
    refit(planPieces(modular, { items: next }))
  }

  const turn = (by: number) => {
    if (selected === null) return
    const it = items[selected]
    const rotation = (((it.rotation + by) % 360) + 540) % 360 - 180
    onChange(items.map((x, i) => (i === selected ? snapped(i, { ...x, rotation }) : x)))
  }
  const nudge = (dx: number, dy: number) => {
    if (selected === null) return
    const next = items.map((it, i) => (i === selected ? snapped(i, { ...it, x: it.x + dx, y: it.y + dy }) : it))
    onChange(next)
    refit(planPieces(modular, { items: next }))
  }
  const remove = () => {
    if (selected === null) return
    const next = items.filter((_x, i) => i !== selected)
    setSelected(null)
    onChange(next)
    refit(planPieces(modular, { items: next }))
  }
  const add = (moduleId: string) => {
    const m = modular.modules.find((x) => x.id === moduleId)
    if (!m) return
    // a new module joins the right end of the row (an ottoman goes in front)
    const slot = m.role === 'ottoman' && pieces.length
      ? { x: planBounds(pieces).minX + m.dimensions.width / 2, y: planBounds(pieces).maxY + 30 + m.dimensions.depth / 2 }
      : nextSlot(pieces, m.dimensions.width, m.dimensions.depth)
    const next = [...items, { moduleId, x: Math.round(slot.x), y: Math.round(slot.y), rotation: 0 }]
    setSelected(next.length - 1)
    onChange(next)
    refit(planPieces(modular, { items: next }))
  }

  const keys = (e: KeyboardEvent) => {
    if (selected === null) return
    const step = e.shiftKey ? 10 : 1
    const it = items[selected]
    const moves: Record<string, Partial<ArrangementItem>> = { ArrowLeft: { x: it.x - step }, ArrowRight: { x: it.x + step }, ArrowUp: { y: it.y - step }, ArrowDown: { y: it.y + step } }
    if (moves[e.key]) { e.preventDefault(); patch(selected, moves[e.key]) }
    else if (e.key === 'r' || e.key === 'R') turn(e.shiftKey ? -90 : 90)
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove() }
  }

  // the sofa's size, as on the cards and in the prompt (a loose ottoman is not part of it)
  const size = arrangementSize(modular, { items })
  const [vx, vy, vw, vh] = view
  const grid: number[][] = []
  for (let x = Math.ceil(vx / GRID) * GRID; x < vx + vw; x += GRID) grid.push([x, vy, x, vy + vh])
  for (let y = Math.ceil(vy / GRID) * GRID; y < vy + vh; y += GRID) grid.push([vx, y, vx + vw, y])

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-xl border border-border-soft bg-surface" dir="ltr">
        <span className="pointer-events-none absolute inset-x-0 top-1.5 text-center text-micro text-text-muted" dir="rtl">دیوار (پشت مبل)</span>
        <span className="pointer-events-none absolute inset-x-0 bottom-1.5 text-center text-micro text-text-muted" dir="rtl">جلوی مبل</span>
        <svg
          ref={svg}
          viewBox={view.join(' ')}
          className="block aspect-[16/10] w-full touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
          tabIndex={0}
          role="application"
          aria-label="نقشهٔ چیدمان از بالا؛ قطعه را بکشید، با کلیدهای جهت جابه‌جا کنید، R برای چرخش"
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerDown={(e) => { if (!(e.target as Element).closest('g')) setSelected(null) }}
          onKeyDown={keys}
        >
          {grid.map(([x1, y1, x2, y2], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-olive-100" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
          {pieces.map((p, i) => <PlanShape key={p.key} piece={p} selected={i === selected} onPointerDown={down} />)}
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-caption text-text-muted">{pieces.length ? `مبل ${toFa(size.width)} × ${toFa(size.depth)} سانت، ${toFa(pieces.length)} قطعه` : 'هنوز قطعه‌ای نگذاشته‌اید.'}</span>
        <span className="flex-1" />
        <Button type="button" size="sm" variant="outline" className="h-11" disabled={selected === null} onClick={() => turn(-90)} aria-label="۹۰ درجه به چپ"><RotateCcw aria-hidden /> ۹۰°</Button>
        <Button type="button" size="sm" variant="outline" className="h-11" disabled={selected === null} onClick={() => turn(-15)} aria-label="۱۵ درجه به چپ"><RotateCcw aria-hidden /> ۱۵°</Button>
        <Button type="button" size="sm" variant="outline" className="h-11" disabled={selected === null} onClick={() => turn(15)} aria-label="۱۵ درجه به راست"><RotateCw aria-hidden /> ۱۵°</Button>
        <Button type="button" size="sm" variant="outline" className="h-11" disabled={selected === null} onClick={() => turn(90)} aria-label="۹۰ درجه به راست"><RotateCw aria-hidden /> ۹۰°</Button>
        <Button type="button" size="sm" variant="ghost" disabled={selected === null} onClick={remove} className="h-11 text-error"><Trash2 aria-hidden /> برداشتن</Button>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-soft p-2" dir="ltr">
        <div className="flex gap-1.5">
          <Button type="button" size="icon" variant="outline" className="size-11" disabled={selected === null} onClick={() => nudge(-10, 0)} aria-label="۱۰ سانت به چپ"><ArrowLeft aria-hidden /></Button>
          <Button type="button" size="icon" variant="outline" className="size-11" disabled={selected === null} onClick={() => nudge(0, -10)} aria-label="۱۰ سانت به عقب"><ArrowUp aria-hidden /></Button>
          <Button type="button" size="icon" variant="outline" className="size-11" disabled={selected === null} onClick={() => nudge(0, 10)} aria-label="۱۰ سانت به جلو"><ArrowDown aria-hidden /></Button>
          <Button type="button" size="icon" variant="outline" className="size-11" disabled={selected === null} onClick={() => nudge(10, 0)} aria-label="۱۰ سانت به راست"><ArrowRight aria-hidden /></Button>
        </div>
        <span className="text-caption text-text-muted" dir="rtl">قطعه را انتخاب کنید و با فلش‌ها ۱۰ سانت جابه‌جا کنید</span>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-label font-semibold">افزودن قطعه</span>
        {modular.modules.length ? (
          <div className="flex flex-wrap gap-2">
            {modular.modules.map((m) => (
              <button key={m.id} type="button" onClick={() => add(m.id)} className={cn('press inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border-soft bg-surface px-3.5 text-caption font-semibold hover:bg-surface-soft')}>
                <Plus className="size-4" aria-hidden /> {m.name} <span className="font-normal text-text-muted">{toFa(m.dimensions.width)}×{toFa(m.dimensions.depth)}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-caption text-text-muted">اول قطعه‌های این مبل را در بخش «قطعه‌ها» بسازید.</p>
        )}
      </div>
    </div>
  )
}

/** A 16:10 view around the pieces, at least 6 x 3.75 m, with room to move. */
function frame(pieces: PlanPiece[]): [number, number, number, number] {
  const b = planBounds(pieces)
  const cx = pieces.length ? (b.minX + b.maxX) / 2 : 250
  const cy = pieces.length ? (b.minY + b.maxY) / 2 : 120
  let w = Math.max(600, b.width * 1.35 + 80)
  let h = Math.max(375, b.depth * 1.35 + 80)
  if (w / h > 1.6) h = w / 1.6
  else w = h * 1.6
  return [Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), Math.round(h)]
}
