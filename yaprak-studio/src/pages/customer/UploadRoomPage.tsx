import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { customerAuthService } from '@/services/customerAuth.service'
import { Camera, ChevronLeft, CircleCheck, TriangleAlert, ImageUp, Lock, Maximize, ShieldCheck, Sun, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { PageHeading } from '@/components/Layout/PageHeading'
import { Button, Caption, H3 } from '@/components/Common'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { projectService } from '@/services/project.service'
import { API_ENABLED } from '@/lib/api'
import { useProjectStore } from '@/store/project.store'
import { gsap, popOnce, prefersReducedMotion } from '@/lib/motion'
import { inspectPhoto } from '@/lib/roomPhoto'
import type { ProjectSummary, SampleRoom } from '@/types/journey'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

const MAX_BYTES = 10 * 1024 * 1024

const STEPS = [
  { title: 'عکس اتاق‌تان را بدهید', text: 'یک عکس ساده با گوشی کافی است.' },
  { title: 'دو انتخاب بکنید', text: 'نوع فضا و حال‌وهوایی که دوست دارید.' },
  { title: 'مبل را در اتاق خودتان ببینید', text: 'سه پیشنهاد مناسب شما، با پارچه‌ی دلخواه.' },
]

const TIPS = [
  { icon: Camera, title: 'از روبه‌رو عکس بگیرید', text: 'مبل کامل در کادر باشد.' },
  { icon: Maximize, title: 'کل فضا دیده شود', text: 'پیشنهادها دقیق‌تر می‌شوند.' },
  { icon: Sun, title: 'نور روز، بدون فلاش', text: 'رنگ‌ها درست‌تر دیده می‌شوند.' },
  { icon: ShieldCheck, title: 'بدون وسایل شخصی', text: 'حریم شما محفوظ می‌ماند.' },
]

export function UploadRoomPage() {
  const navigate = useNavigate()
  const [retention, setRetention] = useState(0)
  useEffect(() => { customerAuthService.config().then((c) => setRetention(c.guestRetentionDays ?? 0)).catch(() => undefined) }, [])
  const photo = useProjectStore((s) => s.photo)
  const setPhoto = useProjectStore((s) => s.setPhoto)
  const photoCheck = useProjectStore((s) => s.photoCheck)
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const previewRef = useRef<HTMLImageElement>(null)
  const [samples, setSamples] = useState<SampleRoom[] | null>(null)
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    projectService.getSampleRooms().then(setSamples)
    projectService.getRecentProjects().then(setProjects)
  }, [])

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

  const userPhoto = photo && !photo.isSample
  const pickSample = (s: SampleRoom, el: HTMLElement) => {
    setPhoto({ url: s.image, label: s.title, isSample: true }, s.title)
    useProjectStore.getState().setPhotoCheck(null)
    popOnce(el)
  }
  const hints = userPhoto ? photoCheck?.hints ?? [] : []

  return (
    <CustomerShell step={1}>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-8">
        <div className="flex min-w-0 flex-col gap-6">
          <PageHeading
            eyebrow="پروژه‌ی جدید"
            title="عکس اتاق نشیمن‌تان را بارگذاری کنید"
            description="با یک عکس از فضا، مبل و پارچه‌ی مناسب سبک زندگی شما را پیشنهاد می‌دهیم."
          />

          <div data-anim="block" className="grid gap-4 md:grid-cols-2">
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); acceptFile(e.dataTransfer.files[0]) }}
              className={cn(
                '@container relative flex min-h-64 transition-[transform,background-color,border-color] duration-200 flex-col items-center justify-center gap-4 overflow-hidden rounded-xl border-2 border-dashed p-6 text-center transition-colors md:min-h-80',
                dragging ? 'scale-[1.01] border-brand-green bg-accent' : 'border-border bg-surface/70 backdrop-blur-sm'
              )}
            >
              {userPhoto ? (
                <>
                  <img ref={previewRef} src={photo.url} alt="عکس انتخاب‌شده" className="absolute inset-0 size-full object-cover" />
                  <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1/3 animate-scan bg-gradient-to-b from-transparent via-white/40 to-transparent [animation-iteration-count:2]" />
                  <Button variant="secondary" size="sm" className="relative mt-auto" onClick={() => fileRef.current?.click()}>
                    تغییر عکس
                  </Button>
                </>
              ) : (
                <>
                  <span className="float-soft ring-pulse relative flex size-16 items-center justify-center rounded-full bg-surface text-brand-green shadow-sm">
                    <Upload className="size-6" strokeWidth={1.6} aria-hidden />
                  </span>
                  <div className="flex flex-col gap-2">
                    <H3>عکس را اینجا رها کنید</H3>
                    <Caption>JPG یا PNG، حداکثر ۱۰ مگابایت</Caption>
                    <Caption className="mx-auto max-w-72 text-[11px] leading-relaxed">عکس شما فقط برای ساخت پیش‌نمایش به سرویس هوش مصنوعی (OpenRouter و مدل‌های Google/OpenAI) ارسال می‌شود. <Link to="/privacy" className="font-semibold text-brand-green hover:underline">جزئیات حریم خصوصی</Link></Caption>
                  </div>
                  <div className="flex w-full flex-col justify-center gap-3 @lg:w-auto @lg:flex-row">
                    <Button variant="primary" onClick={() => fileRef.current?.click()}>
                      <ImageUp data-icon="inline-start" aria-hidden /> انتخاب عکس از دستگاه
                    </Button>
                    <Button variant="secondary" onClick={() => cameraRef.current?.click()}>
                      <Camera data-icon="inline-start" aria-hidden /> گرفتن عکس با دوربین
                    </Button>
                  </div>
                </>
              )}
              <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => acceptFile(e.target.files?.[0])} />
              <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => acceptFile(e.target.files?.[0])} />
            </div>

            <div className="hidden min-h-64 flex-col gap-3 rounded-xl border border-border-soft bg-surface/70 p-4 backdrop-blur-sm md:flex">
              <div className="flex flex-col gap-1">
                <h2 className="text-body-lg font-bold">عکس ندارید؟ از یک اتاق آماده شروع کنید</h2>
                <Caption>همین حالا امتحان کنید؛ بعداً با عکس خودتان هم می‌توانید.</Caption>
              </div>
              <div className="flex flex-1 flex-col gap-2">
                {samples === null
                  ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-16 rounded-lg" />)
                  : samples.map((s) => {
                      const selected = photo?.isSample && photo.url === s.image
                      return (
                        <button
                          key={s.id}
                          type="button"
                          aria-pressed={Boolean(selected)}
                          onClick={(e) => pickSample(s, e.currentTarget)}
                          className={cn('lift flex cursor-pointer items-center gap-3 rounded-lg border bg-surface p-2 text-start', selected ? 'border-2 border-brand-green' : 'border-border-soft')}
                        >
                          <img src={s.image} alt="" className="h-14 w-24 shrink-0 rounded-md object-cover" />
                          <span className="flex min-w-0 flex-col gap-0.5">
                            <span className="truncate text-label font-bold">{s.title}</span>
                            <span className="truncate text-caption text-text-muted">{s.subtitle}</span>
                          </span>
                        </button>
                      )
                    })}
              </div>
            </div>
          </div>

          {userPhoto && photoCheck && (
            <div role="status" className={cn('flex items-start gap-3 rounded-xl border p-4', hints.length ? 'border-warning/30 bg-warning/10' : 'border-success/30 bg-success/10')}>
              {hints.length ? <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden /> : <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />}
              <div className="flex flex-col gap-1 text-label">
                <p className="font-bold">{hints.length ? 'عکس قابل استفاده است، ولی می‌شود بهترش کرد' : 'عکس خوبی است؛ همین را ادامه می‌دهیم'}</p>
                {hints.map((h) => <p key={h} className="text-text-secondary">{h}</p>)}
              </div>
            </div>
          )}

          <Card data-anim="block" className="grid grid-cols-2 gap-0 py-0 lg:grid-cols-4">
            {TIPS.map((t, i) => (
              <div key={t.title} className={cn('flex items-start gap-3 p-4', i % 2 === 1 && 'border-s border-border-soft', i > 1 && 'border-t border-border-soft lg:border-t-0', i > 0 && 'lg:border-s')}>
                <t.icon className="mt-1 size-5 shrink-0 text-text-secondary" strokeWidth={1.6} aria-hidden />
                <div className="flex flex-col gap-1">
                  <p className="text-label font-bold">{t.title}</p>
                  <Caption>{t.text}</Caption>
                </div>
              </div>
            ))}
          </Card>

          <section data-anim="block" className="flex flex-col gap-4 md:hidden">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <H3>یا از یک اتاق آماده شروع کنید</H3>
            </div>
            <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0">
              {samples === null
                ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-52 w-[72%] shrink-0 rounded-lg sm:w-auto" />)
                : samples.map((s) => {
                    const selected = photo?.isSample && photo.url === s.image
                    return (
                      <button
                        key={s.id}
                        type="button"
                        aria-pressed={Boolean(selected)}
                        onClick={(e) => {
                          setPhoto({ url: s.image, label: s.title, isSample: true }, s.title)
                          popOnce(e.currentTarget)
                        }}
                        className={cn(
                          'lift w-[72%] shrink-0 snap-start cursor-pointer overflow-hidden rounded-lg border bg-surface text-start sm:w-auto',
                          selected ? 'border-2 border-brand-green' : 'border-border-soft'
                        )}
                      >
                        <div className="relative">
                          <img src={s.image} alt="" className="h-36 w-full object-cover" />
                        </div>
                        <div className="flex flex-col gap-1 p-4">
                          <p className="text-body-lg font-bold">{s.title}</p>
                          <Caption>{s.subtitle}</Caption>
                        </div>
                      </button>
                    )
                  })}
            </div>
          </section>

        <ActionBar className="xl:items-start">
          <Button variant="primary" size="lg" disabled={!photo} onClick={() => navigate('/taste')} className="w-full xl:w-auto xl:min-w-56">
            ادامه
          </Button>
          {!photo && <p className="text-center text-caption text-text-muted xl:hidden">برای ادامه، یک عکس یا اتاق آماده انتخاب کنید.</p>}
        </ActionBar>
        </div>

        <aside data-anim="aside" className="flex flex-col gap-4 xl:gap-5">
          {!API_ENABLED && (
          <Card className="gap-0 overflow-hidden py-0">
            <h2 className="p-4 text-h3 font-bold sm:p-5">ادامه‌ی پروژه‌ها</h2>
            <ul className="divide-y divide-border-soft border-t border-border-soft">
              {projects === null
                ? Array.from({ length: 2 }, (_, i) => (
                    <li key={i} className="flex gap-4 p-4">
                      <Skeleton className="size-20 rounded-sm" />
                      <div className="flex flex-1 flex-col gap-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/3" /></div>
                    </li>
                  ))
                : projects.map((p) => (
                    <li key={p.id}>
                      <Link to={p.resumePath} className="flex items-center gap-4 p-4 transition-colors hover:bg-surface-soft">
                        <img src={p.image} alt="" className="size-20 shrink-0 rounded-sm object-cover" />
                        <div className="flex min-w-0 flex-1 flex-col gap-2">
                          <p className="truncate text-body-lg font-bold">{p.title}</p>
                          <Badge variant={p.statusTone === 'progress' ? 'secondary' : 'outline'} className="w-fit">{p.statusLabel}</Badge>
                          <div className="h-1 rounded-full bg-border-soft" role="progressbar" aria-valuenow={p.progressPercent} aria-valuemin={0} aria-valuemax={100}>
                            <div className="h-1 rounded-full bg-brand-green-secondary" style={{ width: `${p.progressPercent}%` }} />
                          </div>
                          <Caption className="text-[11px]">{p.progressLabel}</Caption>
                        </div>
                        <ChevronLeft className="size-5 shrink-0 text-text-secondary" aria-hidden />
                      </Link>
                    </li>
                  ))}
            </ul>
          </Card>
          )}

          <Card className="hidden gap-4 p-5 xl:flex">
            <h2 className="text-body-lg font-bold">چطور کار می‌کند؟</h2>
            <ol className="flex flex-col gap-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex items-start gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-label font-bold text-brand-green">{toFa(i + 1)}</span>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-label font-bold">{s.title}</span>
                    <Caption className="leading-relaxed">{s.text}</Caption>
                  </span>
                </li>
              ))}
            </ol>
          </Card>

          <Card className="flex-row items-center gap-4 bg-surface-soft p-4 sm:p-5">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <p className="flex items-center gap-2 text-body-lg font-bold"><Lock className="size-[18px]" aria-hidden /> حریم خصوصی شما</p>
              <Caption className="leading-relaxed">عکس‌ها فقط برای ساخت پیش‌نمایش همین پروژه استفاده می‌شوند و فروخته یا با کسی به اشتراک گذاشته نمی‌شوند. {retention ? `اگر ثبت‌نام نکنید، عکس‌ها بعد از ${toFa(retention)} روز پاک می‌شوند؛ ` : ''}اگر ثبت‌نام کنید هر زمان از «حساب من» همه‌چیز را پاک می‌کنید. <Link to="/privacy" className="font-semibold text-brand-green hover:underline">متن کامل</Link></Caption>
            </div>
            <img src="/images/sample-minimal.jpg" alt="" className="hidden h-28 w-24 shrink-0 rounded-sm object-cover sm:block" />
          </Card>
        </aside>
      </div>

    </CustomerShell>
  )
}
