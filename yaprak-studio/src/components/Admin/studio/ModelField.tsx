import { useRef, useState } from 'react'
import { Box, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { studioService } from '@/services/studio.service'

/** The product's 3D model for the layout studio (binary glTF). Without one the studio draws a volume from the dimensions. */
export function ModelField({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState(false)

  const pick = async (file?: File) => {
    if (!file) return
    if (!/\.glb$/i.test(file.name)) return toast.error('فقط فایل ‎.glb پذیرفته می‌شود.')
    setPending(true)
    try {
      onChange((await studioService.uploadModel(file)).url)
      toast.success('مدل سه‌بعدی بارگذاری شد', { description: 'با ذخیرهٔ محصول به آن وصل می‌شود.' })
    } catch (e) {
      toast.error('بارگذاری نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setPending(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-label font-semibold">مدل سه‌بعدی برای استودیوی چیدمان (اختیاری)</span>
      <div className="flex items-center gap-3 rounded-xl border border-border-soft bg-surface-soft p-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface text-brand-green"><Box className="size-5" aria-hidden /></span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-label font-semibold">{value ? 'مدل بارگذاری شده' : 'بدون مدل'}</span>
          <span className="text-caption text-text-muted">{value ? <bdi dir="ltr">{value.split('/').pop()}</bdi> : 'استودیو یک حجم ساده به اندازهٔ ابعاد محصول می‌سازد.'}</span>
        </span>
        <input ref={input} type="file" accept=".glb,model/gltf-binary" className="sr-only" aria-label="فایل مدل سه‌بعدی" onChange={(e) => void pick(e.target.files?.[0])} />
        <Button type="button" size="sm" variant="outline" onClick={() => input.current?.click()} disabled={pending}>
          {pending ? <Spinner data-icon="inline-start" /> : <Upload data-icon="inline-start" aria-hidden />} {value ? 'جایگزینی' : 'بارگذاری GLB'}
        </Button>
        {value && <Button type="button" size="icon" variant="ghost" onClick={() => onChange('')} aria-label="برداشتن مدل" className="text-error"><Trash2 aria-hidden /></Button>}
      </div>
      <p className="text-caption leading-relaxed text-text-muted max-sm:hidden">فایل GLB تا ۱۰ مگابایت، رو به جلو (محور +Z)، بدون فشرده‌سازی Draco. اندازه‌اش خودکار با ابعاد محصول تنظیم می‌شود؛ مدل را می‌توانید با ابزارهایی مثل Meshy یا Tripo از عکس محصول بسازید.</p>
    </div>
  )
}
