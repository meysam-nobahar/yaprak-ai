import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Camera, ChevronLeft, CircleCheck, ImagePlus, Layers, PlayCircle, Sofa, TriangleAlert } from 'lucide-react'
import { InstallAppCard } from '@/components/Common/InstallApp'
import { Coach } from '@/components/Flow/Coach'
import { Onboarding } from '@/components/Customer/Onboarding'
import { useFlowNavigate } from '@/lib/flowNav'
import { onboardingSeen } from '@/lib/onboarding'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { Logo } from '@/components/Common/Logo'
import { SampleRail } from '@/components/Start/SampleRail'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { PICK_ROOM_EVENT, useRoomPhoto } from '@/hooks/useRoomPhoto'
import { catalogService } from '@/services/catalog.service'
import { projectService } from '@/services/project.service'
import { useCustomerStore } from '@/store/customer.store'
import { useProjectStore } from '@/store/project.store'
import { sceneOf } from '@/lib/scene'
import { toFa } from '@/utils/format'
import { BRANCHES } from '@/lib/brand'
import type { SampleRoom } from '@/types/journey'

const STEPS = [
  { icon: Camera, title: 'از اتاقتان عکس بگیرید', text: 'از همان گوشه‌ای که بیشتر می‌نشینید؛ با نور روز، بهتر هم می‌شود.' },
  { icon: Sofa, title: 'مبل و پارچه را انتخاب کنید', text: 'از مدل‌ها و پارچه‌های واقعی گالری، به اندازهٔ اتاق شما.' },
  { icon: Layers, title: 'خانه‌تان را بچینید', text: 'مبل دیگری را اضافه کنید و جایش را روی عکس نشان دهید.' },
]

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section data-anim="block" aria-label={title} className="flex flex-col gap-3">
      <header className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="text-h3 font-bold">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  )
}

/**
 * The home screen, as an app opens: the room filling the top of the screen, one thing to do, the design in progress when
 * there is one, ready-made rooms, how it works and what stands behind it. The brand's story lives on /about.
 */
