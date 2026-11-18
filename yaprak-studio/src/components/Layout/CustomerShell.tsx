import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CircleHelp, MessageCircle } from 'lucide-react'
import { Logo } from '@/components/Common/Logo'
import { RoomAmbient } from '@/components/Flow/RoomAmbient'
import { AccountMenu } from '@/components/Layout/AccountMenu'
import { JOURNEY_STEPS, JourneyStepper } from '@/components/Layout/JourneyStepper'
import { MobileNav } from '@/components/Layout/MobileNav'
import { ChatDock, useUnreadChat } from '@/components/Customer/ChatDock'
import { SiteFooter } from '@/components/Start/SiteFooter'
import { useFreeQuota } from '@/hooks/useFreeQuota'
import { AuthDialog } from '@/components/Customer/AuthDialog'
import { useChatDock } from '@/store/chatDock.store'
import { useProjectStore } from '@/store/project.store'
import { cn } from '@/lib/utils'
import { replayCoach } from '@/lib/coach'
import { useFlowNavigate } from '@/lib/flowNav'
import { usePageEnter } from '@/lib/motion'
import { toFa } from '@/utils/format'

interface CustomerShellProps {
  /** 0 = a page outside the journey (the account page): no step bar. */
  step: 0 | 1 | 2 | 3 | 4
  /** Heading shown in the phone header on pages outside the journey. */
  heading?: string
  children: ReactNode
  /** Where the header back button goes. Defaults to the previous step. */
  backTo?: string
  /** "flow" is a step of the journey: on a phone the room runs under a floating header; "landing" is a full-bleed page; "app" is the home screen (the bottom menu stays). */
  variant?: 'default' | 'flow' | 'landing' | 'app'
}

/** "2 free previews left" for visitors, so the limit is never a surprise. */
function QuotaPill() {
  const quota = useFreeQuota()
  if (!quota) return null
  return (
    <Link to="/account" className="hidden h-11 items-center gap-2 whitespace-nowrap rounded-full border border-border-soft bg-surface/80 px-4 text-label font-semibold transition-colors hover:bg-accent lg:flex">
      <span className={cn('size-2 rounded-full', quota.left > 0 ? 'bg-brand-green-secondary' : 'bg-warning')} aria-hidden />
      {quota.left > 0 ? `${toFa(quota.left)} تصویر رایگان` : 'تصویرهای رایگان تمام شد'}
    </Link>
  )
}

/** Chat lives in the header, where it never covers the page or its main button. */
function ChatButton({ hideOnPhone, glass }: { hideOnPhone: boolean; glass?: boolean }) {
  const unread = useUnreadChat()
  const setOpen = useChatDock((s) => s.setOpen)
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label={unread ? `گفتگو با یاپراک، ${toFa(unread)} پیام تازه` : 'گفتگو با یاپراک'}
      className={cn('press relative flex size-11 cursor-pointer items-center justify-center gap-2 rounded-full text-text-primary hover:bg-accent lg:w-auto lg:px-4', glass ? 'glass' : 'border border-border-soft bg-surface/70', hideOnPhone && 'max-md:hidden')}
    >
      <MessageCircle className="size-[18px]" strokeWidth={1.6} aria-hidden />
      <span dir="rtl" className="hidden text-label font-semibold lg:inline">گفتگو</span>
      {unread > 0 && <span className="absolute -end-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-warning px-1 text-caption font-bold text-text-primary">{toFa(unread)}</span>}
    </button>
  )
}

/** Runs this screen's guide again. */
function HelpButton({ glass }: { glass?: boolean }) {
  return (
    <button type="button" onClick={replayCoach} aria-label="راهنمای این صفحه" className={cn('press flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-text-primary hover:bg-accent', glass ? 'glass' : 'border border-border-soft bg-surface/70')}>
      <CircleHelp className="size-[18px]" strokeWidth={1.6} aria-hidden />
    </button>
  )
}

