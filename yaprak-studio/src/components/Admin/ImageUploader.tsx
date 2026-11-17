import { useId, useRef, useState } from 'react'
import { ArrowLeftRight, ImagePlus, Star, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { UploadError, uploadService } from '@/services/upload.service'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

interface ImageUploaderProps {
  label: string
  value: string[]
  onChange: (urls: string[]) => void
  max?: number
  hint?: string
  /** First image gets a "cover" badge and can be chosen with the star button. */
  cover?: boolean
  coverLabel?: string
  className?: string
}

/** Multi-image field: drag & drop or pick, instant previews, choose cover, reorder, remove. */
export function ImageUploader({ label, value, onChange, max = 8, hint, cover = true, coverLabel = 'جلد', className }: ImageUploaderProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState(0)
  const [dragging, setDragging] = useState(false)

  const addFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).slice(0, Math.max(0, max - value.length))
    if (list.length < files.length) toast.info(`حداکثر ${toFa(max)} تصویر مجاز است.`)
    if (list.length === 0) return
    setPending((n) => n + list.length)
    const urls: string[] = []
    await Promise.all(
      list.map(async (file) => {
        try {
          urls.push((await uploadService.upload(file)).url)
        } catch (e) {
          toast.error(e instanceof UploadError ? e.message : 'بارگذاری عکس انجام نشد.')
        } finally {
          setPending((n) => n - 1)
        }
      })
    )
    if (urls.length) onChange([...value, ...urls])
  }

  const move = (from: number, to: number) => {
    const next = [...value]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    onChange(next)
  }

  const canAdd = value.length + pending < max

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-label font-semibold">{label}</span>
        <span className="text-caption text-text-muted">{toFa(value.length)} از {toFa(max)}</span>
      </div>
      {hint && <p className="text-caption leading-relaxed text-text-muted max-sm:hidden">{hint}</p>}

      <ul
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); void addFiles(e.dataTransfer.files) }}
        className={cn('grid grid-cols-3 gap-3 rounded-lg p-1 transition-colors sm:grid-cols-4', dragging && 'bg-accent ring-2 ring-brand-sage')}
        aria-label={label}
      >
        {value.map((src, i) => (
          <li key={`${src}-${i}`} className="group relative aspect-square overflow-hidden rounded-sm border border-border-soft bg-surface-soft">
            <img src={src} alt={`${label} ${toFa(i + 1)}`} className="size-full object-cover" loading="lazy" />
            {cover && i === 0 && (
              <span className="absolute start-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-brand-green px-2 py-0.5 text-caption font-semibold text-white"><Star className="size-3" aria-hidden /> {coverLabel}</span>
            )}
            <div className="absolute inset-x-1 bottom-1 flex justify-between gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
              {cover && i > 0 ? (
                <button type="button" aria-label="انتخاب به‌عنوان جلد" onClick={() => move(i, 0)} className="flex size-8 items-center justify-center rounded-full bg-card/95 shadow-xs hover:bg-accent"><Star className="size-4" aria-hidden /></button>
              ) : <span />}
              <span className="flex gap-1">
                {value.length > 1 && i < value.length - 1 && (
                  <button type="button" aria-label="انتقال به بعد" onClick={() => move(i, i + 1)} className="flex size-8 items-center justify-center rounded-full bg-card/95 shadow-xs hover:bg-accent"><ArrowLeftRight className="size-4" aria-hidden /></button>
                )}
                <button type="button" aria-label="حذف تصویر" onClick={() => onChange(value.filter((_, j) => j !== i))} className="flex size-8 items-center justify-center rounded-full bg-card/95 text-error shadow-xs hover:bg-error/10"><X className="size-4" aria-hidden /></button>
              </span>
            </div>
          </li>
        ))}
        {Array.from({ length: pending }, (_, i) => (
          <li key={`p-${i}`} className="flex aspect-square items-center justify-center rounded-sm border border-dashed border-border bg-surface-soft" aria-busy="true"><Spinner className="size-5" /></li>
        ))}
        {canAdd && (
          <li>
            <label htmlFor={inputId} className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-border bg-surface-soft text-center text-caption text-text-secondary transition-colors hover:bg-accent focus-within:ring-2 focus-within:ring-ring">
              <ImagePlus className="size-5" aria-hidden />
              <span>افزودن عکس</span>
            </label>
          </li>
        )}
      </ul>
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = '' }}
      />
      {value.length === 0 && pending === 0 && (
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => inputRef.current?.click()}><ImagePlus aria-hidden /> انتخاب از دستگاه</Button>
      )}
    </div>
  )
}
