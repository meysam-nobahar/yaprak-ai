import { useState } from 'react'
import type { FormEvent } from 'react'
import { Eye, EyeOff, Leaf, LockKeyhole } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ApiError } from '@/lib/api'
import { customerAuthService } from '@/services/customerAuth.service'
import { useCustomerStore } from '@/store/customer.store'

const loginSchema = z.object({
  username: z.string().trim().min(1, 'نام کاربری را وارد کنید.'),
  password: z.string().min(1, 'رمز عبور را وارد کنید.'),
})

const registerSchema = z.object({
  name: z.string().trim().max(60).optional(),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_.]{3,24}$/, 'نام کاربری ۳ تا ۲۴ نویسه و فقط حرف انگلیسی، عدد، نقطه یا خط‌زیر باشد.'),
  password: z.string().min(6, 'رمز عبور دست‌کم ۶ نویسه باشد.'),
})

type Errors = Partial<Record<'name' | 'username' | 'password' | 'form', string>>

/** Sign-in / sign-up (username + password). Opens from anywhere via useCustomerStore().openAuth(). */
export function AuthDialog() {
  const open = useCustomerStore((s) => s.authOpen)
  const close = useCustomerStore((s) => s.closeAuth)
  const signIn = useCustomerStore((s) => s.signIn)

  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [pending, setPending] = useState(false)

  const switchMode = (m: string) => {
    setMode(m as 'login' | 'register')
    setErrors({})
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const parsed = mode === 'login' ? loginSchema.safeParse({ username, password }) : registerSchema.safeParse({ name: name || undefined, username, password })
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors as Record<string, string[] | undefined>
      return setErrors({ name: f.name?.[0], username: f.username?.[0], password: f.password?.[0] })
    }
    setErrors({})
    setPending(true)
    try {
      const data = parsed.data as { username: string; password: string; name?: string }
      const res = mode === 'login' ? await customerAuthService.login(data.username, data.password) : await customerAuthService.register(data)
      signIn(res.customer, res.token)
      toast.success(mode === 'login' ? `خوش آمدید ${res.customer.name}` : 'حساب شما ساخته شد')
      setPassword('')
    } catch (err) {
      setErrors({ form: err instanceof ApiError ? err.message : 'ورود انجام نشد. دوباره امتحان کنید.' })
    } finally {
      setPending(false)
    }
  }

  const fields = (
    <FieldGroup className="gap-4">
      {mode === 'register' && (
        <Field data-invalid={Boolean(errors.name)}>
          <FieldLabel htmlFor="au-name">نام (اختیاری)</FieldLabel>
          <Input id="au-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً سارا" />
          {errors.name && <FieldError>{errors.name}</FieldError>}
        </Field>
      )}
      <Field data-invalid={Boolean(errors.username)}>
        <FieldLabel htmlFor="au-user">نام کاربری</FieldLabel>
        <Input id="au-user" dir="ltr" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} aria-invalid={Boolean(errors.username)} className="text-start" placeholder="sara.home" />
        {errors.username && <FieldError>{errors.username}</FieldError>}
      </Field>
      <Field data-invalid={Boolean(errors.password)}>
        <FieldLabel htmlFor="au-pass">رمز عبور</FieldLabel>
        <div className="relative">
          <Input id="au-pass" dir="ltr" type={show ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={Boolean(errors.password)} className="pe-12 text-start" />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'پنهان کردن رمز' : 'نمایش رمز'} className="absolute inset-y-0 end-1 my-auto flex size-10 items-center justify-center rounded-full text-text-muted hover:text-text-primary">
            {show ? <EyeOff className="size-[18px]" aria-hidden /> : <Eye className="size-[18px]" aria-hidden />}
          </button>
        </div>
        {errors.password && <FieldError>{errors.password}</FieldError>}
      </Field>
      {errors.form && <p role="alert" className="rounded-sm bg-error/10 px-4 py-3 text-label text-error">{errors.form}</p>}
    </FieldGroup>
  )

  return (
    <Dialog open={open} onOpenChange={(v) => !v && close()}>
      <DialogContent dir="rtl" lang="fa" className="max-w-md gap-0 overflow-hidden p-0 sm:max-w-md">
        <div className="flex flex-col items-center gap-3 bg-gradient-to-b from-brand-sage/50 to-transparent px-6 pb-4 pt-8 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-brand-green text-white shadow-md">
            <Leaf className="size-7" strokeWidth={1.5} aria-hidden />
          </span>
          <DialogTitle className="text-h3 font-bold">به یاپراک خوش آمدید</DialogTitle>
          <DialogDescription className="text-label leading-relaxed text-text-secondary">برای ساخت پیش‌نمایش و ذخیره‌ی پروژه‌ها وارد حساب خود شوید.</DialogDescription>
        </div>

        <form onSubmit={submit} noValidate className="flex flex-col gap-5 px-6 pb-6">
          <Tabs value={mode} onValueChange={switchMode} dir="rtl">
            <TabsList className="grid h-12 w-full grid-cols-2 rounded-full bg-surface-soft p-1">
              <TabsTrigger value="login" className="rounded-full">ورود</TabsTrigger>
              <TabsTrigger value="register" className="rounded-full">ساخت حساب</TabsTrigger>
            </TabsList>
            <TabsContent value="login" className="pt-5">{fields}</TabsContent>
            <TabsContent value="register" className="pt-5">{fields}</TabsContent>
          </Tabs>
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? <Spinner data-icon="inline-start" /> : <LockKeyhole data-icon="inline-start" aria-hidden />}
            {mode === 'login' ? 'ورود' : 'ساخت حساب و ادامه'}
          </Button>
          <p className="text-center text-caption text-text-muted">به‌زودی ورود با پیامک هم اضافه می‌شود.</p>
        </form>
      </DialogContent>
    </Dialog>
  )
}
