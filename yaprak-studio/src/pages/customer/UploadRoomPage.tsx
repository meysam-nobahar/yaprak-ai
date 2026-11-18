import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Camera, ChevronLeft, CircleCheck, ImagePlus, Layers, MapPin, PlayCircle, Sofa, TriangleAlert } from 'lucide-react'
import { InstallAppCard } from '@/components/Common/InstallApp'
import { Coach } from '@/components/Flow/Coach'
import { Onboarding } from '@/components/Customer/Onboarding'
import { useFlowNavigate } from '@/lib/flowNav'
import { onboardingSeen } from '@/lib/onboarding'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { FabricTile, SofaTile } from '@/components/Catalog/tiles'
import { SampleRail } from '@/components/Start/SampleRail'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { PICK_ROOM_EVENT, useRoomPhoto } from '@/hooks/useRoomPhoto'
import { catalogService } from '@/services/catalog.service'
import { projectService } from '@/services/project.service'
import { useCustomerStore } from '@/store/customer.store'
import { useProjectStore } from '@/store/project.store'
import { fabricThumb } from '@/lib/catalog'
import { isModular } from '@/lib/modular'
import { sceneOf } from '@/lib/scene'
import { toFa } from '@/utils/format'
import { BRANCHES } from '@/lib/brand'
import type { Fabric, Product } from '@/types/models'
import type { SampleRoom } from '@/types/journey'

const STEPS = [
  { icon: Camera, title: 'از اتاقتان عکس بگیرید', text: 'از همان گوشه‌ای که بیشتر می‌نشینید؛ با نور روز، بهتر هم می‌شود.' },
  { icon: Sofa, title: 'مبل و پارچه را انتخاب کنید', text: 'از مدل‌ها و پارچه‌های واقعی گالری، به اندازهٔ اتاق شما.' },
  { icon: Layers, title: 'مبل را در اتاقتان ببینید', text: 'جایش را روی عکس نشان دهید؛ مبل با نور و اندازهٔ واقعی می‌نشیند.' },
]

