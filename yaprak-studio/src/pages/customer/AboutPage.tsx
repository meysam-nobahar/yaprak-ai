import { useNavigate } from 'react-router-dom'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { CinemaHero } from '@/components/Start/CinemaHero'
import { FabricShowcase } from '@/components/Start/FabricShowcase'
import { FinalCta } from '@/components/Start/FinalCta'
import { HorizontalGallery } from '@/components/Start/HorizontalGallery'
import { Reveal } from '@/components/Start/Reveal'
import { ShowroomStrip } from '@/components/Start/ShowroomStrip'
import { Statement } from '@/components/Start/Statement'
import { StatsStrip } from '@/components/Start/StatsStrip'
import { StoryScroll } from '@/components/Start/StoryScroll'

const wrap = 'mx-auto w-full max-w-7xl px-5 sm:px-10 lg:px-16'

/**
 * The story of Yaprak for whoever wants it: the cinematic hero, how it works, the fabrics, the numbers and both showrooms.
 * The home page stays a short app screen; every button here leads back to it.
 */
export function AboutPage() {
  const navigate = useNavigate()
  const start = () => navigate('/start')

  return (
    <CustomerShell step={0} heading="دربارهٔ یاپراک" variant="landing">
      <CinemaHero onUpload={start} onSample={start} />
      <div className="flex flex-col gap-28 pt-16 sm:gap-36 sm:pt-24">
        <Statement />
        <StoryScroll />
        <HorizontalGallery />
        <FabricShowcase />
        <div id="showrooms" className="relative isolate scroll-mt-24 py-4">
          <span aria-hidden className="bg-weave absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,transparent,black_20%,black_80%,transparent)]" />
          <div className={`${wrap} flex flex-col gap-16`}>
            <Reveal><StatsStrip /></Reveal>
            <ShowroomStrip />
          </div>
        </div>
        <FinalCta onUpload={start} />
      </div>
    </CustomerShell>
  )
}
