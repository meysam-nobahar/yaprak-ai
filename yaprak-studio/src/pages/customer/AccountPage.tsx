import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, CalendarDays, Check, Download, Headset, ImageOff, LogOut, MapPin, MessageCircle, Pencil, Plus, Sparkles, Trash2, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { InstallAppCard } from '@/components/Common/InstallApp'
import { DeleteAccount } from '@/components/Customer/DeleteAccount'
import { JalaliDateField, PlaceFields } from '@/components/Customer/ProfileFields'
import type { Place } from '@/components/Customer/ProfileFields'
import { CustomerShell } from '@/components/Layout/CustomerShell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
import { projectService } from '@/services/project.service'
import { projectTitle } from '@/lib/projects'
import type { SavedProject } from '@/types/journey'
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
  const { photo, results, projectId } = useProjectStore()
  const [saved, setSaved] = useState<SavedProject[] | null>(null)
  const [zoomSaved, setZoomSaved] = useState<SavedProject | null>(null)
  const savedIds = new Set((saved ?? []).map((p) => p.id))
  useEffect(() => { projectService.getSavedProjects().then(setSaved).catch(() => setSaved([])) }, [])
  // removing asks nothing but can be undone for a few seconds
  const removeSaved = (p: SavedProject) => {
    setSaved((list) => (list ?? []).filter((x) => x.id !== p.id))
    void projectService.removeProject(p.id)
    toast('پروژه حذف شد', { description: p.title, action: { label: 'برگرداندن', onClick: () => { void projectService.saveProject(p).then(() => projectService.getSavedProjects().then(setSaved)) } } })
  }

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
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-7">
        {/* who you are, in one row */}
        <section data-anim="block" className="flex flex-col gap-4 rounded-3xl bg-surface p-4 shadow-raised">
          {customer ? (
            <>
              <div className="flex items-center gap-3">
                <span className="bg-brand-gradient flex size-14 shrink-0 items-center justify-center rounded-full text-h3 font-bold text-white shadow-brand">{customer.name.charAt(0).toUpperCase()}</span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <h1 className="truncate text-h3 font-bold">{customer.name}</h1>
                  <bdi dir="ltr" className="w-fit text-label text-text-muted">{formatPhoneFa(customer.mobile)}</bdi>
                </div>
                {!editing && <Button variant="secondary" size="sm" onClick={startEdit}><Pencil data-icon="inline-start" aria-hidden /> ویرایش</Button>}
              </div>
              {editing ? (
                <form className="rise-in flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); void save() }}>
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
                <dl className="grid grid-cols-3 divide-x divide-x-reverse divide-border-soft text-center text-label">
                  <div className="flex flex-col gap-0.5 px-2"><dt className="flex items-center justify-center gap-1 text-caption text-text-muted"><MapPin className="size-3.5" aria-hidden /> شهر</dt><dd className="truncate font-bold">{customer.city ?? '—'}</dd></div>
                  <div className="flex flex-col gap-0.5 px-2"><dt className="flex items-center justify-center gap-1 text-caption text-text-muted"><CalendarDays className="size-3.5" aria-hidden /> تولد</dt><dd className="truncate font-bold">{customer.birthDate ? `${toFa(Number(customer.birthDate.split('/')[2]))} ${JALALI_MONTHS[Number(customer.birthDate.split('/')[1]) - 1]}` : '—'}</dd></div>
                  <div className="flex flex-col gap-0.5 px-2"><dt className="flex items-center justify-center gap-1 text-caption text-text-muted"><Sparkles className="size-3.5" aria-hidden /> تصویر</dt><dd className="font-bold">{previews ? toFa(previews.length) : '…'}</dd></div>
                </dl>
              )}
            </>
          ) : (
            <div className="flex items-center gap-3">
              <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-leaf-soft text-brand-green"><UserRound className="size-6" strokeWidth={1.6} aria-hidden /></span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <h1 className="text-body-lg font-bold">وارد حساب خود شوید</h1>
                <p className="text-caption leading-relaxed text-text-muted">{quota ? (quota.left > 0 ? `${toFa(quota.left)} تصویر رایگان در این دستگاه دارید.` : 'تصویرهای رایگان این دستگاه تمام شده است.') : 'تصویرهایتان روی هر دستگاهی با شما می‌ماند.'}</p>
              </div>
              <Button onClick={() => openAuth()} aria-label="ورود / ثبت‌نام">ورود</Button>
            </div>
          )}
        </section>

        {/* what the customer came back for: the room in progress, the projects kept, then every picture */}
        <section id="projects" aria-label="پروژه‌های من" className="flex scroll-mt-24 flex-col gap-3">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h2 className="text-h3 font-bold">پروژه‌های من</h2>
            <Button asChild variant="secondary" size="sm"><Link to="/start"><Plus data-icon="inline-start" aria-hidden /> پروژهٔ تازه</Link></Button>
          </div>

          {photo && !savedIds.has(projectId) && (
            <Link to={current ? '/result' : '/studio'} className="press flex items-center gap-3 rounded-xl bg-surface p-3 shadow-raised">
              <img src={current?.imageUrl ?? photo.url} alt="" className="size-16 shrink-0 rounded-md object-cover" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-caption font-semibold text-brass-ink">در حال طراحی · ذخیره نشده</span>
                <span className="truncate text-body font-bold">{current ? projectTitle(current.productName, current.fabricName) : 'اتاق تازه'}</span>
                <span className="text-caption text-text-muted">{current ? `${toFa(results.length)} نسخه ساخته شده` : 'هنوز تصویری ساخته نشده'}</span>
              </span>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-text-primary"><ArrowLeft className="size-5" aria-hidden /></span>
            </Link>
          )}

          {saved === null ? (
            <Skeleton className="h-[88px] rounded-xl" />
          ) : saved.length > 0 && (
            <ul aria-label="پروژه‌های ذخیره‌شده" className="flex flex-col divide-y divide-border-soft overflow-hidden rounded-xl bg-surface shadow-raised">
              {saved.map((p) => {
                const here = p.id === projectId
                return (
                  <li key={p.id} className="flex items-center gap-3 p-3">
                    <Link to={here ? p.resumePath : '#'} onClick={(e) => { if (!here) { e.preventDefault(); setZoomSaved(p) } }} className="press flex min-w-0 flex-1 items-center gap-3">
                      <span className="relative size-16 shrink-0 overflow-hidden rounded-md bg-surface-soft">
                        <ImageOff className="absolute inset-0 m-auto size-5 text-text-muted" aria-hidden />
                        {p.imageUrl && <img src={p.imageUrl} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        {here && <span className="text-caption font-semibold text-brass-ink">همین اتاق · باز است</span>}
                        <span className="line-clamp-2 text-label font-bold">{p.title}</span>
                        <span className="flex min-w-0 items-center gap-1.5 text-caption text-text-muted">
                          {p.fabricHex && <span className="size-2.5 shrink-0 rounded-full shadow-[0_0_0_1px_var(--color-border-soft)]" style={{ backgroundColor: p.fabricHex }} aria-hidden />}
                          <span className="truncate tabular-nums">{p.versions > 0 ? `${toFa(p.versions)} نسخه` : 'بدون تصویر'} · ذخیره {timeAgoFa(p.savedAt)}</span>
                        </span>
                      </span>
                    </Link>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`حذف پروژهٔ ${p.title}`} className="shrink-0 text-text-muted" onClick={() => removeSaved(p)}>
                      <Trash2 aria-hidden />
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}

          {previews === null ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="aspect-[4/3] rounded-xl" />)}</div>
          ) : previews.length === 0 ? (
            !photo && saved?.length === 0 && (
              <div className="flex flex-col items-center gap-3 overflow-hidden rounded-2xl bg-surface pb-6 text-center shadow-raised">
                <img src="/images/brand/gallery-warm.webp" alt="" loading="lazy" className="aspect-[2/1] w-full object-cover" />
                <p className="px-4 text-body-lg font-bold">اولین اتاقتان را بچینید</p>
                <p className="max-w-sm px-4 text-label text-text-secondary">یک عکس از اتاقتان بگذارید و مبل را در خانهٔ خودتان ببینید.</p>
                <Button asChild><Link to="/start">شروع پروژه</Link></Button>
              </div>
            )
          ) : (
            <>
              <h3 className="pt-2 text-body-lg font-bold">همهٔ تصویرهای ساخته‌شده</h3>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {previews.map((p) => (
                  <button key={p.id} type="button" onClick={() => setZoom(p)} className="press group relative block aspect-[4/5] cursor-pointer overflow-hidden rounded-xl bg-surface-soft text-start shadow-raised">
                    <ImageOff className="absolute inset-0 m-auto size-6 text-text-muted" aria-hidden />
                    <img src={p.imageUrl} alt={`${p.productName} در اتاق شما`} loading="lazy" className="absolute inset-0 size-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                    <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
                    <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 p-2.5 text-white">
                      <span className="truncate text-label font-bold">{p.productName}</span>
                      <span className="flex items-center gap-1.5 text-caption text-white/80"><span className="size-2.5 shrink-0 rounded-full shadow-[0_0_0_1px_rgba(255,255,255,0.5)]" style={{ backgroundColor: p.fabricHex }} aria-hidden /> <span className="truncate">{p.fabricName} · {timeAgoFa(p.createdAt)}</span></span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
          {!customer && ((previews?.length ?? 0) > 0 || (saved?.length ?? 0) > 0) && (
            <p className="px-1 text-caption text-text-muted">این پروژه‌ها فقط روی همین دستگاه دیده می‌شوند. با ورود به حساب، همه‌جا همراهتان می‌مانند.</p>
          )}
        </section>

        {/* the rest, as a short list */}
        <section data-anim="block" className="flex flex-col gap-3">
          <h2 className="text-h3 font-bold">گفتگو با یاپراک</h2>
          <div className="flex flex-col gap-3 rounded-3xl bg-surface p-4 shadow-raised">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-leaf-soft text-brand-green"><MessageCircle className="size-5" strokeWidth={1.6} aria-hidden /></span>
              <p className="min-w-0 flex-1 text-label leading-relaxed text-text-secondary">
                {conv
                  ? conv.status === 'human' || conv.status === 'waiting_human'
                    ? `پیگیری شمارهٔ ${toFa(conv.ticketNo)}${conv.assignedName ? ` · ${conv.assignedName}` : ''}`
                    : 'گفتگوی شما ذخیره شده است و هر وقت بخواهید ادامه می‌دهید.'
                  : 'هر سؤالی دارید از دستیار هوشمند بپرسید؛ اگر لازم شد کارشناس یاپراک جواب می‌دهد.'}
                {conv && conv.unreadCustomer > 0 && <Badge className="ms-2 bg-warning text-text-primary">{toFa(conv.unreadCustomer)} پیام تازه</Badge>}
              </p>
              {status && <span className={cn('shrink-0 rounded-full px-3 py-1 text-caption font-semibold', status.tone)}>{status.label}</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button className="flex-1" onClick={() => openChat(true)}><MessageCircle data-icon="inline-start" aria-hidden /> {conv ? 'ادامهٔ گفتگو' : 'شروع گفتگو'}</Button>
              {API_ENABLED && (!conv || conv.status === 'ai' || conv.status === 'resolved') && (
                <Button variant="outline" className="flex-1" onClick={() => openChat(true)}><Headset data-icon="inline-start" aria-hidden /> کارشناس می‌خواهم</Button>
              )}
            </div>
          </div>
        </section>

        <div data-anim="block" className="empty:hidden"><BotLinkCard variant="account" /></div>
        <InstallAppCard />

        {customer && (
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="ghost" className="text-error" onClick={() => { signOut(); toast('از حساب خارج شدید') }}><LogOut data-icon="inline-start" aria-hidden /> خروج از حساب</Button>
            <DeleteAccount onDeleted={() => { signOut(); toast('حساب و اطلاعات شما پاک شد'); navigate('/start') }} />
          </div>
        )}
      </div>

      <Dialog open={Boolean(zoomSaved)} onOpenChange={(o) => !o && setZoomSaved(null)}>
        <DialogContent className="max-w-[min(96vw,1000px)] gap-3 overflow-hidden p-3 sm:max-w-[min(96vw,1000px)]" dir="rtl">
          <DialogTitle className="px-1 text-body-lg">{zoomSaved?.title}</DialogTitle>
          <DialogDescription className="px-1 text-caption text-text-muted">{zoomSaved && `${zoomSaved.versions > 0 ? `${toFa(zoomSaved.versions)} نسخه` : 'بدون تصویر'} · ذخیره ${timeAgoFa(zoomSaved.savedAt)}`}</DialogDescription>
          {zoomSaved?.imageUrl && <img src={zoomSaved.imageUrl} alt="" className="max-h-[70dvh] w-full rounded-lg object-contain" />}
          {zoomSaved?.imageUrl && <Button asChild variant="outline" className="w-fit"><a href={zoomSaved.imageUrl} download="yaprak.jpg"><Download data-icon="inline-start" aria-hidden /> دانلود</a></Button>}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(zoom)} onOpenChange={(o) => !o && setZoom(null)}>
        <DialogContent className="max-w-[min(96vw,1000px)] gap-3 overflow-hidden p-3 sm:max-w-[min(96vw,1000px)]" dir="rtl">
          <DialogTitle className="px-1 text-body-lg">{zoom?.productName} · {zoom?.fabricName}</DialogTitle>
          <DialogDescription className="sr-only">نمای بزرگ تصویر</DialogDescription>
          {zoom && <img src={zoom.imageUrl} alt="" className="max-h-[75dvh] w-full rounded-lg object-contain" />}
          {zoom && (
            <Button asChild variant="outline" className="w-fit"><a href={zoom.imageUrl} download="yaprak-preview.jpg"><Download data-icon="inline-start" aria-hidden /> دانلود</a></Button>
          )}
        </DialogContent>
      </Dialog>
    </CustomerShell>
  )
}