/** One block of the page: a quiet label, the heading, a line under it, and where it leads. */
function Block({ id, label, title, lead, action, children }: { id: string; label: string; title: string; lead?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section data-anim="block" aria-labelledby={id} className="flex flex-col gap-8 lg:gap-10">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="flex max-w-2xl flex-col gap-2">
          <p className="text-label font-semibold text-brass-ink">{label}</p>
          <h2 id={id} className="text-balance text-h1">{title}</h2>
          {lead && <p className="text-body-lg text-text-secondary">{lead}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

/**
 * The home page of the site: what Yaprak does and for whom, a way to begin at once (a photo of the room), the sofas and
 * cloths on offer, ready-made rooms to try, and what stands behind it. The brand's longer story lives on /about.
 */
export function UploadRoomPage() {
  const go = useFlowNavigate()
  const photo = useProjectStore((s) => s.photo)
  const photoCheck = useProjectStore((s) => s.photoCheck)
  const results = useProjectStore((s) => s.results)
  const customer = useCustomerStore((s) => s.customer)
  const accept = useRoomPhoto()
  // a chosen photo is the go-ahead: there is nothing more to confirm on this screen
  const pick = (file?: File) => { if (accept(file)) go('/studio') }
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const [samples, setSamples] = useState<SampleRoom[] | null>(null)
  const [products, setProducts] = useState<Product[] | null>(null)
  const [fabrics, setFabrics] = useState<Fabric[] | null>(null)
  // a first visit opens with the short introduction; someone who already built a picture has seen enough
  const [intro, setIntro] = useState(() => !onboardingSeen() && useProjectStore.getState().results.length === 0)

  useEffect(() => {
    projectService.getSampleRooms().then(setSamples)
    catalogService.getProducts().then(setProducts).catch(() => setProducts([]))
    catalogService.getFabrics().then(setFabrics).catch(() => setFabrics([]))
  }, [])

  // the bottom bar's «اتاق تازه» opens the picker when this screen is already showing
  useEffect(() => {
    const open = () => fileRef.current?.click()
    window.addEventListener(PICK_ROOM_EVENT, open)
    return () => window.removeEventListener(PICK_ROOM_EVENT, open)
  }, [])

  const latest = [...results].sort((a, b) => b.versionNumber - a.versionNumber)[0]
  const latestScene = latest ? sceneOf(latest) : []
  const productNames = useMemo(() => Object.fromEntries((products ?? []).map((x) => [x.id, x.name])), [products])
  const userPhoto = photo && !photo.isSample ? photo : null
  const hints = userPhoto ? photoCheck?.hints ?? [] : []
  const firstName = customer?.name?.trim().split(/\s+/)[0]

  // sofas to show: the ones that come in arrangements first, then the rest, eight in all
  const shownProducts = useMemo(() => [...(products ?? [])].sort((a, b) => Number(isModular(b)) - Number(isModular(a))).slice(0, 8), [products])
  const shownFabrics = useMemo(() => (fabrics ?? []).filter((f) => fabricThumb(f)).slice(0, 12), [fabrics])

  // the whole page leads to one thing: the photo of the room (a sofa picked here is remembered for the next screen)
  const start = (productId?: string) => {
    if (productId) useProjectStore.getState().selectProduct(productId)
    if (photo) go('/studio')
    else fileRef.current?.click()
  }

  const facts = [
    { n: products?.length, label: 'مدل مبل' },
    { n: fabrics?.length, label: 'پارچهٔ واقعی' },
    { n: BRANCHES.length, label: 'شوروم در تهران' },
  ]

  return (
    <CustomerShell step={0} heading="گالری مبل یاپراک" variant="landing">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-20 px-5 pb-10 pt-8 sm:px-8 lg:gap-28 lg:pt-14">
        {/* the first screen: what it is and the way in, centred, above one wide picture of what it does */}
        <section aria-labelledby="home-title" className="flex flex-col items-center gap-10 lg:gap-14">
          <div data-anim="head" className="flex max-w-3xl flex-col items-center gap-6 text-center">
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-border-soft bg-surface px-3.5 py-1.5 text-caption font-semibold text-text-secondary">
              <span className="size-1.5 rounded-full bg-brass-500" aria-hidden />
              {firstName ? `${firstName} عزیز، خوش آمدید` : 'گالری مبل یاپراک'}
            </p>
            <h1 id="home-title" className="text-balance text-display">
              {photo ? 'اتاقتان آماده است؛ حالا نوبت مبل است' : 'پیش از خرید، مبل را در خانهٔ خودتان ببینید'}
            </h1>
            <p className="max-w-xl text-body-lg leading-relaxed text-text-secondary">
              {photo ? 'ادامه بدهید تا مبل و پارچه را انتخاب کنید و در همین اتاق ببینید.' : 'یک عکس از اتاقتان کافی است؛ کمتر از یک دقیقه بعد، مبل را با نور و اندازهٔ واقعی می‌بینید.'}
            </p>

            {userPhoto && photoCheck && (
              <p role="status" className="flex max-w-lg items-start gap-2 rounded-xl border border-border-soft bg-surface p-3 text-start text-label text-text-secondary">
                {hints.length ? <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden /> : <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />}
                <span>{hints.length ? hints[0] : 'عکس خوبی است. با همین جلو می‌رویم.'}</span>
              </p>
            )}

            {photo ? (
              <div className="flex w-full max-w-md flex-col gap-3">
                <Button data-coach="home-continue" size="lg" className="w-full" onClick={() => go('/studio')}>ادامه با همین عکس <ArrowLeft aria-hidden /></Button>
                <div className="grid grid-cols-2 gap-3">
                  <Button variant="outline" size="lg" onClick={() => fileRef.current?.click()}><ImagePlus aria-hidden /> {photo.isSample ? 'عکس خودم' : 'عکس دیگر'}</Button>
                  <Button variant="outline" size="lg" onClick={() => cameraRef.current?.click()}><Camera aria-hidden /> دوربین</Button>
                </div>
              </div>
            ) : (
              <div data-coach="home-pick" className="flex w-full max-w-md flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
                <Button size="lg" className="sm:min-w-56" onClick={() => fileRef.current?.click()}><ImagePlus aria-hidden /> انتخاب عکس اتاق</Button>
                <Button variant="outline" size="lg" className="sm:min-w-40" onClick={() => cameraRef.current?.click()}><Camera aria-hidden /> دوربین</Button>
              </div>
            )}
            <p className="text-caption text-text-muted">عکس شما فقط برای ساخت همین تصویر به کار می‌رود. <Link to="/privacy" className="inline-flex min-h-6 items-center font-semibold text-brand-green hover:underline">حریم خصوصی</Link></p>

            <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => pick(e.target.files?.[0])} />
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} />
          </div>

          {/* the same room before and after: Yaprak's own picture until the customer has chosen theirs */}
          <div data-anim="block" className="flex w-full flex-col items-center">
            <div className="room-stage relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-ink shadow-media sm:aspect-[16/9] lg:aspect-[21/9]">
              <img
                src={photo?.url ?? '/images/result-compare.jpg'}
                fetchPriority="high"
                alt={photo ? (photo.isSample ? photo.label : 'عکس اتاق شما') : 'یک اتاق پیش و پس از گذاشتن مبل تازه'}
                className="absolute inset-0 size-full object-cover object-center"
              />
              {!photo && (
                <>
                  {/* the picture itself is drawn left to right (before, then after), so these two sit on its own sides */}
                  <span className="glass absolute left-3 top-3 inline-flex h-8 items-center rounded-full px-3.5 text-caption font-bold sm:left-5 sm:top-5">قبل</span>
                  <span className="glass absolute right-3 top-3 inline-flex h-8 items-center rounded-full px-3.5 text-caption font-bold sm:right-5 sm:top-5">بعد</span>
                </>
              )}
            </div>
            <dl className="glass-card relative z-10 -mt-8 grid w-[calc(100%-2rem)] max-w-2xl grid-cols-3 divide-x divide-x-reverse divide-border-soft rounded-xl py-4 sm:-mt-10 sm:py-5">
              {facts.map((f) => (
                <div key={f.label} className="flex flex-col items-center gap-0.5 px-2 text-center">
                  <dd className="order-1">{f.n === undefined ? <Skeleton className="h-7 w-10 rounded-md" /> : <span className="text-h2 font-bold tabular-nums">{toFa(f.n)}</span>}</dd>
                  <dt className="order-2 text-caption text-text-muted">{f.label}</dt>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* the design in progress */}
        {latest && (
          <Link to="/result" onClick={(e) => { e.preventDefault(); go('/result') }} data-anim="block" className="press group flex items-center gap-4 rounded-xl border border-border-soft bg-surface p-3 shadow-raised">
            <img src={latest.imageUrl} alt="" className="aspect-[4/3] w-24 shrink-0 rounded-md object-cover sm:w-32" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-caption font-semibold text-brass-ink">ادامهٔ طراحی شما</span>
              <span className="truncate text-body-lg font-bold">{latestScene[0]?.productName ?? latest.productName ?? productNames[latestScene[0]?.productId ?? latest.productId] ?? '…'}{latestScene.length > 1 ? ` و ${toFa(latestScene.length - 1)} قطعهٔ دیگر` : ''}</span>
              <span className="text-caption text-text-muted">نسخهٔ {toFa(latest.versionNumber)}</span>
            </span>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-leaf-soft text-brand-green"><ChevronLeft className="size-5" aria-hidden /></span>
          </Link>
        )}

        <Block id="how" label="چطور کار می‌کند" title="از عکس اتاق تا مبل در خانه، در سه قدم" action={<button type="button" onClick={() => setIntro(true)} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-label font-semibold text-brand-green hover:underline"><PlayCircle className="size-4" aria-hidden /> راهنمای کوتاه</button>}>
          <ol className="grid gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex flex-col gap-4 rounded-xl border border-border-soft bg-surface p-6 shadow-raised">
                <span className="flex items-center justify-between">
                  <span className="flex size-11 items-center justify-center rounded-full bg-leaf-soft text-brand-green"><s.icon className="size-5" strokeWidth={1.75} aria-hidden /></span>
                  <span className="text-h2 font-bold tabular-nums text-border-default" aria-hidden>{toFa(i + 1)}</span>
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-body-lg font-bold">{s.title}</span>
                  <span className="text-label font-normal leading-relaxed text-text-muted">{s.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </Block>

        <Block id="sofas" label="مبل‌های گالری" title="مدل‌هایی که می‌توانید در اتاقتان ببینید" lead="هر مبل را با اندازهٔ واقعی‌اش در عکس اتاق شما می‌گذاریم." action={<Button variant="outline" onClick={() => start()}>شروع با عکس اتاق من <ArrowLeft aria-hidden /></Button>}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {products === null
              ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="aspect-square w-full rounded-xl" />)
              : shownProducts.map((p) => <SofaTile key={p.id} product={p} selected={false} onOpen={() => start(p.id)} />)}
          </div>
        </Block>

        <Block id="fabrics" label="پارچه‌ها" title="بافتش را از نزدیک ببینید" lead="پارچه‌های واقعی گالری؛ هر کدام را روی مبل خودتان امتحان کنید." action={<Button variant="outline" onClick={() => start()}>امتحان روی مبل من <ArrowLeft aria-hidden /></Button>}>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-6">
            {fabrics === null
              ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="aspect-square w-full rounded-xl" />)
              : shownFabrics.map((f) => <FabricTile key={f.id} fabric={f} selected={false} onOpen={() => start()} />)}
          </div>
        </Block>

        <Block id="rooms" label="امتحان کنید" title="عکس دم دستتان نیست؟" lead="با یکی از این اتاق‌ها همه‌چیز را امتحان کنید.">
          <div data-coach="home-samples"><SampleRail samples={samples} onPicked={() => go('/studio')} /></div>
        </Block>

        <section data-anim="block" aria-labelledby="visit" className="grid overflow-hidden rounded-2xl border border-border-soft bg-surface shadow-raised lg:grid-cols-2">
          <img src="/images/brand/gallery-warm.webp" alt="" loading="lazy" className="aspect-[4/3] size-full object-cover lg:aspect-auto" />
          <div className="flex flex-col justify-center gap-5 p-6 sm:p-10">
            <p className="text-label font-semibold text-brass-ink">شوروم‌ها</p>
            <h2 id="visit" className="text-balance text-h1">مبل را از نزدیک هم ببینید</h2>
            <p className="text-body-lg text-text-secondary">پارچه‌ها و مبل‌ها در شوروم‌های یاپراک در تهران هستند؛ مشاوران ما کنارتان هستند.</p>
            <ul className="flex flex-col gap-2">
              {BRANCHES.map((b) => (
                <li key={b.id} className="flex items-center gap-3 text-label">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-leaf-soft text-brand-green"><MapPin className="size-[18px]" aria-hidden /></span>
                  <span className="flex min-w-0 flex-col"><span className="font-bold">{b.name}</span><span className="truncate text-caption text-text-muted">{b.area}</span></span>
                </li>
              ))}
            </ul>
            <Button asChild variant="outline" className="w-fit"><Link to="/about">دربارهٔ یاپراک <ArrowLeft aria-hidden /></Link></Button>
          </div>
        </section>

        <section data-anim="block" aria-labelledby="last" className="flex flex-col items-center gap-6 rounded-2xl bg-brand-green px-6 py-14 text-center text-white sm:px-12">
          <h2 id="last" className="max-w-xl text-balance text-h1">اتاقتان را همین حالا بفرستید</h2>
          <p className="max-w-md text-body-lg text-white/80">کمتر از یک دقیقه بعد، مبل را در خانهٔ خودتان می‌بینید.</p>
          <Button variant="light" size="lg" onClick={() => start()}><ImagePlus aria-hidden /> انتخاب عکس اتاق</Button>
        </section>

        <InstallAppCard className="shadow-raised" />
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
