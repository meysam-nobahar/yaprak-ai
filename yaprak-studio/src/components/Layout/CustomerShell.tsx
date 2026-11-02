import { useRef } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, MessageCircle } from 'lucide-react'
import { Logo } from '@/components/Common/Logo'
import { AccountMenu } from '@/components/Layout/AccountMenu'
import { JOURNEY_STEPS, JourneyStepper } from '@/components/Layout/JourneyStepper'
import { MobileNav } from '@/components/Layout/MobileNav'
import { ChatDock, useUnreadChat } from '@/components/Customer/ChatDock'
import { SiteFooter } from '@/components/Start/SiteFooter'
import { useFreeQuota } from '@/hooks/useFreeQuota'
import { AuthDialog } from '@/components/Customer/AuthDialog'
import { useChatDock } from '@/store/chatDock.store'
import { cn } from '@/lib/utils'
import { gsap, prefersReducedMotion, useGSAP, usePageEnter } from '@/lib/motion'
import { toFa } from '@/utils/format'

interface CustomerShellProps {
  /** 0 = a page outside the journey (the account page): no step bar. */
  step: 0 | 1 | 2 | 3 | 4
  /** Heading shown in the phone header on pages outside the journey. */
  heading?: string
  children: ReactNode
  /** Where the header back button goes. Defaults to the previous step. */
  backTo?: string
  /** "studio" fills the phone viewport edge to edge (photo + sheet); "landing" is the full-bleed start page. */
  variant?: 'default' | 'studio' | 'landing'
}

/** "2 free previews left" for visitors, so the limit is never a surprise. */
function QuotaPill() {
  const quota = useFreeQuota()
  if (!quota) return null
  return (
    <Link to="/account" dir="rtl" className="hidden h-11 items-center gap-2 whitespace-nowrap rounded-full border border-border-soft bg-surface/70 px-4 text-label font-semibold transition-colors hover:bg-accent lg:flex">
      <span className={cn('size-2 rounded-full', quota.left > 0 ? 'bg-brand-green-secondary' : 'bg-warning')} aria-hidden />
      {quota.left > 0 ? `${toFa(quota.left)} ساخت رایگان` : 'ساخت رایگان تمام شد'}
    </Link>
  )
}

/** Chat lives in the header, where it never covers the page or its main button. */
function ChatButton({ hideOnPhone }: { hideOnPhone: boolean }) {
  const unread = useUnreadChat()
  const setOpen = useChatDock((s) => s.setOpen)
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label={unread ? `گفتگو با یاپراک، ${toFa(unread)} پیام تازه` : 'گفتگو با یاپراک'}
      className={cn('relative flex size-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-border-soft bg-surface/70 text-text-primary transition-colors hover:bg-accent lg:w-auto lg:px-4', hideOnPhone && 'max-md:hidden')}
    >
      <MessageCircle className="size-[18px]" strokeWidth={1.6} aria-hidden />
      <span dir="rtl" className="hidden text-label font-semibold lg:inline">گفتگو</span>
      {unread > 0 && <span className="absolute -end-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-warning px-1 text-caption font-bold text-text-primary">{toFa(unread)}</span>}
    </button>
  )
}

