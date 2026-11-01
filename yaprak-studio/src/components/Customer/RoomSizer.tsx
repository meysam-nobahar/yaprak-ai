import { useId, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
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

const round = (n: number) => Math.round(n * 10) / 10

/** One side of the room: a large number with − and + either side, typed or tapped. */
function Side({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const id = useId()
  const [text, setText] = useState<string | null>(null)
  const set = (v: number) => onChange(round(Math.min(MAX, Math.max(0, v))))
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-label font-semibold text-text-secondary">{label}</label>
      <div className="flex h-16 items-center gap-1 rounded-2xl border border-border-default bg-surface p-1.5 transition-colors focus-within:border-brand-green focus-within:ring-4 focus-within:ring-brand-green/10">
        <button type="button" aria-label={`${label} بیشتر`} onClick={() => set((value || MIN) + STEP)} className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-surface-soft text-text-primary transition-colors hover:bg-accent active:scale-95">
          <Plus className="size-5" strokeWidth={1.6} aria-hidden />
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            placeholder="مثلاً ۴٫۵"
            value={text ?? (value ? toFa(value) : '')}
            // digits turn Persian as they are typed, so the field never shows two kinds of numbers
            onChange={(e) => { const t = toFa(e.target.value.replace(/[^\d٠-٩۰-۹.,٫]/g, '')); setText(t); set(parseNumber(t)) }}
            onBlur={() => setText(null)}
            className="h-12 w-full bg-transparent text-center text-[26px] font-bold tabular-nums outline-none placeholder:text-[15px] placeholder:font-medium placeholder:text-text-muted"
          />
          <span className="pointer-events-none absolute inset-y-0 end-1 flex items-center text-caption text-text-muted">متر</span>
        </div>
        <button type="button" aria-label={`${label} کمتر`} onClick={() => set(value - STEP)} disabled={value <= MIN} className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-surface-soft text-text-primary transition-colors hover:bg-accent active:scale-95 disabled:cursor-default disabled:opacity-40">
          <Minus className="size-5" strokeWidth={1.6} aria-hidden />
        </button>
      </div>
    </div>
  )
}

/** The room drawn from above at its own proportions, with the longest sofa that sits comfortably along a wall. */
function FloorPlan({ size }: { size: RoomSize }) {
  const ok = size.length > 0 && size.width > 0
  const long = Math.max(size.length, size.width)
  const short = Math.min(size.length, size.width)
  // the box keeps the room's shape inside a 280 × 180 frame
  const scale = ok ? Math.min(260 / long, 160 / short) : 1
  const w = ok ? long * scale : 240
  const h = ok ? short * scale : 150
  const sofa = ok ? comfortableSofa(size) : 0
  const sofaW = sofa * scale
  const sofaD = 0.95 * scale
  const area = ok ? round(size.length * size.width) : 0

  return (
    <div className="flex flex-col items-center gap-4">
      <svg viewBox="0 0 300 200" className="w-full max-w-[340px]" role="img" aria-label={ok ? `اتاق ${toFa(size.length)} در ${toFa(size.width)} متر` : 'نقشهٔ اتاق'}>
        <defs>
          <pattern id="floor" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="12" stroke="#6B7650" strokeOpacity="0.07" strokeWidth="6" />
          </pattern>
        </defs>
        <g transform={`translate(${(300 - w) / 2} ${(200 - h) / 2})`} className="transition-transform duration-500">
          <rect width={w} height={h} rx="6" fill="url(#floor)" stroke={ok ? '#6B7650' : '#C9A974'} strokeWidth="2" strokeDasharray={ok ? undefined : '6 6'} className="transition-all duration-500" />
          {ok && (
            <>
              {/* the sofa against the far wall, with its seat cushions */}
              <g transform={`translate(${(w - sofaW) / 2} 8)`}>
                <rect width={sofaW} height={sofaD} rx="6" fill="#A2AA83" fillOpacity="0.55" stroke="#6B7650" strokeWidth="1.2" />
                <rect x="4" y={sofaD * 0.42} width={sofaW - 8} height={sofaD * 0.5} rx="4" fill="#fff" fillOpacity="0.5" />
              </g>
              <text x={w / 2} y={h + 0} dy="-10" textAnchor="middle" fontSize="12.5" fill="#6B7650" fontWeight="600">{toFa(long)} متر</text>
            </>
          )}
        </g>
      </svg>
      <p className="min-h-6 text-center text-label text-text-secondary" aria-live="polite">
        {ok ? (
          <>حدود <b className="font-bold text-text-primary">{toFa(area)} متر مربع</b> · مبل تا حدود <b className="font-bold text-brand-green">{toFa(sofa)} متر</b> راحت جا می‌شود</>
        ) : (
          'طول و عرض را بنویسید تا اتاق را ببینید'
        )}
      </p>
    </div>
  )
}

/** The one question that matters before choosing a sofa: how big the room is. */
export function RoomSizer({ value, onChange }: { value: RoomSize; onChange: (v: RoomSize) => void }) {
  return (
    <div className="grid gap-8 rounded-[28px] border border-border-soft bg-surface p-5 shadow-[0_30px_60px_-40px_rgba(25,28,24,0.35)] sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-1 xl:grid-cols-2">
          <Side label="طول" value={value.length} onChange={(length) => onChange({ ...value, length })} />
          <Side label="عرض" value={value.width} onChange={(width) => onChange({ ...value, width })} />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-caption text-text-muted">دقیق نمی‌دانید؟ یکی را بزنید:</span>
          <div className="grid grid-cols-3 gap-2">
          {PRESETS.map((p) => {
            const on = p.size.length === value.length && p.size.width === value.width
            return (
              <button key={p.label} type="button" aria-pressed={on} onClick={() => onChange(p.size)} className={cn('inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-2 text-label font-semibold transition-colors', on ? 'border-brand-green bg-leaf-soft text-brand-ink' : 'border-border-soft bg-surface-soft text-text-secondary hover:border-border-default')}>
                {p.label}
                <span className="text-caption font-medium text-text-muted">{toFa(p.size.length)}×{toFa(p.size.width)}</span>
              </button>
            )
          })}
          </div>
        </div>
      </div>
      <FloorPlan size={value} />
    </div>
  )
}