export function UploadRoomPage() {
  const go = useFlowNavigate()
  const photo = useProjectStore((s) => s.photo)
  const photoCheck = useProjectStore((s) => s.photoCheck)
  const results = useProjectStore((s) => s.results)
  const customer = useCustomerStore((s) => s.customer)
  const accept = useRoomPhoto()
  // a chosen photo is the go-ahead: there is nothing more to confirm on this screen
  const pick = (file?: File) => { if (accept(file)) go('/taste') }
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const [samples, setSamples] = useState<SampleRoom[] | null>(null)
  const [counts, setCounts] = useState<{ products?: number; fabrics?: number }>({})
  const [productNames, setProductNames] = useState<Record<string, string>>({})
  // a first visit opens with the short introduction; someone who already built a picture has seen enough
  const [intro, setIntro] = useState(() => !onboardingSeen() && useProjectStore.getState().results.length === 0)

  useEffect(() => {
    projectService.getSampleRooms().then(setSamples)
    catalogService.getProducts().then((p) => { setCounts((c) => ({ ...c, products: p.length })); setProductNames(Object.fromEntries(p.map((x) => [x.id, x.name]))) }).catch(() => undefined)
    catalogService.getFabrics().then((f) => setCounts((c) => ({ ...c, fabrics: f.length }))).catch(() => undefined)
  }, [])

  // the bottom bar's «اتاق تازه» opens the picker when this screen is already showing
  useEffect(() => {
    const open = () => fileRef.current?.click()
    window.addEventListener(PICK_ROOM_EVENT, open)
    return () => window.removeEventListener(PICK_ROOM_EVENT, open)
  }, [])

  const latest = [...results].sort((a, b) => b.versionNumber - a.versionNumber)[0]
  const latestScene = latest ? sceneOf(latest) : []
  const userPhoto = photo && !photo.isSample ? photo : null
  const hints = userPhoto ? photoCheck?.hints ?? [] : []
  const firstName = customer?.name?.trim().split(/\s+/)[0]

  const facts = [
    { n: counts.products, label: 'مدل مبل' },
    { n: counts.fabrics, label: 'پارچهٔ واقعی' },
    { n: BRANCHES.length, label: 'شوروم در تهران' },
  ]

  return (
    <CustomerShell step={1} variant="app">
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* the room fills the screen: a photograph of Yaprak's own, until it is the customer's */}
        <div className={`room-stage sticky top-0 z-0 min-h-72 w-full h-[56dvh] overflow-hidden bg-ink lg:h-dvh`}>
          <img
            src={photo?.url ?? '/images/brand/home-hero.webp'}
            srcSet={photo ? undefined : '/images/brand/home-hero-sm.webp 720w, /images/brand/home-hero.webp 1120w'}
            sizes="(min-width: 1024px) 48vw, 100vw"
            fetchPriority="high"
            alt={photo ? (photo.isSample ? photo.label : 'عکس اتاق شما') : ''}
            className="absolute inset-0 size-full object-cover"
          />
        </div>

        <div className="relative z-10 -mt-7 flex w-full flex-col gap-9 room-sheet rounded-t-[1.75rem] px-4 pb-10 pt-6 shadow-[0_-12px_32px_rgba(0,0,0,0.14)] sm:px-8 lg:mx-auto lg:mt-0 lg:max-w-2xl lg:rounded-none lg:bg-transparent lg:backdrop-blur-none lg:px-10 lg:pb-16 lg:pt-28 lg:shadow-none xl:px-14">
          <section aria-labelledby="home-title" data-anim="head" className="flex flex-col gap-4">
            <p className="text-label font-semibold text-brass-ink">{firstName ? `${firstName} عزیز، خوش آمدید` : 'گالری مبل یاپراک'}</p>
            <h1 id="home-title" className="text-balance text-h1">
              {photo ? <>اتاقتان آماده است؛ <span className="text-brand-gradient">حالا نوبت مبل است</span></> : <>پیش از خرید، مبل را <span className="text-brand-gradient">در خانهٔ خودتان</span> ببینید</>}
            </h1>
            {!photo && <p className="max-w-lg text-body-lg leading-relaxed text-text-secondary">یک عکس از اتاقتان کافی است؛ کمتر از یک دقیقه بعد، مبل را با نور و اندازهٔ واقعی می‌بینید.</p>}

            {userPhoto && photoCheck && (
              <p role="status" className="flex items-start gap-2 rounded-xl bg-surface p-3 text-label text-text-secondary shadow-raised">
                {hints.length ? <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden /> : <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />}
                <span>{hints.length ? hints[0] : 'عکس خوبی است. با همین جلو می‌رویم.'}</span>
              </p>
            )}

            {photo ? (
              <div className="flex flex-col gap-2 sm:max-w-md">
                <Button data-coach="home-continue" size="lg" className="w-full" onClick={() => go('/taste')}>ادامه با همین عکس <ArrowLeft aria-hidden /></Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" size="lg" onClick={() => fileRef.current?.click()}><ImagePlus aria-hidden /> {photo.isSample ? 'عکس خودم' : 'عکس دیگر'}</Button>
                  <Button variant="outline" size="lg" onClick={() => cameraRef.current?.click()}><Camera aria-hidden /> دوربین</Button>
                </div>
              </div>
            ) : (
              <div data-coach="home-pick" className="flex gap-2 sm:max-w-md">
                <Button size="lg" className="flex-1" onClick={() => fileRef.current?.click()}><ImagePlus aria-hidden /> انتخاب عکس اتاق</Button>
                <Button variant="outline" size="lg" onClick={() => cameraRef.current?.click()}><Camera aria-hidden /> دوربین</Button>
              </div>
            )}
            <p className="text-caption text-text-muted">عکس شما فقط برای ساخت همین تصویر به کار می‌رود. <Link to="/privacy" className="inline-flex min-h-6 items-center font-semibold text-brand-green hover:underline">حریم خصوصی</Link></p>

            <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => pick(e.target.files?.[0])} />
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} />
          </section>

          {/* the design in progress */}
          {latest && (
            <Link to="/result" onClick={(e) => { e.preventDefault(); go('/result') }} data-anim="block" className="press group flex items-center gap-4 rounded-2xl border border-border-soft bg-surface p-3 shadow-raised">
              <img src={latest.imageUrl} alt="" className="aspect-[4/3] w-24 shrink-0 rounded-xl object-cover sm:w-32" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-caption font-semibold text-brass-ink">ادامهٔ طراحی شما</span>
                <span className="truncate text-body-lg font-bold">{latestScene[0]?.productName ?? latest.productName ?? productNames[latestScene[0]?.productId ?? latest.productId] ?? '…'}{latestScene.length > 1 ? ` و ${toFa(latestScene.length - 1)} قطعهٔ دیگر` : ''}</span>
                <span className="text-caption text-text-muted">نسخهٔ {toFa(latest.versionNumber)}</span>
              </span>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-leaf-soft text-brand-green transition-transform group-hover:-translate-x-0.5"><ChevronLeft className="size-5" aria-hidden /></span>
            </Link>
          )}

          <Section title="عکس دم دستتان نیست؟">
            <p className="-mt-2 text-label font-normal text-text-muted">با یکی از این اتاق‌ها امتحان کنید.</p>
            <div data-coach="home-samples"><SampleRail samples={samples} onPicked={(s) => go(s.size ? '/studio' : '/taste')} /></div>
          </Section>

          <Section title="چطور کار می‌کند؟" action={<button type="button" onClick={() => setIntro(true)} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-label font-semibold text-brand-green hover:underline"><PlayCircle className="size-4" aria-hidden /> راهنمای کوتاه</button>}>
            <ol className="flex flex-col divide-y divide-border-soft rounded-2xl border border-border-soft bg-surface shadow-raised">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex items-start gap-3.5 p-4">
                  <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-leaf-soft text-brand-green">
                    <s.icon className="size-5" strokeWidth={1.75} aria-hidden />
                    <span aria-hidden className="absolute -end-1 -top-1 flex size-5 items-center justify-center rounded-full bg-brand-green text-caption font-bold leading-none text-white">{toFa(i + 1)}</span>
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-body font-bold">{s.title}</span>
                    <span className="text-label font-normal leading-relaxed text-text-muted">{s.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </Section>

          <section data-anim="block" aria-label="یاپراک در یک نگاه" className="grid grid-cols-3 divide-x divide-x-reverse divide-border-soft rounded-2xl bg-surface-soft py-4">
            {facts.map((f) => (
              <div key={f.label} className="flex flex-col items-center gap-0.5 px-2 text-center">
                {f.n === undefined ? <Skeleton className="h-7 w-10 rounded-lg" /> : <span className="text-h2 font-bold tabular-nums text-brand-ink">{toFa(f.n)}</span>}
                <span className="text-caption text-text-muted">{f.label}</span>
              </div>
            ))}
          </section>

          <InstallAppCard className="shadow-raised" />

          <Link to="/about" data-anim="block" className="press flex items-center justify-between gap-4 rounded-2xl border border-border-soft bg-surface p-4">
            <span className="flex min-w-0 items-center gap-4">
              <Logo className="h-6" alt="" />
              <span className="flex min-w-0 flex-col">
                <span className="text-label font-bold">دربارهٔ یاپراک و شوروم‌ها</span>
                <span className="truncate text-caption text-text-muted">داستان ما، پارچه‌ها و نشانی شعبه‌ها</span>
              </span>
            </span>
            <ChevronLeft className="size-5 shrink-0 text-text-muted" aria-hidden />
          </Link>
        </div>
      </div>

      {intro && <Onboarding onDone={() => setIntro(false)} />}
      <Coach
        id="home"
        auto={false}
        enabled={!intro}
        steps={photo ? [
          { target: 'home-continue', title: 'ادامه بدهید', text: 'عکس اتاقتان آماده است. این دکمه شما را به قدم بعدی می‌برد.', gesture: 'tap', interactive: true, advanceOnClick: true },
        ] : [
          { target: 'home-pick', title: 'از اتاقتان یک عکس بگذارید', text: 'از گالری گوشی انتخاب کنید، یا با «دوربین» همین حالا عکس بگیرید.', gesture: 'tap', gestureAt: { x: 0.7, y: 0.5 }, interactive: true, advanceOnClick: true },
          { target: 'home-samples', title: 'عکس دم دستتان نیست؟', text: 'یکی از این اتاق‌های آماده را بزنید و همه‌چیز را امتحان کنید.', gesture: 'tap', gestureAt: { x: 0.8, y: 0.5 }, interactive: true },
        ]}
      />
    </CustomerShell>
  )
}
