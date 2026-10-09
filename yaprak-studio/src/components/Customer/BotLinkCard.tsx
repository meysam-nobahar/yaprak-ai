import { useEffect, useRef } from 'react'
import { BadgeCheck, ExternalLink, ImageDown, Unlink } from 'lucide-react'
import qrcode from 'qrcode-generator'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useBotLink } from '@/hooks/useBotLink'
import { cn } from '@/lib/utils'

function Qr({ value, className }: { value: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!box.current) return
    const qr = qrcode(0, 'M')
    qr.addData(value)
    qr.make()
    box.current.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true })
    const svg = box.current.querySelector('svg')
    svg?.setAttribute('role', 'img')
    svg?.setAttribute('aria-label', 'کد QR برای باز کردن ربات در بله')
  }, [value])
  return <div ref={box} className={cn('[&_svg]:size-full', className)} />
}

interface BotLinkCardProps {
  /** `overlay`: compact, shown while a preview is being built. `account`: the full card on the account page. */
  variant: 'overlay' | 'account'
}

/**
 * Invites the customer to open the Yaprak bot in Bale: full-quality pictures and, if they choose, the newsletter.
 * Shows nothing when the bot is not set up (or there is no server).
 */
export function BotLinkCard({ variant }: BotLinkCardProps) {
  const { status, available, linked, link, setNewsletter, unlink } = useBotLink(true, true)
  if (!status || !available) return null
  const overlay = variant === 'overlay'

  if (linked) {
    return (
      <section aria-label="ربات یاپراک در بله" className="flex flex-col gap-3 rounded-xl border border-success/30 bg-success/10 p-4">
        <p className="flex items-center gap-2 text-label font-bold text-success"><BadgeCheck className="size-5" aria-hidden /> به ربات یاپراک در بله وصل شدید</p>
        <p className="text-caption leading-relaxed text-text-secondary">{overlay ? 'همین که تصویر آماده شود، نسخهٔ با کیفیت کامل همان‌جا برایتان فرستاده می‌شود.' : 'پیش‌نمایش‌های تازه با کیفیت کامل در بله برایتان فرستاده می‌شود.'}</p>
        {status.newsletterAvailable && (
          <label className="flex cursor-pointer items-start justify-between gap-3 rounded-lg bg-surface p-3">
            <span className="flex flex-col gap-1">
              <span className="text-label font-semibold">عضویت در خبرنامه</span>
              <span className="text-caption leading-relaxed text-text-muted">{status.consentText}</span>
            </span>
            <Switch checked={linked.newsletter} onCheckedChange={(v) => void setNewsletter(v)} aria-label="عضویت در خبرنامه" />
          </label>
        )}
        {!overlay && (
          <Button variant="ghost" size="sm" className="w-fit text-text-secondary" onClick={() => void unlink()}><Unlink data-icon="inline-start" aria-hidden /> قطع ارتباط</Button>
        )}
      </section>
    )
  }

  return (
    <section aria-label="ربات یاپراک در بله" className="flex items-center gap-4 rounded-xl border border-brand-sage/40 bg-accent/60 p-4">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="flex items-center gap-2 text-label font-bold"><ImageDown className="size-4 text-brand-green" aria-hidden /> نسخهٔ با کیفیت کامل را در بله بگیرید</p>
        <p className="text-caption leading-relaxed text-text-secondary">وارد ربات یاپراک شوید؛ همین که تصویر آماده شود، فایل اصلی بدون فشرده‌سازی برایتان فرستاده می‌شود.</p>
        {link ? (
          <Button size="sm" className="w-fit" asChild>
            <a href={link.url} target="_blank" rel="noopener noreferrer">باز کردن در بله <ExternalLink data-icon="inline-end" aria-hidden /></a>
          </Button>
        ) : (
          <Button size="sm" className="w-fit" disabled>در حال آماده‌سازی…</Button>
        )}
      </div>
      {link && <Qr value={link.url} className="hidden size-24 shrink-0 rounded-lg bg-white p-2 shadow-xs md:block" />}
    </section>
  )
}
