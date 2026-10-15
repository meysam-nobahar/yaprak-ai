import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Copy, KeyRound, Plus, UserRoundCog } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { ROLE_HINT, ROLE_LABEL } from '@/lib/adminAccess'
import type { AdminRole } from '@/lib/adminAccess'
import { adminTeamService } from '@/services/adminTeam.service'
import type { TeamAccount } from '@/services/adminTeam.service'
import { useAuthStore } from '@/store/auth.store'

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')
const ROLES: AdminRole[] = ['admin', 'manager', 'support']

function RoleSelect({ value, onChange }: { value: AdminRole; onChange: (r: AdminRole) => void }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as AdminRole)} dir="rtl">
      <SelectTrigger className="h-12 w-full"><SelectValue /></SelectTrigger>
      <SelectContent dir="rtl">{ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}</SelectContent>
    </Select>
  )
}

/** Settings → "تیم": who works here, what each person may do, and the one-time passwords of new people. */
export function TeamSettings() {
  const me = useAuthStore((s) => s.user)
  const [members, setMembers] = useState<TeamAccount[] | null>(null)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState<{ name: string; email: string; role: AdminRole }>({ name: '', email: '', role: 'support' })
  const [saving, setSaving] = useState(false)
  const [temp, setTemp] = useState<{ title: string; email: string; password: string } | null>(null)
  const [edit, setEdit] = useState<TeamAccount | null>(null)

  const load = useCallback(() => adminTeamService.list().then(setMembers).catch(() => setMembers([])), [])
  useEffect(() => { void load() }, [load])

  const create = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const r = await adminTeamService.create({ name: form.name.trim(), email: form.email.trim(), role: form.role })
      setAdding(false)
      setForm({ name: '', email: '', role: 'support' })
      setTemp({ title: `حساب ${r.member.name} ساخته شد`, email: r.member.email, password: r.tempPassword })
      await load()
    } catch (err) {
      toast.error('ساخته نشد', { description: errorText(err) })
    } finally {
      setSaving(false)
    }
  }

  const patch = async (m: TeamAccount, p: Partial<Pick<TeamAccount, 'name' | 'role' | 'active'>>) => {
    try {
      const next = await adminTeamService.update(m.id, p)
      setMembers((l) => l?.map((x) => (x.id === m.id ? next : x)) ?? l)
      setEdit((e) => (e && e.id === m.id ? next : e))
      toast.success('ذخیره شد')
    } catch (err) {
      toast.error('تغییر انجام نشد', { description: errorText(err) })
    }
  }

  const reset = async (m: TeamAccount) => {
    try {
      setTemp({ title: `رمز تازه برای ${m.name}`, email: m.email, password: await adminTeamService.resetPassword(m.id) })
    } catch (err) {
      toast.error('رمز تازه ساخته نشد', { description: errorText(err) })
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-label leading-relaxed text-text-secondary">هر کارمند حساب جدا دارد؛ در مشتریان و پیش‌فاکتورها دیده می‌شود چه کسی ثبت کرده است. نقش، دسترسی را مشخص می‌کند.</p>
        <Button onClick={() => setAdding(true)}><Plus aria-hidden /> عضو تازه</Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {ROLES.map((r) => (
          <Card key={r} className="gap-1 p-4">
            <p className="text-label font-bold">{ROLE_LABEL[r]}</p>
            <p className="text-caption leading-relaxed text-text-muted">{ROLE_HINT[r]}</p>
          </Card>
        ))}
      </div>

      {members === null && <Skeleton className="h-40 rounded-xl" />}
      <div className="flex flex-col gap-2">
        {members?.map((m) => (
          <Card key={m.id} className="flex-row flex-wrap items-center gap-3 p-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-body-lg font-bold text-brand-green">{m.name.charAt(0)}</span>
            <div className="flex min-w-0 flex-1 basis-40 flex-col">
              <span className="flex flex-wrap items-center gap-2"><span className="text-body font-bold">{m.name}</span>{m.id === me?.id && <Badge variant="outline">شما</Badge>}{!m.active && <Badge variant="secondary">غیرفعال</Badge>}</span>
              <bdi dir="ltr" className="w-fit max-w-full break-all text-start text-caption text-text-muted">{m.email}</bdi>
            </div>
            <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-between">
              <Badge variant="secondary">{ROLE_LABEL[m.role]}</Badge>
              <Button variant="outline" size="sm" onClick={() => setEdit(m)}><UserRoundCog data-icon="inline-start" aria-hidden /> ویرایش</Button>
            </div>
          </Card>
        ))}
      </div>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent dir="rtl" className="sm:max-w-md">
          <form onSubmit={create} className="flex flex-col gap-5">
            <DialogHeader className="text-start"><DialogTitle>عضو تازه</DialogTitle><DialogDescription>رمز موقت بعد از ساخت فقط یک بار نشان داده می‌شود.</DialogDescription></DialogHeader>
            <Field><FieldLabel htmlFor="tm-name">نام و نام خانوادگی</FieldLabel><Input id="tm-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-12" /></Field>
            <Field><FieldLabel htmlFor="tm-mail">ایمیل (برای ورود)</FieldLabel><Input id="tm-mail" dir="ltr" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="h-12 text-start" /></Field>
            <Field><FieldLabel>نقش</FieldLabel><RoleSelect value={form.role} onChange={(role) => setForm({ ...form, role })} /><FieldDescription>{ROLE_HINT[form.role]}</FieldDescription></Field>
            <DialogFooter className="gap-2 sm:justify-start">
              <Button type="submit" disabled={saving || form.name.trim().length < 2 || !form.email.includes('@')}>{saving ? <Spinner /> : null} ساخت حساب</Button>
              <Button type="button" variant="ghost" onClick={() => setAdding(false)}>انصراف</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(edit)} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent dir="rtl" className="sm:max-w-md">
          {edit && (
            <div className="flex flex-col gap-5">
              <DialogHeader className="text-start"><DialogTitle>{edit.name}</DialogTitle><DialogDescription><bdi dir="ltr">{edit.email}</bdi></DialogDescription></DialogHeader>
              <Field><FieldLabel>نقش</FieldLabel><RoleSelect value={edit.role} onChange={(role) => void patch(edit, { role })} /><FieldDescription>{ROLE_HINT[edit.role]}</FieldDescription></Field>
              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-border-soft px-4 py-3">
                <span className="flex flex-col gap-0.5"><span className="text-body font-semibold">حساب فعال</span><span className="text-caption text-text-muted">غیرفعال یعنی دیگر نمی‌تواند وارد شود.</span></span>
                <Switch checked={edit.active} disabled={edit.id === me?.id} onCheckedChange={(active) => void patch(edit, { active })} aria-label="حساب فعال" />
              </label>
              <Button variant="outline" onClick={() => void reset(edit)}><KeyRound data-icon="inline-start" aria-hidden /> ساخت رمز موقت تازه</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(temp)} onOpenChange={(o) => !o && setTemp(null)}>
        <DialogContent dir="rtl" className="sm:max-w-md">
          {temp && (
            <div className="flex flex-col gap-4">
              <DialogHeader className="text-start"><DialogTitle>{temp.title}</DialogTitle><DialogDescription>این رمز فقط همین یک بار دیده می‌شود. آن را برای خود فرد بفرستید؛ بعد از اولین ورود از «حساب من» عوضش می‌کند.</DialogDescription></DialogHeader>
              <dl className="flex flex-col gap-2 rounded-lg bg-surface-soft p-4 text-label">
                <div className="flex justify-between gap-3"><dt className="text-text-muted">ایمیل</dt><dd><bdi dir="ltr">{temp.email}</bdi></dd></div>
                <div className="flex items-center justify-between gap-3"><dt className="text-text-muted">رمز موقت</dt><dd><bdi dir="ltr" className="select-all text-body-lg font-bold">{temp.password}</bdi></dd></div>
              </dl>
              <Button onClick={() => { void navigator.clipboard?.writeText(temp.password); toast.success('رمز کپی شد') }}><Copy data-icon="inline-start" aria-hidden /> کپی رمز</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
