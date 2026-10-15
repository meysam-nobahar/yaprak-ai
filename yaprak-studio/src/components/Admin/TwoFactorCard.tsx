import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { adminTeamService } from '@/services/adminTeam.service'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

/** Two-step sign-in: after the password, a code sent by SMS to the person's phone. Turning it on proves the phone first. */
export function TwoFactorCard() {
  const [on, setOn] = useState<boolean | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  const [mobile, setMobile] = useState('')
  const [sent, setSent] = useState<{ devCode?: string } | null>(null)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    adminTeamService.me().then((m) => { setOn(Boolean(m.twoFactor)); setHint(m.mobileHint ?? null) }).catch(() => setOn(false))
  }, [])

  const run = async (fn: () => Promise<void>, fail: string) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast.error(fail, { description: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  const start = () => run(async () => { setSent(await adminTeamService.twoFactorStart(mobile)) }, 'کد فرستاده نشد')
  const enable = () => run(async () => {
    const m = await adminTeamService.twoFactorEnable(mobile, code)
    setOn(Boolean(m.twoFactor)); setHint(m.mobileHint ?? null); setSent(null); setCode(''); setMobile('')
    toast.success('ورود دومرحله‌ای روشن شد')
  }, 'روشن نشد')
  const disable = () => run(async () => {
    const m = await adminTeamService.twoFactorDisable(password)
    setOn(Boolean(m.twoFactor)); setHint(null); setPassword('')
    toast.success('ورود دومرحله‌ای خاموش شد')
  }, 'خاموش نشد')

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-h3"><ShieldCheck className="size-5 text-brand-green" aria-hidden /> ورود دومرحله‌ای</CardTitle>
          {on !== null && <Badge variant={on ? 'default' : 'secondary'}>{on ? 'روشن' : 'خاموش'}</Badge>}
        </div>
        <CardDescription>بعد از رمز، یک کد پیامکی هم لازم می‌شود؛ حتی اگر رمز لو برود، کسی بدون گوشی شما وارد نمی‌شود.</CardDescription>
      </CardHeader>
      <CardContent>
        {on === null ? (
          <Spinner />
        ) : on ? (
          <div className="grid gap-4 sm:max-w-md">
            <p className="text-body text-text-secondary">کد به شمارهٔ <bdi dir="ltr" className="font-semibold text-text-primary">{hint}</bdi> فرستاده می‌شود.</p>
            <Field>
              <FieldLabel htmlFor="tf-pass">برای خاموش کردن، رمز عبور را بنویسید</FieldLabel>
              <Input id="tf-pass" dir="ltr" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 text-start" />
            </Field>
            <div><Button variant="outline" disabled={busy || !password} onClick={disable}>{busy && <Spinner data-icon="inline-start" />} خاموش کردن</Button></div>
          </div>
        ) : (
          <div className="grid gap-4 sm:max-w-md">
            <Field>
              <FieldLabel htmlFor="tf-mobile">شمارهٔ موبایل شما</FieldLabel>
              <Input id="tf-mobile" dir="ltr" inputMode="tel" placeholder="09123456789" value={mobile} onChange={(e) => setMobile(e.target.value)} disabled={Boolean(sent)} className="h-12 text-start" />
            </Field>
            {sent ? (
              <>
                <Field>
                  <FieldLabel htmlFor="tf-code">کد پیامک‌شده</FieldLabel>
                  <Input id="tf-code" dir="ltr" autoComplete="one-time-code" inputMode="numeric" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} className="h-12 text-center tracking-[0.4em]" />
                  {sent.devCode && <FieldDescription>حالت آزمایشی، کد: <bdi dir="ltr">{sent.devCode}</bdi></FieldDescription>}
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={busy || code.replace(/\D/g, '').length < 4} onClick={enable}>{busy && <Spinner data-icon="inline-start" />} تأیید و روشن کردن</Button>
                  <Button variant="ghost" onClick={() => { setSent(null); setCode('') }}>شمارهٔ دیگر</Button>
                </div>
              </>
            ) : (
              <div><Button disabled={busy || mobile.trim().length < 10} onClick={start}>{busy && <Spinner data-icon="inline-start" />} فرستادن کد</Button></div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
