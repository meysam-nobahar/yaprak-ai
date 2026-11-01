import { useState } from 'react'
import { Bell, Bot, BotMessageSquare, CalendarClock, MessageCircle, ClipboardList, FileText, Gauge, MessageSquareText, Plug, SlidersHorizontal, Sparkles, Users } from 'lucide-react'
import { toast } from 'sonner'
import { AdminPage } from '@/components/Admin/AdminPage'
import { AiSettings } from '@/components/Admin/AiSettings'
import { AuditPanel } from '@/components/Admin/AuditPanel'
import { AssistantSettings } from '@/components/Admin/AssistantSettings'
import { AssistantBotSettings } from '@/components/Admin/AssistantBotSettings'
import { AuthSmsSettings } from '@/components/Admin/AuthSmsSettings'
import { BookingPaymentSettings } from '@/components/Admin/BookingPaymentSettings'
import { BotSettings } from '@/components/Admin/BotSettings'
import { ModelSettings } from '@/components/Admin/ModelSettings'
import { LegalSettings } from '@/components/Admin/LegalSettings'
import { OpsSettingsCard } from '@/components/Admin/OpsSettings'
import { WhatsAppSettings } from '@/components/Admin/WhatsAppSettings'
import { TeamSettings } from '@/components/Admin/TeamSettings'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

const NOTIFS = [
  { key: 'lead', title: 'مشتری جدید', desc: 'وقتی مشتری تازه‌ای ثبت می‌شود.' },
  { key: 'handoff', title: 'نیاز به پاسخ انسانی', desc: 'وقتی دستیار تحویل گفتگو را پیشنهاد می‌دهد.' },
  { key: 'project', title: 'پروژه‌ی تکمیل‌شده', desc: 'وقتی مشتری نتیجه‌ی نهایی می‌گیرد.' },
  { key: 'digest', title: 'گزارش روزانه', desc: 'خلاصه‌ی عملکرد هر شب.' },
] as const