export function CustomerShell({ step, heading, children, backTo, variant = 'default' }: CustomerShellProps) {
  const scope = usePageEnter()
  const go = useFlowNavigate()
  const roomPhoto = useProjectStore((s) => s.photo?.url)
  const total = JOURNEY_STEPS.length
  // past the last step (the result) there is nothing left to count
  const current = step > total ? { label: 'نتیجه' } : JOURNEY_STEPS[step - 1]
  const back = backTo ?? (step > 1 ? JOURNEY_STEPS[Math.min(step, total + 1) - 2].path : undefined)
  const landing = variant === 'landing'
  const app = variant === 'app'
  const inJourney = step > 0 && !landing && !app
  // inside the steps the phone keeps only the step's own button at the bottom: the menu would be a third layer
  const quietPhone = inJourney

  return (
    <div ref={scope} data-surface="customer" className="page-backdrop relative isolate min-h-dvh" style={quietPhone ? ({ '--bottom-nav-h': '0px' } as CSSProperties) : undefined}>
      <RoomAmbient src={roomPhoto} />
      <div className="relative isolate mx-auto overflow-clip">
        <header className={cn('z-30', app ? 'absolute inset-x-0 top-0 pt-[env(safe-area-inset-top)]' : inJourney ? 'flow-header max-md:absolute max-md:inset-x-0 max-md:top-0 max-md:pt-[env(safe-area-inset-top)] md:sticky md:top-0 md:border-b md:border-border-soft/60 md:bg-surface/80 md:backdrop-blur-xl md:backdrop-saturate-150' : 'sticky top-0 border-b border-border-soft/60 bg-surface/80 backdrop-blur-xl backdrop-saturate-150')}>
          {/* reading order: back or the brand first, the step in the middle, the person's own things last */}
          <div dir="rtl" className="mx-auto grid h-14 max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:h-[68px] sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2">
              {back && (
                <button
                  type="button"
                  aria-label={`بازگشت به ${JOURNEY_STEPS.find((s) => s.path === back)?.label ?? 'مرحلهٔ قبل'}`}
                  onClick={() => go(back, { back: true })}
                  className={cn('press flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-text-primary hover:bg-accent md:hidden', inJourney && 'glass')}
                >
                  <ArrowRight className="size-5" aria-hidden />
                </button>
              )}
              <Link to="/start" aria-label="صفحهٔ اول یاپراک" className={cn('flex min-h-11 shrink-0 items-center', app && 'glass rounded-full px-4', back && 'max-md:hidden')}>
                <Logo className="h-6 sm:h-7" alt="" />
              </Link>
              {inJourney && <div className="ms-4 hidden min-w-0 border-s border-border-soft ps-6 md:block"><JourneyStepper step={step} /></div>}
            </div>

            <div className="min-w-0 justify-self-center">
              {inJourney ? (
                // where you are, without taking a bar away from the room
                <div role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={Math.min(step, total)} aria-label={step <= total ? `مرحلهٔ ${toFa(step)} از ${toFa(total)}: ${current.label}` : current.label} className="glass-dark flex h-8 items-center gap-1 rounded-full px-3 md:hidden">
                  {step <= total ? JOURNEY_STEPS.map((s, i) => (
                    <span key={s.path} className="h-1 w-5 overflow-hidden rounded-full bg-white/30">
                      <span className={cn('block h-full origin-right rounded-full bg-white transition-transform duration-700 ease-[var(--ease-spring)] motion-reduce:transition-none', i < step ? 'scale-x-100' : 'scale-x-0')} />
                    </span>
                  )) : <span className="text-caption font-bold text-white">{current.label}</span>}
                </div>
              ) : (
                <p className={cn('truncate text-body font-bold leading-snug md:hidden', (landing || app) && 'hidden')}>{heading}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <QuotaPill />
              {step > 0 && !landing && <HelpButton glass={app || inJourney} />}
              <ChatButton hideOnPhone={!quietPhone} glass={app || inJourney} />
              <div className={cn(inJourney && 'max-md:hidden')}><AccountMenu compact={Boolean(back)} /></div>
            </div>
          </div>

        </header>

        <main
          dir="rtl"
          lang="fa"
          className={cn(
            'relative z-10 max-w-full overflow-x-clip',
            variant === 'flow' && 'p-0 pb-[var(--action-bar-h,0px)] lg:mx-auto lg:max-w-[1440px] lg:px-8 lg:py-6 xl:px-10 xl:py-8',
            landing && 'p-0 pb-[calc(var(--action-bar-h,0px)+var(--bottom-nav-h))] md:pb-[var(--action-bar-h,0px)]',
            app && 'p-0 pb-[calc(var(--action-bar-h,0px)+var(--bottom-nav-h))] md:pb-[var(--action-bar-h,0px)]',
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
