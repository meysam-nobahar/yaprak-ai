import { useFreeQuota } from '@/hooks/useFreeQuota'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

/** One line under a button that starts a preview: says plainly that it uses one of the free previews (and how many are left). */
export function QuotaNote({ className }: { className?: string }) {
  const quota = useFreeQuota()
  if (!quota) return null
  return (
    <p className={cn('text-center text-caption text-text-muted', className)} aria-live="polite">
      {quota.left > 0
        ? `این کار یکی از پیش‌نمایش‌های رایگان شما را مصرف می‌کند (${toFa(quota.left)} از ${toFa(quota.limit)} باقی است).`
        : 'پیش‌نمایش‌های رایگان تمام شد؛ برای ادامه ثبت‌نام کنید.'}
    </p>
  )
}
