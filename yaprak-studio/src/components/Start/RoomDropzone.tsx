import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Camera, CircleCheck, ImageUp, TriangleAlert, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/Common'
import { gsap, prefersReducedMotion } from '@/lib/motion'
import { inspectPhoto } from '@/lib/roomPhoto'
import { useProjectStore } from '@/store/project.store'
import { cn } from '@/lib/utils'

const MAX_BYTES = 10 * 1024 * 1024

/** Drop, pick or shoot a photo of the room; shows it back with a short quality check. */
export function RoomDropzone() {
  const photo = useProjectStore((s) => s.photo)
  const setPhoto = useProjectStore((s) => s.setPhoto)
  const photoCheck = useProjectStore((s) => s.photoCheck)
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const previewRef = useRef<HTMLImageElement>(null)
  const [dragging, setDragging] = useState(false)
  const userPhoto = photo && !photo.isSample
  const hints = userPhoto ? photoCheck?.hints ?? [] : []

  useEffect(() => {
    if (!photo || !previewRef.current || prefersReducedMotion()) return
    gsap.fromTo(previewRef.current, { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: 0.7, ease: 'power3.out' })
  }, [photo])

  const acceptFile = (file: File | undefined) => {
    if (!file) return
    if (!/^image\/(png|jpe?g)$/.test(file.type)) return void toast.error('این فایل پذیرفته نمی‌شود', { description: 'عکس را با فرمت JPG یا PNG انتخاب کنید.' })
    if (file.size > MAX_BYTES) return void toast.error('حجم عکس زیاد است', { description: 'عکسی تا ۱۰ مگابایت انتخاب کنید.' })
    const url = URL.createObjectURL(file)
    setPhoto({ url, label: file.name, isSample: false, file }, 'پروژه‌ی جدید')
    // the light level is guessed from the picture so the customer does not have to answer it
    useProjectStore.getState().setPhotoCheck(null)
    void inspectPhoto(url).then((check) => {
      if (!check || useProjectStore.getState().photo?.url !== url) return
      useProjectStore.getState().setPhotoCheck(check)
      useProjectStore.getState().patchProfile({ naturalLight: check.light })
    })
  }

  return (
    <div id="upload" className="flex scroll-mt-24 flex-col gap-3">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); acceptFile(e.dataTransfer.files[0]) }}
        className={cn(
          '@container relative flex min-h-72 flex-col items-center justify-center gap-5 overflow-hidden rounded-[28px] border border-dashed p-6 text-center transition-[transform,background-color,border-color] duration-300 md:min-h-80',
          dragging ? 'scale-[1.01] border-brand-green bg-accent' : 'bg-weave border-champagne/60 bg-surface'
        )}
      >
        {userPhoto ? (
          <>
            <img ref={previewRef} src={photo.url} alt="عکس انتخاب‌شده" className="absolute inset-0 size-full object-cover" />
            <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1/3 animate-scan bg-gradient-to-b from-transparent via-white/40 to-transparent [animation-iteration-count:2]" />
            <Button variant="secondary" size="sm" className="relative mt-auto" onClick={() => fileRef.current?.click()}>تغییر عکس</Button>
          </>
        ) : (
          <>
            <span className="float-soft ring-pulse relative flex size-16 items-center justify-center rounded-full bg-accent text-brand-green">
              <Upload className="size-6" strokeWidth={1.5} aria-hidden />
            </span>
            <div className="flex flex-col gap-1.5">
              <h2 className="text-h3 font-bold">عکس اتاق را اینجا رها کنید</h2>
              <p className="text-caption text-text-muted">JPG یا PNG، تا ۱۰ مگابایت</p>
            </div>
            <div className="flex w-full flex-col justify-center gap-3 @lg:w-auto @lg:flex-row">
              <Button variant="primary" size="lg" className="btn-luxe" onClick={() => fileRef.current?.click()}><ImageUp data-icon="inline-start" aria-hidden /> انتخاب عکس</Button>
              <Button variant="secondary" size="lg" onClick={() => cameraRef.current?.click()}><Camera data-icon="inline-start" aria-hidden /> دوربین</Button>
            </div>
            <p className="max-w-80 text-caption leading-relaxed text-text-muted">عکس شما خصوصی می‌ماند و فقط برای ساخت همین پیش‌نمایش استفاده می‌شود. <Link to="/privacy" className="inline-flex min-h-11 items-center font-semibold text-brand-green hover:underline">حریم خصوصی</Link></p>
          </>
        )}
        <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => acceptFile(e.target.files?.[0])} />
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => acceptFile(e.target.files?.[0])} />
      </div>

      {userPhoto && photoCheck && (
        <div role="status" className={cn('flex items-start gap-3 rounded-2xl border p-4', hints.length ? 'border-warning/30 bg-warning/10' : 'border-success/30 bg-success/10')}>
          {hints.length ? <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden /> : <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />}
          <div className="flex flex-col gap-1 text-label">
            <p className="font-bold">{hints.length ? 'عکس قابل استفاده است، ولی می‌شود بهترش کرد' : 'عکس خوبی است؛ همین را ادامه می‌دهیم'}</p>
            {hints.map((h) => <p key={h} className="text-text-secondary">{h}</p>)}
          </div>
        </div>
      )}
    </div>
  )
}
