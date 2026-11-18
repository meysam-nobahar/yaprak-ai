import { useId, useMemo } from 'react'
import { ChevronDown } from 'lucide-react'
import { IRAN_PROVINCES } from '@/data/iranCities'
import { JALALI_MONTHS, jalaliMonthLength, jalaliOf } from '@/lib/jalali'
import { cn } from '@/lib/utils'
import { toFa } from '@/utils/format'

const control = 'h-12 w-full appearance-none rounded-2xl border border-border-default bg-surface pe-10 ps-4 text-body outline-none transition-[border-color,box-shadow] focus:border-brand-green focus:ring-4 focus:ring-brand-green/10 aria-[invalid=true]:border-error'

/** A native select dressed like the other fields, so phones open their own wheel. */
function Select({ id, value, onChange, children, label, invalid }: { id?: string; value: string; onChange: (v: string) => void; children: React.ReactNode; label: string; invalid?: boolean }) {
  return (
    <div className="relative min-w-0">
      <select id={id} aria-label={label} aria-invalid={invalid || undefined} value={value} onChange={(e) => onChange(e.target.value)} className={cn(control, 'cursor-pointer', !value && 'text-text-muted')}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden />
    </div>
  )
}

export interface Place {
  province: string
  city: string
  address: string
}

/** Province, then city (picked from the province's list or typed), then an optional street address. */
export function PlaceFields({ value, onChange, cityError }: { value: Place; onChange: (v: Place) => void; cityError?: string }) {
  const id = useId()
  const cities = IRAN_PROVINCES.find((p) => p.name === value.province)?.cities ?? []
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-p`} className="text-label font-semibold">استان</label>
          <Select id={`${id}-p`} label="استان" value={value.province} onChange={(province) => onChange({ ...value, province, city: IRAN_PROVINCES.find((p) => p.name === province)?.cities[0] ?? '' })}>
            <option value="">انتخاب کنید</option>
            {IRAN_PROVINCES.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-c`} className="text-label font-semibold">شهر <span className="text-error" aria-hidden>*</span></label>
          <input
            id={`${id}-c`}
            list={`${id}-cl`}
            value={value.city}
            onChange={(e) => onChange({ ...value, city: e.target.value })}
            placeholder={value.province ? 'انتخاب یا تایپ' : 'مثلاً تهران'}
            autoComplete="address-level2"
            aria-required
            aria-invalid={Boolean(cityError) || undefined}
            className={cn(control, 'pe-4')}
          />
          <datalist id={`${id}-cl`}>{(cities.length ? cities : IRAN_PROVINCES.flatMap((p) => p.cities.slice(0, 1))).map((c) => <option key={c} value={c} />)}</datalist>
        </div>
      </div>
      {cityError && <p role="alert" className="text-caption font-semibold text-error">{cityError}</p>}
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-a`} className="flex items-center gap-2 text-label font-semibold">نشانی <span className="text-caption font-semibold text-text-muted">اختیاری</span></label>
        <input id={`${id}-a`} value={value.address} onChange={(e) => onChange({ ...value, address: e.target.value })} placeholder="محله، خیابان…" autoComplete="street-address" maxLength={300} className={cn(control, 'pe-4')} />
      </div>
    </div>
  )
}

/** "1375/06/21" ↔ day, month and year pickers with the Iranian month names. Empty parts mean no date. */
export function JalaliDateField({ value, onChange, label = 'تاریخ تولد', optional = true, error }: { value: string; onChange: (v: string) => void; label?: string; optional?: boolean; error?: string }) {
  const id = useId()
  const thisYear = useMemo(() => jalaliOf().jy, [])
  const [y, m, d] = value ? value.split('/') : ['', '', '']
  const years = useMemo(() => Array.from({ length: thisYear - 15 - 1300 + 1 }, (_, i) => thisYear - 15 - i), [thisYear])
  const days = y && m ? jalaliMonthLength(Number(y), Number(m)) : 31
  // keep partial choices: the value is only complete when all three are picked
  const set = (ny: string, nm: string, nd: string) => {
    const max = ny && nm ? jalaliMonthLength(Number(ny), Number(nm)) : 31
    const dd = nd && Number(nd) > max ? String(max) : nd
    onChange([ny, nm ? nm.padStart(2, '0') : '', dd ? dd.padStart(2, '0') : ''].join('/').replace(/^\/\/$/, ''))
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 flex items-center gap-2 text-label font-semibold">{label}{optional && <span className="text-caption font-semibold text-text-muted">اختیاری</span>}</legend>
      <div className="grid grid-cols-[1fr_1.4fr_1.2fr] gap-2">
        <Select id={`${id}-d`} label="روز" value={d ? String(Number(d)) : ''} onChange={(nd) => set(y, m, nd)} invalid={Boolean(error)}>
          <option value="">روز</option>
          {Array.from({ length: days }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{toFa(n)}</option>)}
        </Select>
        <Select label="ماه" value={m ? String(Number(m)) : ''} onChange={(nm) => set(y, nm, d)} invalid={Boolean(error)}>
          <option value="">ماه</option>
          {JALALI_MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
        </Select>
        <Select label="سال" value={y} onChange={(ny) => set(ny, m, d)} invalid={Boolean(error)}>
          <option value="">سال</option>
          {years.map((n) => <option key={n} value={n}>{toFa(n)}</option>)}
        </Select>
      </div>
      {error && <p role="alert" className="text-caption font-semibold text-error">{error}</p>}
    </fieldset>
  )
}
