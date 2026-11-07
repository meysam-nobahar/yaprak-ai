import { useState } from 'react'
import type { FormEvent } from 'react'
import { Palette, Send, Trash2 } from 'lucide-react'
import { ProductImage } from '@/components/Common/ProductImage'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { fabricSwatchStyle, productCover } from '@/lib/catalog'
import { toFa } from '@/utils/format'
import type { Fabric, Product } from '@/types/models'
import type { ScenePiece } from '@/types/journey'

const EDIT_IDEAS = ['فرش را بردارید', 'مبل‌ها کمی نزدیک‌تر باشند', 'نور اتاق گرم‌تر باشد']

interface ScenePanelProps {
  pieces: ScenePiece[]
  products: Product[] | null
  fabrics: Fabric[] | null
  busy: boolean
  onFabric: (piece: number) => void
  onRemove: (piece: number) => void
  onEdit: (instruction: string) => void
}

/**
 * The pieces in the picture as a short list, each one tap from a new cloth or from leaving the room, and a line for any
 * other change in the customer's own words. Every action makes one new version, so nothing here can be lost.
 */
export function ScenePanel({ pieces, products, fabrics, busy, onFabric, onRemove, onEdit }: ScenePanelProps) {
  const [text, setText] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim() || busy) return
    onEdit(text.trim())
    setText('')
  }

  return (
    <section data-anim="block" aria-label="قطعه‌های این تصویر" className="flex flex-col gap-3">
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-body-lg font-bold sm:text-h3">چیدمان شما</h2>
        <span className="text-caption text-text-muted">{toFa(pieces.length)} قطعه</span>
      </header>

      <ul className="flex flex-col divide-y divide-border-soft overflow-hidden rounded-2xl bg-surface shadow-raised">
        {pieces.map((p, i) => {
          const product = products?.find((x) => x.id === p.productId)
          const fabric = p.fabricId ? fabrics?.find((f) => f.id === p.fabricId) : undefined
          const name = p.productName ?? product?.name ?? 'مبل'
          return (
            <li key={`${p.productId}-${i}`} className="flex items-center gap-3 p-2.5">
              <span className="bg-stage flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl">
                <ProductImage src={product ? productCover(product) : undefined} alt="" className="size-full object-contain p-1 mix-blend-multiply" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-label font-bold">{name}</span>
                {p.fabricId ? (
                  <span className="flex min-w-0 items-center gap-1.5 text-caption text-text-muted">
                    <span className="size-3 shrink-0 rounded-full shadow-[0_0_0_1px_var(--color-border-soft)]" style={fabric ? fabricSwatchStyle(fabric) : { backgroundColor: p.fabricHex }} aria-hidden />
                    <span className="truncate">{p.fabricName ?? fabric?.name ?? 'پارچه'}</span>
                  </span>
                ) : (
                  <span className="text-caption text-text-muted">بدون پارچه</span>
                )}
              </span>
              {p.fabricId && (
                <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => onFabric(i)}>
                  <Palette aria-hidden /> پارچه
                </Button>
              )}
              {pieces.length > 1 && (
                <Button type="button" variant="ghost" size="icon-sm" disabled={busy} onClick={() => onRemove(i)} aria-label={`برداشتن ${name} از عکس`} className="text-text-muted">
                  <Trash2 aria-hidden />
                </Button>
              )}
            </li>
          )
        })}
      </ul>

      <form onSubmit={submit} className="flex flex-col gap-2">
        <label htmlFor="scene-edit" className="pt-1 text-label font-semibold">چیز دیگری را عوض کنیم؟</label>
        <div className="relative">
          <Input id="scene-edit" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="مثلاً: فرش را بردارید" className="h-12 rounded-full bg-surface pe-14 ps-5" />
          <Button type="submit" size="icon-sm" disabled={busy || !text.trim()} aria-label="اعمال تغییر" className="absolute end-1 top-1">
            <Send className="rtl:-scale-x-100" aria-hidden />
          </Button>
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none lg:mx-0 lg:flex-wrap lg:px-0">
          {EDIT_IDEAS.map((idea) => (
            <button key={idea} type="button" onClick={() => setText(idea)} className="press inline-flex min-h-10 shrink-0 cursor-pointer items-center rounded-full bg-black/[0.05] px-3.5 text-caption font-semibold text-text-secondary hover:text-text-primary">
              {idea}
            </button>
          ))}
        </div>
      </form>
    </section>
  )
}
