import { useEffect, useState } from 'react'
import { ExternalLink, RotateCcw, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { adminSettingsService } from '@/services/adminSettings.service'
import type { AdminSettings } from '@/services/adminSettings.service'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

/** The two texts customers accept when they sign up. The shop owns them: read and adjust before the site goes public. */
export function LegalSettings() {
  const [s, setS] = useState<AdminSettings['legal'] | null>(null)
  const [terms, setTerms] = useState('')
  const [privacy, setPrivacy] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const apply = (l: AdminSettings['legal']) => { setS(l); setTerms(l.terms); setPrivacy(l.privacy) }
  useEffect(() => { adminSettingsService.load().then((x) => x && apply(x.legal)).catch(() => undefined) }, [])

  if (!s) return <Skeleton className="h-96 rounded-xl" />

  const save = async (name: 'terms' | 'privacy', value: string | null, done: string) => {
    setBusy(name)
    try {
      apply((await adminSettingsService.save({ legal: { [name]: value } })).legal)
      toast.success(done)
    } catch (e) {
      toast.error('ذخیره نشد', { description: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  const block = (name: 'terms' | 'privacy', title: string, value: string, set: (v: string) => void, custom: boolean, href: string) => (
    <Card data-anim="block" className="max-w-3xl">
      <CardHeader className="px-6">
        <CardTitle className="flex flex-wrap items-center gap-3">{title}<a href={href} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-label font-semibold text-brand-green hover:underline">دیدن صفحه <ExternalLink className="size-3.5" aria-hidden /></a></CardTitle>
        <CardDescription>{custom ? 'متن ویرایش‌شدهٔ شماست.' : 'متن پیش‌فرض است؛ قبل از انتشار آن را بخوانید و با شرایط خودتان هماهنگ کنید.'}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-6">
        <Field>
          <FieldLabel htmlFor={`lg-${name}`} className="sr-only">{title}</FieldLabel>
          <Textarea id={`lg-${name}`} value={value} onChange={(e) => set(e.target.value)} rows={16} className="min-h-72 resize-y rounded-sm p-4 text-body leading-8" />
          <FieldDescription>خطی که با «## » شروع شود تیتر است، خط خالی پاراگراف جدا می‌کند و «- » یک مورد فهرست می‌سازد.{name === 'privacy' && <> <bdi dir="ltr">{'{{days}}'}</bdi> جای تعداد روز نگهداری عکس بازدیدکننده‌ها می‌نشیند.</>}</FieldDescription>
        </Field>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => void save(name, value, 'ذخیره شد؛ از ثبت‌نام‌های بعدی اعمال می‌شود')} disabled={busy === name || value === (name === 'terms' ? s.terms : s.privacy)}>{busy === name ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" aria-hidden />} ذخیره</Button>
          <Button variant="outline" disabled={!custom || busy === name} onClick={() => void save(name, null, 'به متن پیش‌فرض برگشت')}><RotateCcw data-icon="inline-start" aria-hidden /> بازگشت به متن پیش‌فرض</Button>
        </div>
      </CardContent>
    </Card>
  )

  return (
    <div className="flex flex-col gap-4">
      {block('terms', 'شرایط استفاده', terms, setTerms, s.custom.terms, '/terms')}
      {block('privacy', 'حریم خصوصی', privacy, setPrivacy, s.custom.privacy, '/privacy')}
    </div>
  )
}
