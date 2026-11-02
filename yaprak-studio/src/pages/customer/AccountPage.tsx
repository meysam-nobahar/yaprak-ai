import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, CalendarDays, Check, Clock3, Download, FolderOpen, Headset, ImageOff, LogOut, MapPin, MessageCircle, Pencil, Plus, Sparkles, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { InstallAppCard } from '@/components/Common/InstallApp'
import { DeleteAccount } from '@/components/Customer/DeleteAccount'
import { JalaliDateField, PlaceFields } from '@/components/Customer/ProfileFields'
import type { Place } from '@/components/Customer/ProfileFields'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { PageHeading } from '@/components/Layout/PageHeading'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { JALALI_MONTHS, completeJalali } from '@/lib/jalali'
import { Skeleton } from '@/components/ui/skeleton'
import { BotLinkCard } from '@/components/Customer/BotLinkCard'
import { useFreeQuota } from '@/hooks/useFreeQuota'
import { API_ENABLED } from '@/lib/api'
import { chatService } from '@/services/chat.service'
import type { Snapshot } from '@/services/chat.service'
import { customerAuthService } from '@/services/customerAuth.service'
import { generationService } from '@/services/generation.service'
import type { PastPreview } from '@/services/generation.service'
import { useChatDock } from '@/store/chatDock.store'
import { useCustomerStore } from '@/store/customer.store'
import { useProjectStore } from '@/store/project.store'
import { formatPhoneFa, toFa } from '@/utils/format'
import { timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

const STATUS: Record<string, { label: string; tone: string }> = {
  ai: { label: 'با دستیار هوشمند', tone: 'bg-info/10 text-info' },
  waiting_human: { label: 'منتظر کارشناس', tone: 'bg-warning/10 text-text-primary' },
  human: { label: 'با کارشناس', tone: 'bg-success/10 text-success' },
  resolved: { label: 'بسته‌شده', tone: 'bg-border-soft text-text-secondary' },
}

const msg = (e: unknown) => (e instanceof Error ? e.message : undefined)

/** "حساب من": who I am, what I built, and every conversation with the team, in one place. */
export function AccountPage() {
  const { hash } = useLocation()
  const customer = useCustomerStore((s) => s.customer)
  const token = useCustomerStore((s) => s.token)
  const signIn = useCustomerStore((s) => s.signIn)
  const signOut = useCustomerStore((s) => s.signOut)
  const navigate = useNavigate()
  const openAuth = useCustomerStore((s) => s.openAuth)
  const openChat = useChatDock((s) => s.setOpen)
  const quota = useFreeQuota()
  const { photo, results, title } = useProjectStore()

  const [previews, setPreviews] = useState<PastPreview[] | null>(null)
  const [chat, setChat] = useState<Snapshot | null>(null)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [place, setPlace] = useState<Place>({ province: '', city: '', address: '' })
  const [birth, setBirth] = useState('')
  const [saving, setSaving] = useState(false)
  const [zoom, setZoom] = useState<PastPreview | null>(null)

  useEffect(() => {
    generationService.listMine().then(setPreviews).catch(() => setPreviews([]))
  }, [token])

  useEffect(() => {
    if (!API_ENABLED) return
    chatService.load().then(setChat).catch(() => undefined)
  }, [token])

  // a link such as /account#projects scrolls to its section once the page is there
  useEffect(() => {
    if (!hash) return
    const id = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350)
    return () => clearTimeout(id)
  }, [hash, previews])

  const startEdit = () => {
    setName(customer?.name ?? '')
    setPlace({ province: customer?.province ?? '', city: customer?.city ?? '', address: customer?.address ?? '' })
    setBirth(customer?.birthDate ?? '')
    setEditing(true)
  }

  const save = async () => {
    if (!customer || !token) return
    setSaving(true)
    try {
      const next = await customerAuthService.updateProfile({
        name: name.trim(),
        province: place.province || null,
        ...(place.city.trim().length >= 2 ? { city: place.city.trim() } : {}),
        address: place.address.trim() || null,
        birthDate: completeJalali(birth) || null,
      })
      signIn({ ...customer, ...next }, token)
      setEditing(false)
      toast.success('اطلاعات شما ذخیره شد')
    } catch (e) {
      toast.error('ذخیره نشد', { description: msg(e) })
    } finally {
      setSaving(false)
    }
  }

  const current = [...results].sort((a, b) => a.versionNumber - b.versionNumber).at(-1)
  const conv = chat?.conversation
  const status = conv ? STATUS[conv.status] : null

  return (
    <CustomerShell step={0} heading="حساب من" backTo="/start">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
        <PageHeading title={customer ? `سلام ${customer.name}` : 'حساب شما'} description="پروفایل، پیش‌نمایش‌های ساخته‌شده و گفتگوهایتان با یاپراک، همه یک‌جا." />
        <InstallAppCard />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <section data-anim="block" className="relative isolate flex flex-col gap-5 overflow-hidden rounded-[28px] border border-border-soft bg-surface p-5 sm:p-6">
            <span aria-hidden className="bg-tufting absolute inset-0 -z-10 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent_60%)]" />
            {customer ? (
              <>
                <div className="flex items-center gap-4">
                  <span className="bg-brand-gradient flex size-16 shrink-0 items-center justify-center rounded-full text-h2 font-bold text-white shadow-[0_12px_30px_-12px_rgba(87,97,64,0.8)]">{customer.name.charAt(0).toUpperCase()}</span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <h2 className="truncate text-h3 font-bold">{customer.name}</h2>
                    <bdi dir="ltr" className="w-fit text-label text-text-muted">{formatPhoneFa(customer.mobile)}</bdi>
                  </div>
                  {!editing && (
                    <Button variant="outline" size="sm" className="rounded-full" onClick={startEdit}><Pencil data-icon="inline-start" aria-hidden /> ویرایش</Button>
                  )}
                </div>
                {editing ? (
                  <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); void save() }}>
                    <label className="flex flex-col gap-2 text-label font-semibold">
                      نام و نام خانوادگی
                      <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} className="h-12 rounded-2xl" />
                    </label>
                    <PlaceFields value={place} onChange={setPlace} />
                    <JalaliDateField value={birth} onChange={setBirth} />
                    <p className="text-caption text-text-muted">شمارهٔ موبایل همان ورود شماست و از اینجا تغییر نمی‌کند.</p>
                    <div className="flex gap-2">
                      <Button type="submit" disabled={saving || name.trim().length < 2}><Check data-icon="inline-start" aria-hidden /> {saving ? 'در حال ذخیره…' : 'ذخیره'}</Button>
                      <Button type="button" variant="ghost" onClick={() => setEditing(false)}>انصراف</Button>
                    </div>
                  </form>
                ) : (
                  <dl className="grid grid-cols-3 gap-2 text-label">
                    <div className="flex flex-col gap-1 rounded-2xl border border-border-soft bg-surface/80 p-3"><dt className="flex items-center gap-1.5 text-caption text-text-muted"><MapPin className="size-3.5" aria-hidden /> شهر</dt><dd className="truncate font-bold">{customer.city ?? '—'}</dd></div>
                    <div className="flex flex-col gap-1 rounded-2xl border border-border-soft bg-surface/80 p-3"><dt className="flex items-center gap-1.5 text-caption text-text-muted"><CalendarDays className="size-3.5" aria-hidden /> تولد</dt><dd className="truncate font-bold">{customer.birthDate ? `${toFa(Number(customer.birthDate.split('/')[2]))} ${JALALI_MONTHS[Number(customer.birthDate.split('/')[1]) - 1]}` : '—'}</dd></div>
                    <div className="flex flex-col gap-1 rounded-2xl border border-border-soft bg-surface/80 p-3"><dt className="flex items-center gap-1.5 text-caption text-text-muted"><Sparkles className="size-3.5" aria-hidden /> پیش‌نمایش</dt><dd className="font-bold">{previews ? toFa(previews.length) : '…'}</dd></div>
                  </dl>
                )}
              </>
            ) : (
              <div className="flex flex-col items-start gap-4">
                <span className="flex size-14 items-center justify-center rounded-full bg-leaf-soft text-brand-green"><UserRound className="size-7" strokeWidth={1.6} aria-hidden /></span>
                <div className="flex flex-col gap-1">
                  <h2 className="text-h3 font-bold">وارد حساب خود شوید</h2>
                  <p className="text-label leading-relaxed text-text-secondary">پیش‌نمایش‌ها و گفتگوهایتان روی هر دستگاهی با شما می‌ماند.</p>
                </div>
                <Button size="lg" onClick={() => openAuth()}>ورود / ثبت‌نام</Button>
                {quota && <p className="text-caption text-text-muted">{quota.left > 0 ? `${toFa(quota.left)} ساخت رایگان در این دستگاه باقی مانده است.` : 'ساخت‌های رایگان این دستگاه تمام شده است.'}</p>}
              </div>
            )}
          </section>

          <Card data-anim="block" className="gap-4 rounded-[28px] border-border-soft p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-body-lg font-bold"><MessageCircle className="size-5 text-brand-green" aria-hidden /> گفتگو با یاپراک</h2>
              {status && <span className={cn('rounded-full px-3 py-1 text-caption font-semibold', status.tone)}>{status.label}</span>}
            </div>
            <p className="text-label leading-relaxed text-text-secondary">
              {conv
                ? conv.status === 'human' || conv.status === 'waiting_human'
                  ? `پیگیری شمارهٔ ${toFa(conv.ticketNo)}${conv.assignedName ? ` · ${conv.assignedName}` : ''}`
                  : 'گفتگوی شما ذخیره شده است و هر وقت بخواهید ادامه می‌دهید.'
                : 'هر سؤالی دارید از دستیار هوشمند بپرسید؛ اگر لازم شد کارشناس یاپراک جواب می‌دهد.'}
              {conv && conv.unreadCustomer > 0 && <Badge className="ms-2 bg-warning text-text-primary">{toFa(conv.unreadCustomer)} پیام تازه</Badge>}
            </p>
            <div className="mt-auto flex flex-wrap gap-2">
              <Button onClick={() => openChat(true)}><MessageCircle data-icon="inline-start" aria-hidden /> {conv ? 'ادامهٔ گفتگو' : 'شروع گفتگو'}</Button>
              {API_ENABLED && (!conv || conv.status === 'ai' || conv.status === 'resolved') && (
                <Button variant="outline" onClick={() => openChat(true)}><Headset data-icon="inline-start" aria-hidden /> کارشناس می‌خواهم</Button>
              )}
            </div>
          </Card>
        </div>

        <div data-anim="block"><BotLinkCard variant="account" /></div>

        {photo && (
          <Card data-anim="block" className="flex-row items-center gap-4 rounded-[28px] border-border-soft p-4 sm:p-5">
            <img src={current?.imageUrl ?? photo.url} alt="" className="size-20 shrink-0 rounded-2xl object-cover sm:size-24" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-caption font-semibold text-brand-green">پروژهٔ در جریان</p>
              <h2 className="truncate text-body-lg font-bold">{title}</h2>
              <p className="text-caption text-text-muted">{current ? `${toFa(results.length)} نسخه ساخته شده` : 'هنوز پیش‌نمایشی ساخته نشده'}</p>
            </div>
            <Button asChild><Link to={current ? '/result' : '/studio'}>ادامه <ArrowLeft aria-hidden /></Link></Button>
          </Card>
        )}

        <section id="projects" aria-label="پیش‌نمایش‌های من" className="flex scroll-mt-24 flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-h3 font-bold"><FolderOpen className="size-5 text-brand-green" aria-hidden /> پیش‌نمایش‌های من</h2>
            <Button asChild variant="outline"><Link to="/start"><Plus data-icon="inline-start" aria-hidden /> پروژهٔ تازه</Link></Button>
          </div>
          {previews === null ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="aspect-[4/3] rounded-[22px]" />)}</div>
          ) : previews.length === 0 ? (
            <Card className="items-center gap-3 rounded-[28px] border-border-soft p-8 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-accent text-brand-green"><Sparkles className="size-6" aria-hidden /></span>
              <p className="text-body-lg font-bold">هنوز پیش‌نمایشی نساخته‌اید</p>
              <p className="max-w-sm text-label text-text-secondary">عکس اتاقتان را بدهید تا در چند ثانیه مبل مناسب را روی همان اتاق ببینید.</p>
              <Button asChild><Link to="/start">شروع پروژه</Link></Button>
            </Card>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {previews.map((p) => (
                <button key={p.id} type="button" onClick={() => setZoom(p)} className="group flex cursor-pointer flex-col overflow-hidden rounded-[22px] border border-border-soft bg-surface p-1.5 text-start transition-shadow hover:shadow-[0_24px_50px_-34px_rgba(25,28,24,0.45)]">
                  <span className="relative block aspect-[4/3] overflow-hidden rounded-[17px] bg-surface-soft">
                    <ImageOff className="absolute inset-0 m-auto size-6 text-text-muted" aria-hidden />
                    <img src={p.imageUrl} alt={`${p.productName} در اتاق شما`} loading="lazy" className="relative size-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                  </span>
                  <span className="flex flex-col gap-1 px-2 py-2.5">
                    <span className="flex items-center gap-2 text-label font-bold"><span className="size-3 shrink-0 rounded-full border border-border-soft" style={{ backgroundColor: p.fabricHex }} aria-hidden /> <span className="truncate">{p.productName} · {p.fabricName}</span></span>
                    <span className="flex items-center gap-1 text-caption text-text-muted"><Clock3 className="size-3" aria-hidden /> {timeAgoFa(p.createdAt)}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          {!customer && previews && previews.length > 0 && (
            <p className="rounded-lg bg-surface-soft p-3 text-caption text-text-secondary">این پیش‌نمایش‌ها فقط روی همین دستگاه دیده می‌شوند. با ورود به حساب، گفتگوهایتان هم همراهتان می‌ماند.</p>
          )}
        </section>

        {customer && (
          <div className="flex justify-start">
            <Button variant="ghost" className="text-error" onClick={() => { signOut(); toast('از حساب خارج شدید') }}><LogOut data-icon="inline-start" aria-hidden /> خروج از حساب</Button>
            <DeleteAccount onDeleted={() => { signOut(); toast('حساب و اطلاعات شما پاک شد'); navigate('/start') }} />
          </div>
        )}
      </div>

      <Dialog open={Boolean(zoom)} onOpenChange={(o) => !o && setZoom(null)}>
        <DialogContent className="max-w-[min(96vw,1000px)] gap-3 overflow-hidden p-3 sm:max-w-[min(96vw,1000px)]" dir="rtl">
          <DialogTitle className="px-1 text-body-lg">{zoom?.productName} · {zoom?.fabricName}</DialogTitle>
          <DialogDescription className="sr-only">نمای بزرگ پیش‌نمایش</DialogDescription>
          {zoom && <img src={zoom.imageUrl} alt="" className="max-h-[75dvh] w-full rounded-lg object-contain" />}
          {zoom && (
            <Button asChild variant="outline" className="w-fit"><a href={zoom.imageUrl} download="yaprak-preview.jpg"><Download data-icon="inline-start" aria-hidden /> دانلود</a></Button>
          )}
        </DialogContent>
      </Dialog>
    </CustomerShell>
  )
}
