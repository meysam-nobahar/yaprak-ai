import { useRef } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Logo } from '@/components/Common/Logo'
import { AccountMenu } from '@/components/Layout/AccountMenu'
import { MobileNav } from '@/components/Layout/MobileNav'
import { ChatDock } from '@/components/Customer/ChatDock'
import { useFreeQuota } from '@/hooks/useFreeQuota'
import { AuthDialog } from '@/components/Customer/AuthDialog'
import { cn } from '@/lib/utils'
import { gsap, prefersReducedMotion, useGSAP, usePageEnter } from '@/lib/motion'
import { toFa } from '@/utils/format'

export const JOURNEY_STEPS = [
  { n: 1, label: 'عکس اتاق', path: '/start' },
  { n: 2, label: 'سلیقه‌ی شما', path: '/taste' },
  { n: 3, label: 'انتخاب مبل', path: '/recommendations' },
  { n: 4, label: 'پیش‌نمایش', path: '/studio' },
] as const

interface CustomerShellProps {
  /** 0 = a page outside the journey (the account page): no step bar. */
  step: 0 | 1 | 2 | 3 | 4
  /** Heading shown in the phone header on pages outside the journey. */
  heading?: string
  children: ReactNode
  /** Where the header back button goes. Defaults to the previous step. */
  backTo?: string
  /** "studio" fills the phone viewport edge to edge (photo + sheet). */
  variant?: 'default' | 'studio' | 'landing'
}

/** "2 free previews left" for visitors, so the limit is never a surprise. */
function QuotaPill() {
  const quota = useFreeQuota()
  if (!quota) return null
  return (
    <Link to="/account" dir="rtl" className="hidden h-11 items-center gap-2 whitespace-nowrap rounded-full border border-border-soft bg-surface-soft px-4 text-label font-semibold transition-colors hover:bg-accent md:flex">
      <span className={cn('size-2 rounded-full', quota.left > 0 ? 'bg-brand-green-secondary' : 'bg-warning')} aria-hidden />
      {quota.left > 0 ? `${toFa(quota.left)} ساخت رایگان` : 'ساخت رایگان تمام شد'}
    </Link>
  )
}

export function CustomerShell({ step, heading, children, backTo, variant = 'default' }: CustomerShellProps) {
  const scope = usePageEnter()
  const navigate = useNavigate()
  const fill = useRef<HTMLDivElement>(null)
  const current = JOURNEY_STEPS[step - 1]
  const back = backTo ?? (step > 1 ? JOURNEY_STEPS[step - 2].path : undefined)
  const landing = variant === 'landing'
  const inJourney = step > 0 && variant !== 'landing'

  useGSAP(() => {
    if (!fill.current || step === 0) return
    const to = `${(step / 4) * 100}%`
    if (prefersReducedMotion()) return void gsap.set(fill.current, { width: to })
    gsap.fromTo(fill.current, { width: `${((step - 1) / 4) * 100}%` }, { width: to, duration: 0.8, ease: 'power3.out' })
  }, { dependencies: [step] })

  return (
    <div ref={scope} className={cn('min-h-dvh bg-canvas', !landing && 'sm:p-3 lg:p-4')}>
      <div className={cn('relative isolate mx-auto overflow-clip bg-canvas', !landing && 'max-w-[1536px] border-border-soft sm:rounded-2xl sm:border sm:shadow-glass')}>
        {!landing && <div className="ambient" aria-hidden><span /><span /><span /></div>}
        <header className={cn('sticky top-0 z-30 border-b border-border-soft bg-surface/80 backdrop-blur-xl', !landing && 'sm:static sm:bg-surface/90')}>
          <div dir="ltr" className="flex h-14 items-center justify-between gap-3 px-3 sm:h-20 sm:px-8">
            <Link to="/start" className="flex items-center" aria-label="صفحه‌ی اول یاپراک گالری">
              <Logo className="h-9 sm:h-14" />
            </Link>

            <p dir="rtl" className={cn('flex min-w-0 flex-col items-center leading-tight md:hidden', variant === 'landing' && 'hidden')} aria-live="polite">
              {inJourney && <span className="text-caption text-text-muted">مرحله‌ی {toFa(step)} از {toFa(4)}</span>}
              <span className="truncate text-body font-bold">{inJourney ? current.label : heading}</span>
            </p>

            <nav dir="rtl" aria-label="مراحل پروژه" className={cn('hidden items-center gap-4', inJourney && 'md:flex')}>
              {JOURNEY_STEPS.map((s, i) => {
                const active = s.n === step
                const done = s.n < step
                const inner = (
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        'flex size-8 items-center justify-center rounded-full text-label font-semibold transition-colors',
                        active || done ? 'bg-brand-green text-white' : 'bg-border-soft text-text-muted'
                      )}
                    >
                      {toFa(s.n)}
                    </span>
                    <span className={cn('whitespace-nowrap text-label', active ? 'font-bold text-text-primary' : 'hidden font-medium text-text-muted xl:inline')}>
                      {s.label}
                    </span>
                  </span>
                )
                return (
                  <span key={s.n} className="flex items-center gap-4">
                    {i > 0 && <span aria-hidden className={cn('h-px w-6 lg:w-10', s.n <= step ? 'bg-brand-green' : 'bg-border-default')} />}
                    {done ? (
                      <Link to={s.path} aria-label={`بازگشت به ${s.label}`} className="rounded-full hover:opacity-80">{inner}</Link>
                    ) : (
                      <span aria-current={active ? 'step' : undefined}>{inner}</span>
                    )}
                  </span>
                )
              })}
            </nav>

            <div className="flex items-center gap-2">
              <QuotaPill />
              {back && (
                <button
                  type="button"
                  aria-label={`بازگشت به ${JOURNEY_STEPS.find((s) => s.path === back)?.label ?? 'مرحله‌ی قبل'}`}
                  onClick={() => navigate(back)}
                  className="flex size-11 items-center justify-center rounded-full border border-border-soft bg-surface-soft text-text-primary transition-colors hover:bg-accent md:hidden"
                >
                  <ArrowRight className="size-5" aria-hidden />
                </button>
              )}
              <AccountMenu compact={Boolean(back)} />
            </div>
          </div>

          <div dir="rtl" className={cn('h-1 bg-border-soft md:hidden', !inJourney && 'hidden')} role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step} aria-label="پیشرفت مراحل">
            <div ref={fill} className="h-full rounded-e-full bg-brand-green" style={{ width: `${(step / 4) * 100}%` }} />
          </div>
        </header>

        <main
          dir="rtl"
          lang="fa"
          className={cn('relative z-10 max-w-full overflow-x-clip', variant === 'studio' ? 'p-0 xl:p-8' : landing ? 'p-0 pb-[calc(var(--action-bar-h,0px)+var(--bottom-nav-h))] md:pb-[var(--action-bar-h,0px)]' : 'px-4 pb-[calc(1.5rem+var(--action-bar-h,0px)+var(--bottom-nav-h))] pt-6 sm:px-6 sm:pt-6 sm:pb-[calc(1.5rem+var(--action-bar-h,0px)+var(--bottom-nav-h))] md:pb-[calc(1.5rem+var(--action-bar-h,0px))] xl:p-8 xl:pb-10')}
        >
          {children}
        </main>
        <AuthDialog />
        <MobileNav />
        <ChatDock />
      </div>
    </div>
  )
}
