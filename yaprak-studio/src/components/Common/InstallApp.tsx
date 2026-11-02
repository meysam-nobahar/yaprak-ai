import { useState } from 'react'
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { dismissInstall, promptInstall, usePwaInstall } from '@/lib/pwa'
import { cn } from '@/lib/utils'

/** iPhone has no install dialog: three steps through Safari's share sheet. */
function IosSteps({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const step = 'flex items-center gap-3 rounded-2xl bg-surface-soft p-3 text-body'
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-w-sm">
        <DialogTitle>نصب یاپراک روی آیفون</DialogTitle>
        <DialogDescription>در سافاری این سه قدم را بزنید:</DialogDescription>
        <ol className="flex flex-col gap-2">
          <li className={step}><Share className="size-5 shrink-0 text-brand-green" aria-hidden /> دکمهٔ «اشتراک‌گذاری» پایین صفحه</li>
          <li className={step}><PlusSquare className="size-5 shrink-0 text-brand-green" aria-hidden /> گزینهٔ «Add to Home Screen»</li>
          <li className={step}><Smartphone className="size-5 shrink-0 text-brand-green" aria-hidden /> «Add» را بزنید؛ آیکن یاپراک روی صفحهٔ اصلی می‌آید</li>
        </ol>
        <Button className="h-12" onClick={() => onOpenChange(false)}>متوجه شدم</Button>
      </DialogContent>
    </Dialog>
  )
}

function useInstallAction() {
  const pwa = usePwaInstall()
  const [iosOpen, setIosOpen] = useState(false)
  const install = async () => {
    if (pwa.ios && !pwa.canPrompt) return setIosOpen(true)
    if (await promptInstall()) toast.success('یاپراک نصب شد؛ از صفحهٔ اصلی گوشی بازش کنید')
  }
  return { pwa, install, steps: <IosSteps open={iosOpen} onOpenChange={setIosOpen} /> }
}

/**
 * "Install Yaprak on your phone": a quiet card that only appears where installing is possible, has not happened yet and
 * was not waved away in the last two weeks.
 */
export function InstallAppCard({ className, audience = 'customer' }: { className?: string; audience?: 'customer' | 'team' }) {
  const { pwa, install, steps } = useInstallAction()
  if (!pwa.available || pwa.dismissed) return steps
  const text = audience === 'team'
    ? 'پنل با یک لمس از صفحهٔ اصلی گوشی باز می‌شود؛ تمام‌صفحه و سریع‌تر.'
    : 'با یک لمس از صفحهٔ اصلی گوشی باز می‌شود؛ تمام‌صفحه، سریع‌تر و بدون نوار مرورگر.'
  return (
    <section dir="rtl" aria-label="نصب برنامه" className={cn('flex flex-col gap-3 rounded-2xl border border-border-soft bg-surface p-4 sm:flex-row sm:items-center sm:gap-4', className)}>
      <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
        <img src="/icons/icon-192.png" alt="" width={48} height={48} className="size-12 shrink-0 rounded-sm" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-body font-bold">یاپراک را روی گوشی نصب کنید</p>
          <p className="text-caption text-text-muted">{text}</p>
        </div>
        <button type="button" onClick={dismissInstall} aria-label="بستن پیشنهاد نصب" className="-me-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-accent sm:order-last sm:mt-0">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <Button className="h-12 w-full shrink-0 sm:h-11 sm:w-auto" onClick={() => void install()}><Download data-icon="inline-start" aria-hidden /> نصب برنامه</Button>
      {steps}
    </section>
  )
}

/** The same offer as a menu row (account menus); stays available even after the card was dismissed. */
export function InstallAppMenuItem() {
  const pwa = usePwaInstall()
  if (!pwa.available) return null
  const install = async () => {
    // the menu closes on select, so iPhone gets the steps as a notice rather than a dialog inside the menu
    if (pwa.ios && !pwa.canPrompt) return void toast('نصب روی آیفون', { description: 'در سافاری: «اشتراک‌گذاری» ← «Add to Home Screen» ← «Add»', duration: 10000 })
    if (await promptInstall()) toast.success('یاپراک نصب شد؛ از صفحهٔ اصلی گوشی بازش کنید')
  }
  return <DropdownMenuItem onSelect={() => void install()}><Download aria-hidden /> نصب برنامه روی گوشی</DropdownMenuItem>
}