export function SettingsPage() {
  const desktop = useIsDesktop()
  const [prefs, setPrefs] = useState<Record<string, boolean>>({ lead: true, handoff: true, project: false, digest: true })

  return (
    <AdminPage title="تنظیمات" description="تیم، هوش مصنوعی، ربات‌ها و اعلان‌ها. (پروفایل و رمز شما: «حساب من».)">
      <Tabs defaultValue="team" dir="rtl" orientation={desktop ? 'vertical' : 'horizontal'} className="min-w-0 gap-5 lg:flex-row lg:items-start lg:gap-8 [&>[data-slot=tabs-content]]:min-w-0">
        <TabsList variant="line" className="w-full justify-start overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-border-soft p-0 group-data-horizontal/tabs:h-12 sm:w-fit sm:max-w-full group-data-vertical/tabs:sticky group-data-vertical/tabs:top-4 group-data-vertical/tabs:w-60 group-data-vertical/tabs:shrink-0 group-data-vertical/tabs:gap-0.5 group-data-vertical/tabs:overflow-visible group-data-vertical/tabs:rounded-2xl group-data-vertical/tabs:border group-data-vertical/tabs:bg-card group-data-vertical/tabs:p-2">
          <TabsTrigger value="team" className="h-12 gap-2 px-5 group-data-vertical/tabs:h-11 group-data-vertical/tabs:rounded-xl group-data-vertical/tabs:after:hidden group-data-vertical/tabs:data-active:bg-accent! group-data-vertical/tabs:data-active:font-bold group-data-vertical/tabs:data-active:text-brand-ink"><Users className="size-4" aria-hidden /> تیم</TabsTrigger>
          <TabsTrigger value="ops" className="h-12 gap-2 px-5 group-data-vertical/tabs:h-11 group-data-vertical/tabs:rounded-xl group-data-vertical/tabs:after:hidden group-data-vertical/tabs:data-active:bg-accent! group-data-vertical/tabs:data-active:font-bold group-data-vertical/tabs:data-active:text-brand-ink"><Gauge className="size-4" aria-hidden /> پاسخ‌گویی</TabsTrigger>
          <TabsTrigger value="booking" className="h-12 gap-2 px-5 group-data-vertical/tabs:h-11 group-data-vertical/tabs:rounded-xl group-data-vertical/tabs:after:hidden group-data-vertical/tabs:data-active:bg-accent! group-data-vertical/tabs:data-active:font-bold group-data-vertical/tabs:data-active:text-brand-ink"><CalendarClock className="size-4" aria-hidden /> رزرو و پرداخت</TabsTrigger>
          <TabsTrigger value="whatsapp" className="h-12 gap-2 px-5 group-data-vertical/tabs:h-11 group-data-vertical/tabs:rounded-xl group-data-vertical/tabs:after:hidden group-data-vertical/tabs:data-active:bg-accent! group-data-vertical/tabs:data-active:font-bold group-data-vertical/tabs:data-active:text-brand-ink"><MessageCircle className="size-4" aria-hidden /> واتس‌اپ</TabsTrigger>
          <TabsTrigger value="legal" className="h-12 gap-2 px-5 group-data-vertical/tabs:h-11 group-data-vertical/tabs:rounded-xl group-data-vertical/tabs:after:hidden group-data-vertical/tabs:data-active:bg-accent! group-data-vertical/tabs:data-active:font-bold group-data-vertical/tabs:data-active:text-brand-ink"><FileText className="size-4" aria-hidden /> قوانین</TabsTrigger>
          <TabsTrigger value="ai" className="h-12 gap-2 px-5 group-data-vertical/tabs:h-11 group-data-vertical/tabs:rounded-xl group-data-vertical/tabs:after:hidden group-data-vertical/tabs:data-active:bg-accent! group-data-vertical/tabs:data-active:font-bold group-data-vertical/tabs:data-active:text-brand-ink"><Sparkles className="size-4" aria-hidden /> هوش مصنوعی</TabsTrigger>
          <TabsTrigger value="assistant" className="h-12 gap-2 px-5 group-data-vertical/tabs:h-11 group-data-vertical/tabs:rounded-xl group-data-vertical/tabs:after:hidden group-data-vertical/tabs:data-active:bg-accent! group-data-vertical/tabs:data-active:font-bold group-data-vertical/tabs:data-active:text-brand-ink"><Bot className="size-4" aria-hidden /> دستیار پاسخگو</TabsTrigger>
          <TabsTrigger value="bots" className="h-12 gap-2 px-5 group-data-vertical/tabs:h-11 group-data-vertical/tabs:rounded-xl group-data-vertical/tabs:after:hidden group-data-vertical/tabs:data-active:bg-accent! group-data-vertical/tabs:data-active:font-bold group-data-vertical/tabs:data-active:text-brand-ink"><Plug className="size-4" aria-hidden /> ربات‌ها</TabsTrigger>
          <TabsTrigger value="manager-bot" className="h-12 gap-2 px-5 group-data-vertical/tabs:h-11 group-data-vertical/tabs:rounded-xl group-data-vertical/tabs:after:hidden group-data-vertical/tabs:data-active:bg-accent! group-data-vertical/tabs:data-active:font-bold group-data-vertical/tabs:data-active:text-brand-ink"><BotMessageSquare className="size-4" aria-hidden /> دستیار مدیر</TabsTrigger>
          <TabsTrigger value="models" className="h-12 gap-2 px-5 group-data-vertical/tabs:h-11 group-data-vertical/tabs:rounded-xl group-data-vertical/tabs:after:hidden group-data-vertical/tabs:data-active:bg-accent! group-data-vertical/tabs:data-active:font-bold group-data-vertical/tabs:data-active:text-brand-ink"><SlidersHorizontal className="size-4" aria-hidden /> مدل‌ها و پرامپت</TabsTrigger>
          <TabsTrigger value="auth" className="h-12 gap-2 px-5 group-data-vertical/tabs:h-11 group-data-vertical/tabs:rounded-xl group-data-vertical/tabs:after:hidden group-data-vertical/tabs:data-active:bg-accent! group-data-vertical/tabs:data-active:font-bold group-data-vertical/tabs:data-active:text-brand-ink"><MessageSquareText className="size-4" aria-hidden /> ورود و پیامک</TabsTrigger>
          <TabsTrigger value="audit" className="h-12 gap-2 px-5 group-data-vertical/tabs:h-11 group-data-vertical/tabs:rounded-xl group-data-vertical/tabs:after:hidden group-data-vertical/tabs:data-active:bg-accent! group-data-vertical/tabs:data-active:font-bold group-data-vertical/tabs:data-active:text-brand-ink"><ClipboardList className="size-4" aria-hidden /> دسترسی و گزارش</TabsTrigger>
          <TabsTrigger value="notifications" className="h-12 gap-2 px-5 group-data-vertical/tabs:h-11 group-data-vertical/tabs:rounded-xl group-data-vertical/tabs:after:hidden group-data-vertical/tabs:data-active:bg-accent! group-data-vertical/tabs:data-active:font-bold group-data-vertical/tabs:data-active:text-brand-ink"><Bell className="size-4" aria-hidden /> اعلان‌ها</TabsTrigger>
        </TabsList>

        <TabsContent value="team"><TeamSettings /></TabsContent>

        <TabsContent value="ops"><OpsSettingsCard /></TabsContent>

        <TabsContent value="booking"><BookingPaymentSettings /></TabsContent>

        <TabsContent value="whatsapp"><WhatsAppSettings /></TabsContent>

        <TabsContent value="legal"><LegalSettings /></TabsContent>

        <TabsContent value="ai"><AiSettings /></TabsContent>

        <TabsContent value="assistant"><AssistantSettings /></TabsContent>

        <TabsContent value="bots"><BotSettings /></TabsContent>

        <TabsContent value="manager-bot"><AssistantBotSettings /></TabsContent>

        <TabsContent value="models"><ModelSettings /></TabsContent>

        <TabsContent value="auth"><AuthSmsSettings /></TabsContent>

        <TabsContent value="audit"><AuditPanel /></TabsContent>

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