export function CustomerShell({ step, heading, children, backTo, variant = 'default' }: CustomerShellProps) {
  const scope = usePageEnter()
  const navigate = useNavigate()
  const fill = useRef<HTMLDivElement>(null)
  const total = JOURNEY_STEPS.length
  // past the last step (the result) the bar is full and the title says so
  const current = step > total ? { label: 'نتیجه' } : JOURNEY_STEPS[step - 1]
  const back = backTo ?? (step > 1 ? JOURNEY_STEPS[Math.min(step, total + 1) - 2].path : undefined)
  const landing = variant === 'landing'
  const inJourney = step > 0 && !landing
  // inside the steps the phone keeps only the step's own button at the bottom: the menu would be a third layer
  const quietPhone = inJourney

  useGSAP(() => {
    if (!fill.current || !inJourney) return
    const to = `${(Math.min(step, total) / total) * 100}%`
    if (prefersReducedMotion()) return void gsap.set(fill.current, { width: to })
    gsap.fromTo(fill.current, { width: `${((Math.min(step, total) - 1) / total) * 100}%` }, { width: to, duration: 0.8, ease: 'power3.out' })
  }, { dependencies: [step] })

  return (
    <div ref={scope} className="min-h-dvh bg-canvas" style={quietPhone ? ({ '--bottom-nav-h': '0px' } as CSSProperties) : undefined}>
      <div className="relative isolate mx-auto overflow-clip bg-canvas">
        <header className="sticky top-0 z-30 border-b border-border-soft/70 bg-surface/90 backdrop-blur-xl backdrop-saturate-150">
          <div dir="ltr" className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-3 sm:h-[72px] sm:px-8">
            <Link to="/start" className="flex min-h-11 shrink-0 items-center" aria-label="صفحه‌ی اول یاپراک گالری">
              <Logo className="h-9 sm:h-12" />
            </Link>

            <p dir="rtl" className={cn('flex min-w-0 flex-col items-center leading-snug md:hidden', landing && 'hidden')} aria-live="polite">
              {inJourney && step <= total && <span className="text-caption text-text-muted">مرحلهٔ {toFa(step)} از {toFa(total)}</span>}
              <span className="truncate text-body font-bold">{inJourney ? current.label : heading}</span>
            </p>

            {inJourney && <div className="hidden md:block"><JourneyStepper step={step} /></div>}

            <div className="flex items-center gap-2">
              <QuotaPill />
              <ChatButton hideOnPhone={!quietPhone} />
              {back && (
                <button
                  type="button"
                  aria-label={`بازگشت به ${JOURNEY_STEPS.find((s) => s.path === back)?.label ?? 'مرحلهٔ قبل'}`}
                  onClick={() => navigate(back)}
                  className="flex size-11 items-center justify-center rounded-full border border-border-soft bg-surface/70 text-text-primary transition-colors hover:bg-accent md:hidden"
                >
                  <ArrowRight className="size-5" aria-hidden />
                </button>
              )}
              <AccountMenu compact={Boolean(back)} />
            </div>
          </div>

          <div dir="rtl" className={cn('h-0.5 bg-border-soft md:hidden', !inJourney && 'hidden')} role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={Math.min(step, total)} aria-label="پیشرفت مراحل">
            <div ref={fill} className="bg-brand-gradient h-full rounded-e-full" style={{ width: `${(Math.min(step, total) / total) * 100}%` }} />
          </div>
        </header>

        <main
          dir="rtl"
          lang="fa"
          className={cn(
            'relative z-10 max-w-full overflow-x-clip',
            variant === 'studio' && 'p-0 pb-[var(--action-bar-h,0px)] lg:pb-6 lg:mx-auto lg:max-w-[1440px] lg:px-8 lg:py-6 xl:px-10 xl:py-8',
            landing && 'p-0 pb-[calc(var(--action-bar-h,0px)+var(--bottom-nav-h))] md:pb-[var(--action-bar-h,0px)]',
            variant === 'default' && 'mx-auto max-w-[1440px] px-4 pb-[calc(2rem+var(--action-bar-h,0px)+var(--bottom-nav-h))] pt-6 sm:px-8 sm:pt-10 md:pb-[calc(2rem+var(--action-bar-h,0px))] xl:px-12 xl:pb-16'
          )}
        >
          {children}
        </main>
        {step === 0 && <div className="mx-auto max-w-7xl px-5 pb-[calc(2.5rem+var(--bottom-nav-h))] pt-10 sm:px-10 md:pb-10"><SiteFooter /></div>}
        <AuthDialog />
        {!quietPhone && <MobileNav />}
        <ChatDock />
      </div>
    </div>
  )
}
