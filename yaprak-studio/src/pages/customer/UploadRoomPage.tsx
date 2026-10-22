import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { Button } from '@/components/Common'
import { FabricShowcase } from '@/components/Start/FabricShowcase'
import { IdeaMosaic } from '@/components/Start/IdeaMosaic'
import { JourneySteps } from '@/components/Start/JourneySteps'
import { Reveal } from '@/components/Start/Reveal'
import { RoomDropzone } from '@/components/Start/RoomDropzone'
import { SampleRail } from '@/components/Start/SampleRail'
import { ShowroomStrip } from '@/components/Start/ShowroomStrip'
import { SiteFooter } from '@/components/Start/SiteFooter'
import { StartHero } from '@/components/Start/StartHero'
import { StatsStrip } from '@/components/Start/StatsStrip'
import { projectService } from '@/services/project.service'
import { useCustomerStore } from '@/store/customer.store'
import { useProjectStore } from '@/store/project.store'
import type { SampleRoom } from '@/types/journey'

export function UploadRoomPage() {
  const navigate = useNavigate()
  const photo = useProjectStore((s) => s.photo)
  const customer = useCustomerStore((s) => s.customer)
  const uploadRef = useRef<HTMLDivElement>(null)
  const samplesRef = useRef<HTMLElement>(null)
  const [samples, setSamples] = useState<SampleRoom[] | null>(null)

  useEffect(() => { projectService.getSampleRooms().then(setSamples) }, [])

  const goTo = (el: HTMLElement | null) => el?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })

  return (
    <CustomerShell step={1} variant="landing">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-16 sm:gap-20">
        {customer && (
          <Link to="/account#projects" data-anim="head" className="flex items-center justify-between gap-3 rounded-2xl border border-border-soft bg-surface px-5 py-3 text-label transition-colors hover:bg-accent">
            <span className="font-semibold">{customer.name ? `${customer.name} عزیز، خوش آمدید` : 'خوش آمدید'}</span>
            <span className="flex items-center gap-1 text-brand-green">پروژه‌های من <ChevronLeft className="size-4" aria-hidden /></span>
          </Link>
        )}

        <StartHero onUpload={() => goTo(uploadRef.current)} onSample={() => goTo(samplesRef.current)} />

        <div ref={uploadRef}><RoomDropzone /></div>

        <section ref={samplesRef} className="flex scroll-mt-24 flex-col gap-5" aria-labelledby="samples-h">
          <div className="flex flex-col gap-1">
            <h2 id="samples-h" className="text-h2 font-extrabold tracking-tight">عکس ندارید؟</h2>
            <p className="text-label text-text-secondary">از یک اتاق آماده شروع کنید.</p>
          </div>
          <SampleRail samples={samples} />
        </section>

        <Reveal as="section" className="flex flex-col gap-5">
          <h2 className="text-h2 font-extrabold tracking-tight">سه قدم تا اتاق رؤیایی</h2>
          <JourneySteps />
        </Reveal>

        <IdeaMosaic />
        <FabricShowcase />
        <Reveal><StatsStrip /></Reveal>
        <ShowroomStrip />

        <Reveal className="flex flex-col items-center gap-5 rounded-[32px] bg-brand-green px-6 py-14 text-center text-white">
          <h2 className="text-h1 font-extrabold tracking-tight">اتاقتان منتظر است.</h2>
          <Button variant="secondary" size="lg" onClick={() => goTo(uploadRef.current)} className="bg-white text-brand-green hover:bg-white/90">عکس اتاق را بگذارید</Button>
        </Reveal>

        <SiteFooter />
      </div>

      {photo && (
        <ActionBar>
          <Button variant="primary" size="lg" onClick={() => navigate('/taste')} className="w-full xl:w-auto xl:min-w-56">ادامه</Button>
        </ActionBar>
      )}
    </CustomerShell>
  )
}
