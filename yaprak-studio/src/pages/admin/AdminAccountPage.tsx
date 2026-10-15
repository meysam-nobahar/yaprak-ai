import { useState } from 'react'
import type { FormEvent } from 'react'
import { Check, KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { AdminPage } from '@/components/Admin/AdminPage'
import { TwoFactorCard } from '@/components/Admin/TwoFactorCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { ROLE_HINT, ROLE_LABEL } from '@/lib/adminAccess'
import { adminTeamService } from '@/services/adminTeam.service'
import { useAuthStore } from '@/store/auth.store'
import type { TeamMember } from '@/types/admin'

const profileSchema = z.object({ name: z.string().trim().min(2, 'نام را کامل بنویسید.'), email: z.string().trim().email('ایمیل معتبر نیست.') })
const passwordSchema = z.object({ current: z.string().min(1, 'رمز فعلی را بنویسید.'), next: z.string().min(8, 'رمز تازه دست‌کم ۸ نویسه باشد.'), again: z.string() }).refine((v) => v.next === v.again, { message: 'تکرار رمز با رمز تازه یکی نیست.', path: ['again'] })

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

/** «حساب من»: every team member edits their own name, email and password here. */
export function AdminAccountPage() {
  const user = useAuthStore((s) => s.user) as TeamMember
  const login = useAuthStore((s) => s.login)
  const [name, setName] = useState(user.name)
  const [email, setEmail] = useState(user.email)
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [saving, setSaving] = useState(false)
  const [pw, setPw] = useState({ current: '', next: '', again: '' })
  const [pwErrors, setPwErrors] = useState<Record<string, string | undefined>>({})
  const [changing, setChanging] = useState(false)

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    const parsed = profileSchema.safeParse({ name, email })
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors
      return setErrors({ name: f.name?.[0], email: f.email?.[0] })
    }
    setErrors({})
    setSaving(true)
    try {
      const next = await adminTeamService.updateMe(parsed.data)
      login({ ...user, name: next.name, email: next.email, role: next.role })
      toast.success('اطلاعات شما ذخیره شد')
    } catch (err) {
      toast.error('ذخیره نشد', { description: errorText(err) })
    } finally {
      setSaving(false)
    }
  }

  const changePassword = async (e: FormEvent) => {
    e.preventDefault()
    const parsed = passwordSchema.safeParse(pw)
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors
      return setPwErrors({ current: f.current?.[0], next: f.next?.[0], again: f.again?.[0] })
    }
    setPwErrors({})
    setChanging(true)
    try {
      await adminTeamService.changePassword(pw.current, pw.next)
      setPw({ current: '', next: '', again: '' })
      toast.success('رمز عبور عوض شد')
    } catch (err) {
      toast.error('رمز عوض نشد', { description: errorText(err) })
    } finally {
      setChanging(false)
    }
  }

  return (
    <AdminPage title="حساب من" description="نام، ایمیل ورود، رمز عبور و ورود دومرحله‌ای شما.">
      <div className="grid max-w-3xl gap-5">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-h3">پروفایل</CardTitle>
              <Badge variant="secondary">{ROLE_LABEL[user.role]}</Badge>
            </div>
            <CardDescription>{ROLE_HINT[user.role]}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2" noValidate>
              <Field data-invalid={Boolean(errors.name)}>
                <FieldLabel htmlFor="me-name">نام و نام خانوادگی</FieldLabel>
                <Input id="me-name" value={name} onChange={(e) => setName(e.target.value)} className="h-12" aria-invalid={Boolean(errors.name)} />
                {errors.name && <FieldError>{errors.name}</FieldError>}
              </Field>
              <Field data-invalid={Boolean(errors.email)}>
                <FieldLabel htmlFor="me-email">ایمیل ورود</FieldLabel>
                <Input id="me-email" dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 text-start" aria-invalid={Boolean(errors.email)} />
                {errors.email && <FieldError>{errors.email}</FieldError>}
              </Field>
              <div className="sm:col-span-2"><Button type="submit" disabled={saving}>{saving ? <Spinner /> : <Check data-icon="inline-start" aria-hidden />} ذخیره</Button></div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-h3"><KeyRound className="size-5 text-brand-green" aria-hidden /> تغییر رمز عبور</CardTitle>
            <CardDescription>رمز تازه دست‌کم ۸ نویسه باشد.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={changePassword} className="grid gap-4 sm:grid-cols-3" noValidate>
              {([['current', 'رمز فعلی', 'current-password'], ['next', 'رمز تازه', 'new-password'], ['again', 'تکرار رمز تازه', 'new-password']] as const).map(([k, label, ac]) => (
                <Field key={k} data-invalid={Boolean(pwErrors[k])}>
                  <FieldLabel htmlFor={`pw-${k}`}>{label}</FieldLabel>
                  <Input id={`pw-${k}`} dir="ltr" type="password" autoComplete={ac} value={pw[k]} onChange={(e) => setPw({ ...pw, [k]: e.target.value })} className="h-12 text-start" aria-invalid={Boolean(pwErrors[k])} />
                  {pwErrors[k] && <FieldError>{pwErrors[k]}</FieldError>}
                </Field>
              ))}
              <div className="sm:col-span-3"><Button type="submit" variant="outline" disabled={changing}>{changing ? <Spinner /> : null} عوض کردن رمز</Button></div>
              <FieldDescription className="sm:col-span-3">اگر رمز مدیر کل را در پنل عوض کنید، دیگر متغیر <bdi dir="ltr">ADMIN_PASSWORD</bdi> سرور آن را عوض نمی‌کند (برای بازیابی رمز گمشده <bdi dir="ltr">RESET_ADMIN_PASSWORD=true</bdi> را موقتاً بگذارید).</FieldDescription>
            </form>
          </CardContent>
        </Card>

        <TwoFactorCard />
      </div>
    </AdminPage>
  )
}
