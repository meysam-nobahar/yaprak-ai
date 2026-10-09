import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Bell, Bot, MessageSquareText, Plug, SlidersHorizontal, Sparkles, UserCog, Users } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { AdminPage } from '@/components/Admin/AdminPage'
import { AiSettings } from '@/components/Admin/AiSettings'
import { AssistantSettings } from '@/components/Admin/AssistantSettings'
import { AuthSmsSettings } from '@/components/Admin/AuthSmsSettings'
import { BotSettings } from '@/components/Admin/BotSettings'
import { ModelSettings } from '@/components/Admin/ModelSettings'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { adminMiscService } from '@/services/adminOps.service'
import { useAuthStore } from '@/store/auth.store'
import type { TeamMember } from '@/types/admin'

const ROLE_LABEL: Record<TeamMember['role'], string> = { admin: 'مدیر سیستم', manager: 'مدیر فروش', support: 'پشتیبان' }

const profileSchema = z.object({
  name: z.string().trim().min(3, 'نام را کامل بنویسید.'),
  email: z.string().email('ایمیل معتبر نیست.'),
})

const NOTIFS = [
  { key: 'lead', title: 'مشتری جدید', desc: 'وقتی مشتری تازه‌ای ثبت می‌شود.' },
  { key: 'handoff', title: 'نیاز به پاسخ انسانی', desc: 'وقتی دستیار تحویل گفتگو را پیشنهاد می‌دهد.' },
  { key: 'project', title: 'پروژه‌ی تکمیل‌شده', desc: 'وقتی مشتری نتیجه‌ی نهایی می‌گیرد.' },
  { key: 'digest', title: 'گزارش روزانه', desc: 'خلاصه‌ی عملکرد هر شب.' },
] as const

