import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Camera, ChevronLeft } from 'lucide-react'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { ActionBar } from '@/components/Layout/ActionBar'
import { Button } from '@/components/Common'
import { CinemaHero } from '@/components/Start/CinemaHero'
import { FabricShowcase } from '@/components/Start/FabricShowcase'
import { FinalCta } from '@/components/Start/FinalCta'
import { HorizontalGallery } from '@/components/Start/HorizontalGallery'
import { Reveal } from '@/components/Start/Reveal'
import { RoomDropzone } from '@/components/Start/RoomDropzone'
import { SampleRail } from '@/components/Start/SampleRail'
import { ShowroomStrip } from '@/components/Start/ShowroomStrip'
import { SiteFooter } from '@/components/Start/SiteFooter'
import { Statement } from '@/components/Start/Statement'
import { StatsStrip } from '@/components/Start/StatsStrip'
import { StoryScroll } from '@/components/Start/StoryScroll'
import { projectService } from '@/services/project.service'
import { useCustomerStore } from '@/store/customer.store'
import { useProjectStore } from '@/store/project.store'
import type { SampleRoom } from '@/types/journey'
import { Eyebrow } from '@/components/Start/Eyebrow'

const wrap = 'mx-auto w-full max-w-7xl px-5 sm:px-10 lg:px-16'

export function UploadRoomPage() {
  const navigate = useNavigate()
  const photo = useProjectStore((s) => s.photo)
  const customer = useCustomerStore((s) => s.customer)
  const uploadRef = useRef<HTMLElement>(null)
  const samplesRef = useRef<HTMLDivElement>(null)
  const [samples, setSamples] = useState<SampleRoom[] | null>(null)

  useEffect(() => { projectService.getSampleRooms().then(setSamples) }, [])

  const goTo = (el: HTMLElement | null) => el?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })

  return (
    <CustomerShell step={1} variant="landing">
      <CinemaHero onUpload={() => goTo(uploadRef.current)} onSample={() => goTo(samplesRef.current)} />

      <div className="flex flex-col gap-28 pt-16 sm:gap-36 sm:pt-24">
        <section ref={uploadRef} aria-labelledby="up-h" className={`${wrap} flex scroll-mt-24 flex-col gap-10`}>
          {customer && (
            <Link to="/account#projects" className="flex items-center justify-between gap-3 rounded-full border border-border-soft bg-surface px-6 py-3 text-label transition-colors hover:bg-accent">
              <span className="font-semibold">{customer.name ? `${customer.name} عزیز، خوش برگشتید` : 'خوش برگشتید'}</span>
              <span className="flex items-center gap-1 text-brand-green">پروژه‌های من <ChevronLeft className="size-4" aria-hidden /></span>
            </Link>
          )}
          <Reveal className="flex flex-col gap-3">
            <Eyebrow icon={Camera}>از اینجا شروع کنید</Eyebrow>
            <h2 id="up-h" className="text-[30px] font-bold leading-[1.45] sm:text-[40px]">عکس اتاقتان را بگذارید</h2>
          </Reveal>
          <Reveal delay={80}><RoomDropzone /></Reveal>
          <div ref={samplesRef} className="flex scroll-mt-24 flex-col gap-5">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-h3 font-bold">عکس ندارید؟ یک اتاق آماده</h3>
            </div>
            <SampleRail samples={samples} />
          </div>
        </section>

        <Statement />
        <StoryScroll />
        <HorizontalGallery />
        <FabricShowcase />

        <div className="relative isolate py-4">
          <span aria-hidden className="bg-weave absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,transparent,black_20%,black_80%,transparent)]" />
          <div className={`${wrap} flex flex-col gap-16`}>
          <Reveal><StatsStrip /></Reveal>
          <ShowroomStrip />
          </div>
        </div>

        <FinalCta onUpload={() => goTo(uploadRef.current)} />

        <div className="relative isolate">
          <span aria-hidden className="bg-tufting absolute inset-0 -z-10 [mask-image:linear-gradient(to_top,black,transparent)]" />
          <div className={`${wrap} pb-10`}><SiteFooter /></div>
        </div>
      </div>

      {photo && (
        <ActionBar className="xl:hidden">
          <Button variant="primary" size="lg" onClick={() => navigate('/taste')} className="btn-silk w-full">ادامه</Button>
        </ActionBar>
      )}
      {photo && (
        <div className="fixed inset-x-0 bottom-8 z-40 mx-auto hidden w-fit xl:block">
          <div className="glass flex items-center gap-4 rounded-full py-2 pe-2 ps-2 shadow-[0_20px_50px_-20px_rgba(25,28,24,0.45)]">
            <img src={photo.url} alt="" className="size-11 rounded-full object-cover" />
            <span className="max-w-56 truncate text-label font-semibold">{photo.label}</span>
            <Button variant="primary" size="lg" onClick={() => navigate('/taste')} className="btn-silk rounded-full">ادامه</Button>
          </div>
        </div>
      )}
    </CustomerShell>
  )
}
