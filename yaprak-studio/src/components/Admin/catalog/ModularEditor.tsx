import { useState } from 'react'
import { Download, FileSpreadsheet, LayoutGrid, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { ArrangementDialog } from '@/components/Admin/catalog/ArrangementDialog'
import { ModuleDialog } from '@/components/Admin/catalog/ModuleDialog'
import { ArrangementPlan } from '@/components/Catalog/ArrangementPlan'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { arrangementSize, arrangementTotals, FORM_LABEL, HANDED, newId, ROLE_LABEL } from '@/lib/modular'
import { MODULE_TEMPLATE_CSV, parseModuleRows } from '@/lib/moduleImport'
import { formatToman } from '@/lib/quote'
import type { Arrangement, Modular, ProductModule } from '@/types/models'
import { toFa } from '@/utils/format'

interface Props {
  value: Modular | undefined
  onChange: (next: Modular | undefined) => void
}

const HAND_LABEL = { left: 'چپ', right: 'راست' } as const

/**
 * A modular sofa in the product form: its modules (each with its own size, price and photos) and the arrangements the
 * customer chooses from. Each arrangement is built in the customer's room as one sofa, from its photos and its plan.
 */
export function ModularEditor({ value, onChange }: Props) {
  const [moduleOpen, setModuleOpen] = useState<ProductModule | 'new' | null>(null)
  const [arrangementOpen, setArrangementOpen] = useState<Arrangement | 'new' | null>(null)
  const [importing, setImporting] = useState(false)
  const modular = value ?? { modules: [], arrangements: [] }

  const saveModule = (data: Omit<ProductModule, 'id'>) => {
    if (moduleOpen && moduleOpen !== 'new') onChange({ ...modular, modules: modular.modules.map((m) => (m.id === moduleOpen.id ? { ...data, id: m.id } : m)) })
    else onChange({ ...modular, modules: [...modular.modules, { ...data, id: newId('m', modular.modules.map((m) => m.id)) }] })
    toast.success('قطعه در فهرست ماند', { description: 'برای ثبت نهایی، پایین صفحه «ذخیره‌ی تغییرات» را بزنید.' })
  }
  const deleteModule = (id: string) => onChange({
    modules: modular.modules.filter((m) => m.id !== id),
    // an arrangement left with no module goes too
    arrangements: modular.arrangements.map((a) => ({ ...a, items: a.items.filter((i) => i.moduleId !== id) })).filter((a) => a.items.length > 0),
  })
  const saveArrangement = (data: Omit<Arrangement, 'id'>) => {
    if (arrangementOpen && arrangementOpen !== 'new') onChange({ ...modular, arrangements: modular.arrangements.map((a) => (a.id === arrangementOpen.id ? { ...data, id: a.id } : a)) })
    else onChange({ ...modular, arrangements: [...modular.arrangements, { ...data, id: newId('a', modular.arrangements.map((a) => a.id)) }] })
    toast.success('چیدمان در فهرست ماند', { description: 'برای ثبت نهایی، پایین صفحه «ذخیره‌ی تغییرات» را بزنید.' })
  }

  const usedIn = (id: string) => modular.arrangements.filter((a) => a.items.some((i) => i.moduleId === id)).length

  if (!value) {
    return (
      <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 rounded-sm border border-border-soft bg-surface-soft px-4">
        <span className="flex flex-col"><span className="text-label font-semibold">مبل ماژولار</span><span className="text-caption text-text-muted">چند قطعه با ابعاد جدا و چند چیدمان آماده که مشتری از بینشان انتخاب می‌کند.</span></span>
        <Switch checked={false} onCheckedChange={(on) => on && onChange({ modules: [], arrangements: [] })} aria-label="مبل ماژولار" />
      </label>
    )
  }

  return (
    <section className="flex flex-col gap-6" aria-label="مبل ماژولار">
      <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 rounded-sm border border-border-soft bg-surface-soft px-4">
        <span className="flex flex-col"><span className="text-label font-semibold">مبل ماژولار</span><span className="text-caption text-text-muted">مشتری یکی از چیدمان‌ها را انتخاب می‌کند و همان، یک‌جا در عکس اتاقش ساخته می‌شود.</span></span>
        <Switch checked onCheckedChange={(on) => !on && onChange(undefined)} aria-label="مبل ماژولار" />
      </label>

      <p className="rounded-xl bg-surface-soft px-4 py-3 text-caption leading-relaxed text-text-secondary">اول قطعه‌ها را بسازید (یکی‌یکی یا از اکسل)، بعد با آن‌ها چیدمان بسازید. همه‌چیز وقتی ثبت می‌شود که پایین صفحه «ذخیره‌ی تغییرات» را بزنید.</p>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-label font-semibold">قطعه‌ها <span className="font-normal text-text-muted">({toFa(modular.modules.length)})</span></h3>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="h-11" onClick={() => setImporting(true)}><FileSpreadsheet aria-hidden /> ورود از اکسل</Button>
            <Button type="button" variant="secondary" className="h-11" onClick={() => setModuleOpen('new')}><Plus aria-hidden /> قطعه</Button>
          </div>
        </div>
        {modular.modules.length ? (
          <ul className="flex flex-col divide-y divide-border-soft overflow-hidden rounded-lg border border-border-soft bg-surface">
            {modular.modules.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => setModuleOpen(m)} className="flex w-full cursor-pointer items-center gap-3 p-2.5 text-start hover:bg-surface-soft">
                  <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-surface-soft">
                    {m.images[0] ? <img src={m.images[0]} alt="" className="size-full object-contain mix-blend-multiply" /> : <LayoutGrid className="size-5 text-text-muted" aria-hidden />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-label font-semibold">{m.name}</span>
                    <span className="truncate text-caption text-text-muted">
                      {ROLE_LABEL[m.role]}{HANDED.includes(m.role) && m.hand ? `، دسته ${HAND_LABEL[m.hand]}` : ''} · {toFa(m.dimensions.width)}×{toFa(m.dimensions.depth)}{m.dimensions.height ? `×${toFa(m.dimensions.height)}` : ''} سانت
                      {m.code && <> · <bdi dir="ltr">{m.code}</bdi></>}
                    </span>
                  </span>
                  <span className="shrink-0 text-caption text-text-muted">{m.commercial?.price ? `${formatToman(m.commercial.price)} ت` : 'بدون قیمت'}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border border-dashed border-border-default p-4 text-caption text-text-muted">قطعه‌ها را یکی‌یکی اضافه کنید یا فهرستشان را از اکسل وارد کنید (کد، نام، نوع، سمت دسته، عرض، عمق، ارتفاع، قیمت).</p>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-label font-semibold">چیدمان‌ها <span className="font-normal text-text-muted">({toFa(modular.arrangements.length)})</span></h3>
          <Button type="button" variant="secondary" className="h-11" disabled={!modular.modules.length} onClick={() => setArrangementOpen('new')}><Plus aria-hidden /> چیدمان</Button>
        </div>
        {modular.arrangements.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {modular.arrangements.map((a, i) => {
              const size = arrangementSize(modular, a)
              const totals = arrangementTotals(modular, a)
              return (
                <button key={a.id} type="button" onClick={() => setArrangementOpen(a)} className="flex cursor-pointer flex-col gap-2 rounded-lg border border-border-soft bg-surface p-3 text-start hover:bg-surface-soft">
                  <span className="flex h-24 items-center justify-center rounded-md bg-surface-soft p-2">
                    <ArrangementPlan modular={modular} arrangement={a} className="h-full w-full" />
                  </span>
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-label font-semibold">{a.name}{i === 0 && <span className="ms-1.5 text-micro text-text-muted">(پیش‌فرض)</span>}</span>
                    <span className="shrink-0 text-caption text-text-muted">{FORM_LABEL[a.form]}</span>
                  </span>
                  <span className="text-caption text-text-muted">
                    {toFa(size.width)}×{toFa(size.depth)} سانت · {toFa(a.items.length)} قطعه · {a.images.length ? `${toFa(a.images.length)} عکس` : <span className="text-warning">بی‌عکس</span>}
                    {totals.price !== undefined && ` · ${formatToman(totals.price)} ت`}
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-border-default p-4 text-caption text-text-muted">{modular.modules.length ? 'چیدمان‌های آمادهٔ این مبل را بسازید؛ اولی پیش‌فرض است.' : 'بعد از ساختن قطعه‌ها، چیدمان‌ها را اینجا می‌سازید.'}</p>
        )}
        <p className="text-caption leading-relaxed text-text-muted">برای هر چیدمان یک عکس از همان مبل با همان چیدمان بگذارید؛ هوش مصنوعی شکل را از عکس و نقشه، و اندازهٔ واقعی را از ابعاد قطعه‌ها می‌گیرد. مشتری می‌تواند چیدمان را قرینه هم ببیند.</p>
      </div>

      <ModuleDialog
        open={moduleOpen !== null}
        module={moduleOpen && moduleOpen !== 'new' ? moduleOpen : null}
        usedIn={moduleOpen && moduleOpen !== 'new' ? usedIn(moduleOpen.id) : 0}
        onOpenChange={(o) => !o && setModuleOpen(null)}
        onSave={saveModule}
        onDelete={() => moduleOpen && moduleOpen !== 'new' && deleteModule(moduleOpen.id)}
      />
      <ArrangementDialog
        open={arrangementOpen !== null}
        modular={modular}
        arrangement={arrangementOpen && arrangementOpen !== 'new' ? arrangementOpen : null}
        onOpenChange={(o) => !o && setArrangementOpen(null)}
        onSave={saveArrangement}
        onDelete={() => arrangementOpen && arrangementOpen !== 'new' && onChange({ ...modular, arrangements: modular.arrangements.filter((a) => a.id !== arrangementOpen.id) })}
      />
      <ModuleImport open={importing} onOpenChange={setImporting} modular={modular} onImport={onChange} />
    </section>
  )
}

/** Paste rows from Excel (or open a CSV): new codes are added, known codes are updated in place. */
function ModuleImport({ open, onOpenChange, modular, onImport }: { open: boolean; onOpenChange: (o: boolean) => void; modular: Modular; onImport: (m: Modular) => void }) {
  const [text, setText] = useState('')
  const parsed = text.trim() ? parseModuleRows(text) : { rows: [] }
  const good = parsed.rows.filter((r) => r.module)
  const bad = parsed.rows.filter((r) => !r.module)

  const apply = () => {
    const modules = [...modular.modules]
    let added = 0
    let updated = 0
    for (const r of good) {
      const m = r.module!
      const at = m.code ? modules.findIndex((x) => x.code.toLowerCase() === m.code.toLowerCase()) : -1
      if (at >= 0) { modules[at] = { ...modules[at], ...m, images: modules[at].images, commercial: { ...modules[at].commercial, ...m.commercial } }; updated++ }
      else { modules.push({ ...m, id: newId('m', modules.map((x) => x.id)) }); added++ }
    }
    onImport({ ...modular, modules })
    toast.success('قطعه‌ها وارد شدند', { description: `${toFa(added)} تازه، ${toFa(updated)} به‌روز${bad.length ? `، ${toFa(bad.length)} سطر رد شد` : ''}` })
    setText('')
    onOpenChange(false)
  }

  const template = () => {
    const url = URL.createObjectURL(new Blob([MODULE_TEMPLATE_CSV], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'yaprak-modules-template.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[90dvh] max-w-2xl gap-4 overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="text-start">
          <DialogTitle>ورود قطعه‌ها از اکسل</DialogTitle>
          <DialogDescription>سطرها را از اکسل کپی کنید و اینجا بچسبانید (با سطر عنوان)، یا فایل CSV را باز کنید. قطعه‌ای که کدش از قبل هست به‌روز می‌شود.</DialogDescription>
        </DialogHeader>
        <Textarea dir="ltr" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'کد\tنام\tنوع\tسمت دسته\tعرض\tعمق\tارتفاع\tقیمت (تومان)\tپارچه (متر)'} className="resize-y rounded-sm p-3 font-mono text-caption" />
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-caption font-semibold text-text-secondary hover:text-text-primary">
            <FileSpreadsheet className="size-4" aria-hidden /> باز کردن فایل CSV
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); e.target.value = '' }} />
          </label>
          <span className="flex-1" />
          <Button type="button" variant="ghost" size="sm" onClick={template}><Download aria-hidden /> قالب نمونه</Button>
        </div>
        {parsed.headerError && <p role="alert" className="text-caption text-error">{parsed.headerError}</p>}
        {parsed.rows.length > 0 && (
          <p className="text-caption text-text-muted">
            {toFa(good.length)} قطعهٔ درست{bad.length > 0 && <span className="text-error">، {toFa(bad.length)} سطر با اشکال: {bad.slice(0, 3).map((r) => `سطر ${toFa(r.row)}: ${r.errors[0]}`).join(' · ')}</span>}
          </p>
        )}
        <DialogFooter className="flex-row gap-3">
          <span className="flex-1" />
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>انصراف</Button>
          <Button type="button" disabled={!good.length} onClick={apply}>وارد کردن {good.length ? toFa(good.length) : ''} قطعه</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