export function SettingsPage() {
  const user = useAuthStore((s) => s.user) as TeamMember
  const login = useAuthStore((s) => s.login)
  const [name, setName] = useState(user.name)
  const [email, setEmail] = useState(user.email)
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({})
  const [saving, setSaving] = useState(false)
  const [team, setTeam] = useState<TeamMember[] | null>(null)
  const [prefs, setPrefs] = useState<Record<string, boolean>>({ lead: true, handoff: true, project: false, digest: true })

  useEffect(() => { adminMiscService.team().then(setTeam) }, [])

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    const parsed = profileSchema.safeParse({ name, email })
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors
      return setErrors({ name: f.name?.[0], email: f.email?.[0] })
    }
    setErrors({})
    setSaving(true)
    await new Promise((r) => setTimeout(r, 400))
    login({ ...user, name: parsed.data.name, email: parsed.data.email })
    setSaving(false)
    toast.success('پروفایل ذخیره شد')
  }

  return (
    <AdminPage title="تنظیمات" description="پروفایل، تیم، هوش مصنوعی و اعلان‌ها.">
      <Tabs defaultValue="profile" dir="rtl" className="gap-5">
        <TabsList variant="line" className="w-full justify-start overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-border-soft p-0 group-data-horizontal/tabs:h-12 sm:w-fit">
          <TabsTrigger value="profile" className="h-12 gap-2 px-5"><UserCog className="size-4" aria-hidden /> پروفایل</TabsTrigger>
          <TabsTrigger value="team" className="h-12 gap-2 px-5"><Users className="size-4" aria-hidden /> تیم</TabsTrigger>
          <TabsTrigger value="ai" className="h-12 gap-2 px-5"><Sparkles className="size-4" aria-hidden /> هوش مصنوعی</TabsTrigger>
          <TabsTrigger value="assistant" className="h-12 gap-2 px-5"><Bot className="size-4" aria-hidden /> دستیار پاسخگو</TabsTrigger>
          <TabsTrigger value="bots" className="h-12 gap-2 px-5"><Plug className="size-4" aria-hidden /> ربات‌ها</TabsTrigger>
          <TabsTrigger value="models" className="h-12 gap-2 px-5"><SlidersHorizontal className="size-4" aria-hidden /> مدل‌ها و پرامپت</TabsTrigger>
          <TabsTrigger value="auth" className="h-12 gap-2 px-5"><MessageSquareText className="size-4" aria-hidden /> ورود و پیامک</TabsTrigger>
          <TabsTrigger value="notifications" className="h-12 gap-2 px-5"><Bell className="size-4" aria-hidden /> اعلان‌ها</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <Card data-anim="block" className="max-w-2xl">
            <CardHeader className="px-6">
              <CardTitle>پروفایل شما</CardTitle>
              <CardDescription>این اطلاعات در گفتگوها و یادداشت‌ها نمایش داده می‌شود.</CardDescription>
            </CardHeader>
            <CardContent className="px-6">
              <form onSubmit={saveProfile} noValidate className="flex flex-col gap-6">
                <div className="flex items-center gap-4">
                  <Avatar className="size-16"><AvatarFallback className="bg-brand-sage/60 text-h3 font-bold text-brand-green">{name.charAt(0)}</AvatarFallback></Avatar>
                  <div className="flex flex-col"><span className="text-body-lg font-bold">{user.name}</span><span className="text-label text-text-muted">{ROLE_LABEL[user.role]}</span></div>
                </div>
                <FieldGroup>
                  <Field data-invalid={Boolean(errors.name)}>
                    <FieldLabel htmlFor="s-name">نام و نام خانوادگی</FieldLabel>
                    <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.name)} />
                    {errors.name && <FieldError>{errors.name}</FieldError>}
                  </Field>
                  <Field data-invalid={Boolean(errors.email)}>
                    <FieldLabel htmlFor="s-email">ایمیل</FieldLabel>
                    <Input id="s-email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={Boolean(errors.email)} className="text-start" />
                    {errors.email && <FieldError>{errors.email}</FieldError>}
                  </Field>
                </FieldGroup>
                <Button type="submit" size="lg" className="w-fit" disabled={saving}>{saving && <Spinner data-icon="inline-start" />} ذخیره‌ی پروفایل</Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="team">
          <Card data-anim="block" className="gap-0 overflow-hidden py-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-soft hover:bg-surface-soft">
                  <TableHead className="h-12 px-5">عضو</TableHead>
                  <TableHead className="hidden sm:table-cell">ایمیل</TableHead>
                  <TableHead>نقش</TableHead>
                  <TableHead>فعال</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {team === null && <TableRow><TableCell colSpan={4} className="p-4"><Skeleton className="h-24" /></TableCell></TableRow>}
                {team?.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="px-5 py-3">
                      <span className="flex items-center gap-3"><Avatar className="size-9"><AvatarFallback className="bg-brand-sage/60 font-bold text-brand-green">{m.name.charAt(0)}</AvatarFallback></Avatar><span className="text-body font-bold">{m.name}</span></span>
                    </TableCell>
                    <TableCell className="hidden text-label text-text-secondary sm:table-cell"><bdi dir="ltr">{m.email}</bdi></TableCell>
                    <TableCell>
                      <Select value={m.role} onValueChange={(v) => setTeam((l) => l?.map((x) => (x.id === m.id ? { ...x, role: v as TeamMember['role'] } : x)) ?? l)} dir="rtl">
                        <SelectTrigger className="h-10 w-36" aria-label={`نقش ${m.name}`}><SelectValue /></SelectTrigger>
                        <SelectContent dir="rtl">{Object.entries(ROLE_LABEL).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell><Switch checked={m.active} disabled={m.id === user.id} onCheckedChange={(v) => { setTeam((l) => l?.map((x) => (x.id === m.id ? { ...x, active: v } : x)) ?? l); toast.success(v ? `${m.name} فعال شد` : `${m.name} غیرفعال شد`) }} aria-label={`فعال بودن ${m.name}`} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="ai"><AiSettings /></TabsContent>

        <TabsContent value="assistant"><AssistantSettings /></TabsContent>

        <TabsContent value="bots"><BotSettings /></TabsContent>

        <TabsContent value="models"><ModelSettings /></TabsContent>

        <TabsContent value="auth"><AuthSmsSettings /></TabsContent>

        <TabsContent value="notifications">
          <Card data-anim="block" className="max-w-2xl">
            <CardHeader className="px-6">
              <CardTitle>اعلان‌ها</CardTitle>
              <CardDescription>تعیین کنید برای چه رویدادهایی خبر بگیرید.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 px-6">
              {NOTIFS.map((n) => (
                <label key={n.key} className="flex min-h-16 cursor-pointer items-center justify-between gap-4 rounded-sm border border-border-soft px-4 py-3 transition-colors hover:bg-surface-soft">
                  <span className="flex flex-col gap-0.5"><span className="text-body font-semibold">{n.title}</span><span className="text-caption text-text-muted">{n.desc}</span></span>
                  <Switch checked={prefs[n.key]} onCheckedChange={(v) => { setPrefs({ ...prefs, [n.key]: v }); toast.success('ترجیح اعلان ذخیره شد') }} />
                </label>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </AdminPage>
  )
}
