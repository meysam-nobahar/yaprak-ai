import type { PointerEvent as ReactPointerEvent } from 'react'
import { bands, mirrorPieces, planBounds, planPieces } from '@/lib/modular'
import type { PlanBounds, PlanPiece } from '@/lib/modular'
import { cn } from '@/lib/utils'
import type { Arrangement, Modular } from '@/types/models'

interface ShapeProps {
  piece: PlanPiece
  selected?: boolean
  onPointerDown?: (e: ReactPointerEvent<SVGGElement>, piece: PlanPiece) => void
}

/** One module seen from above: its footprint, with the backrest and arms as darker bands. */
export function PlanShape({ piece, selected, onPointerDown }: ShapeProps) {
  const { width: w, depth: d } = piece.module.dimensions
  return (
    <g
      transform={`translate(${piece.x} ${piece.y}) rotate(${piece.rotation})`}
      onPointerDown={onPointerDown ? (e) => onPointerDown(e, piece) : undefined}
      className={cn(onPointerDown && 'cursor-grab active:cursor-grabbing')}
    >
      {piece.module.shape === 'round' ? (
        <ellipse rx={w / 2} ry={d / 2} className={cn('fill-olive-100 stroke-olive-500', selected && 'fill-brass-100 stroke-brass-700')} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      ) : (
        <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={6} className={cn('fill-olive-100 stroke-olive-500', selected && 'fill-brass-100 stroke-brass-700')} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      )}
      {piece.module.shape !== 'round' && bands(piece.module).map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx={4} className={selected ? 'fill-brass-500' : 'fill-olive-400'} />
      ))}
    </g>
  )
}

/** The view box around some pieces, with a margin. */
export function planViewBox(b: PlanBounds, margin = 0.06): string {
  const pad = Math.max(16, Math.max(b.width, b.depth) * margin)
  return `${b.minX - pad} ${b.minY - pad} ${b.width + pad * 2} ${b.depth + pad * 2}`
}

interface Props {
  modular: Modular
  arrangement: Pick<Arrangement, 'items'>
  mirror?: boolean
  className?: string
  /** Read aloud instead of the drawing. */
  label?: string
}

/** An arrangement from above, as a still drawing (cards, chips, the customer's choice). */
export function ArrangementPlan({ modular, arrangement, mirror, className, label }: Props) {
  const raw = planPieces(modular, arrangement)
  const pieces = mirror ? mirrorPieces(raw) : raw
  const b = planBounds(pieces)
  return (
    <svg viewBox={planViewBox(b)} className={cn('block', className)} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} preserveAspectRatio="xMidYMid meet">
      {pieces.map((p) => <PlanShape key={p.key} piece={p} />)}
    </svg>
  )
}
