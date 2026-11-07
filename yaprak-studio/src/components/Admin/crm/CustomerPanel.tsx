import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Box, Check, Copy, History, ImageIcon, MessagesSquare, Pencil, Phone, Plus, ReceiptText, Sparkles, StickyNote, UserRound, X } from 'lucide-react'
import { toast } from 'sonner'
import { CustomerQuotes } from '@/components/Quotes/CustomerQuotes'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { ToneBadge } from '@/components/Admin/ToneBadge'
import { CustomerTimeline } from '@/components/Admin/crm/CustomerTimeline'
import { StaffPreviewDialog } from '@/components/Admin/crm/StaffPreviewDialog'
import { NewSceneDialog } from '@/components/Admin/studio/NewSceneDialog'
import { NewChatDialog } from '@/components/Admin/inbox/NewChatDialog'
import { PreviewGallery } from '@/components/Admin/crm/PreviewGallery'
import { SendSmsDialog } from '@/components/Admin/crm/SendSmsDialog'
import { SendWhatsAppDialog } from '@/components/Admin/crm/SendWhatsAppDialog'
import { MemoryEditor } from '@/components/Admin/inbox/MemoryEditor'
import { StageStepper } from '@/components/Admin/crm/StageStepper'
import { avatarTint, dateFa } from '@/components/Admin/crm/crm-utils'
import { API_ENABLED } from '@/lib/api'
import { conversationService } from '@/services/conversation.service'
import { crmService } from '@/services/crm.service'
import type { CrmCustomer, CrmDetail, Stage, TeamMember } from '@/types/admin'
import { formatPhoneFa, toFa } from '@/utils/format'
import { clockFa, timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

const SUGGESTED_TAGS = ['فوری', 'گربه دارد', 'کودک دارد', 'اینستاگرام', 'مشاوره حضوری']

interface Props {
  customer: CrmCustomer
  team: TeamMember[]
  currentUser: TeamMember
  onChange: (customer: CrmCustomer) => void
}

const msg = (e: unknown) => (e instanceof Error ? e.message : 'انجام نشد.')

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-surface-soft p-3">
      <dt className="text-caption text-text-muted">{label}</dt>
      <dd className="text-label font-semibold">{children}</dd>
    </div>
  )
}

/** One customer's whole file. Changes (stage, owner, tags) are saved the moment they are made. */
export function CustomerPanel({ customer, team, currentUser, onChange }: Props) {
  const [detail, setDetail] = useState<CrmDetail | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [savingNote, setSavingNote] = useState(false)
  const [addingTag, setAddingTag] = useState(false)
  const [buildingPreview, setBuildingPreview] = useState(false)
  const [staging, setStaging] = useState(false)
  const [chatting, setChatting] = useState(false)
  const navigate = useNavigate()
  const [newTag, setNewTag] = useState('')

  // the list already has the basics; the full file (history, previews) arrives a moment later
  const view: CrmCustomer = detail ?? customer

  const load = useCallback(async () => {
    try {
      setDetail(await crmService.detail(customer.id))
      setFailed(null)
    } catch (e) {
      setFailed(msg(e))
    }
  }, [customer.id])

  useEffect(() => {
    let alive = true
    crmService.detail(customer.id).then((d) => { if (alive) { setDetail(d); setFailed(null) } }).catch((e) => { if (alive) setFailed(msg(e)) })
    return () => { alive = false }
  }, [customer.id])

  const apply = async (patch: Partial<Pick<CrmCustomer, 'stage' | 'ownerId' | 'tags'>>, done?: string) => {
    const before = view
    onChange({ ...view, ...patch })
    setDetail((d) => (d ? { ...d, ...patch } : d))
    setBusy(true)
    try {
      const next = await crmService.update(customer.id, patch)
      onChange(next)
      if ('timeline' in next) setDetail(next as CrmDetail)
      else await load()
      if (done) toast.success(done)
    } catch (e) {
      onChange(before)
      setDetail((d) => (d ? { ...d, stage: before.stage, ownerId: before.ownerId, tags: before.tags } : d))
      toast.error('ذخیره نشد', { description: msg(e) })
    } finally {
      setBusy(false)
    }
  }

  const addTag = (value: string) => {
    const v = value.trim()
    setNewTag('')
    setAddingTag(false)
    if (v && !view.tags.includes(v)) void apply({ tags: [...view.tags, v] })
  }

  const saveNote = async () => {
    if (!note.trim()) return
    setSavingNote(true)
    try {
      const next = await crmService.addNote(customer.id, currentUser.name, note.trim())
      setNote('')
      onChange(next)
      if ('timeline' in next) setDetail(next as CrmDetail)
      else await load()
    } catch (e) {
      toast.error('یادداشت ثبت نشد', { description: msg(e) })
    } finally {
      setSavingNote(false)
    }
  }

  const owner = team.find((t) => t.id === view.ownerId)

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <Avatar className="size-14 shrink-0"><AvatarFallback className={cn('text-h3 font-bold', avatarTint(view.name))}>{view.name.charAt(0)}</AvatarFallback></Avatar>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="truncate text-h3 font-bold">{view.name}</h2>
            <bdi dir="ltr" className="w-fit text-start text-label text-text-secondary">{formatPhoneFa(view.phone)}</bdi>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {view.registered === false ? <ToneBadge tone="gray">ثبت دستی · بدون حساب</ToneBadge> : <ToneBadge tone="green">عضو سایت</ToneBadge>}
          {view.badge && <ToneBadge tone={view.badge.tone}>{view.badge.label}</ToneBadge>}
          {typeof view.age === 'number' && <Badge variant="secondary" className="h-6 rounded-full px-3 text-caption">{toFa(view.age)} ساله</Badge>}
          {view.city && <Badge variant="secondary" className="h-6 rounded-full px-3 text-caption">{view.province && view.province !== view.city ? `${view.city}، ${view.province}` : view.city}</Badge>}
          {view.birthDate && <Badge variant="secondary" className="h-6 rounded-full px-3 text-caption">متولد {toFa(view.birthDate)}</Badge>}
          {view.source && <Badge variant="secondary" className="h-6 rounded-full px-3 text-caption">{view.source}</Badge>}
          {view.registeredBy && <Badge variant="outline" className="h-6 rounded-full px-3 text-caption">ثبت‌شده توسط {view.registeredBy.name}</Badge>}
        </div>
        {view.address && <p className="text-caption leading-relaxed text-text-secondary">نشانی: {view.address}</p>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 [&>*]:min-w-0">
          <Button asChild variant="outline" size="sm" className="flex-1"><a href={`tel:${view.phone}`}><Phone data-icon="inline-start" aria-hidden /> تماس</a></Button>
          {API_ENABLED && <SendSmsDialog customer={view} onSent={() => void load()} />}
          {API_ENABLED && <SendWhatsAppDialog customer={view} onSent={() => void load()} />}
          <Button variant="outline" size="sm" className="flex-1" onClick={() => { void navigator.clipboard?.writeText(view.phone); toast.success('شماره کپی شد') }}>
            <Copy data-icon="inline-start" aria-hidden /> کپی
          </Button>
        </div>
      </header>

      <section aria-labelledby="crm-stage" className="flex flex-col gap-3 rounded-xl border border-border-soft bg-card p-4">
        <h3 id="crm-stage" className="text-label font-bold">مرحلهٔ فروش</h3>
        <StageStepper value={view.stage} onChange={(s: Stage) => void apply({ stage: s }, 'مرحله تغییر کرد')} disabled={busy} />
      </section>

      <Tabs defaultValue="overview" dir="rtl" className="gap-5">
        <TabsList variant="line" className="grid w-full grid-cols-5 border-b border-border-soft p-0 group-data-horizontal/tabs:h-14">
          <TabsTrigger value="overview" className="h-14 min-w-0 flex-col gap-1 px-0.5 text-micro leading-tight"><UserRound className="size-4" aria-hidden /> نمای کلی</TabsTrigger>
          <TabsTrigger value="quotes" className="h-14 min-w-0 flex-col gap-1 px-0.5 text-micro leading-tight"><ReceiptText className="size-4" aria-hidden /> پیش‌فاکتور</TabsTrigger>
          <TabsTrigger value="history" className="h-14 min-w-0 flex-col gap-1 px-0.5 text-micro leading-tight"><History className="size-4" aria-hidden /> سوابق</TabsTrigger>
          <TabsTrigger value="previews" className="h-14 min-w-0 flex-col gap-1 px-0.5 text-micro leading-tight"><ImageIcon className="size-4" aria-hidden /> تصاویر</TabsTrigger>
          <TabsTrigger value="notes" className="h-14 min-w-0 flex-col gap-1 px-0.5 text-micro leading-tight"><StickyNote className="size-4" aria-hidden /> یادداشت</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="flex flex-col gap-6">
          <dl className="grid grid-cols-2 gap-2.5">
            <Fact label="آخرین فعالیت">{timeAgoFa(view.lastActivityAt)}</Fact>
            <Fact label="تعداد پیش‌نمایش">{toFa(view.previews ?? view.images.length)}</Fact>
            <Fact label="عضویت">{detail ? dateFa(detail.createdAt) : '—'}</Fact>
            <Fact label="آخرین ورود">{detail?.lastLoginAt ? timeAgoFa(detail.lastLoginAt) : '—'}</Fact>
            <div className="col-span-2">
              <Fact label="آخرین محصول و پارچه">
                {view.product ? (
                  <span className="flex items-center gap-2">
                    {view.fabric && <span className="size-3.5 shrink-0 rounded-full border border-border" style={{ backgroundColor: view.fabric.hex }} aria-hidden />}
                    {view.product}{view.fabric ? ` · ${view.fabric.name}` : ''}
                  </span>
                ) : '—'}
              </Fact>
            </div>
          </dl>

          <Field>
            <FieldLabel htmlFor="crm-owner">مسئول پیگیری</FieldLabel>
            <Select value={view.ownerId ?? 'none'} onValueChange={(v) => void apply({ ownerId: v === 'none' ? undefined : v }, 'مسئول تغییر کرد')} dir="rtl">
              <SelectTrigger id="crm-owner" className="h-12 w-full"><SelectValue>{owner ? owner.name : 'بدون مسئول'}</SelectValue></SelectTrigger>
              <SelectContent dir="rtl">
                <SelectItem value="none">بدون مسئول</SelectItem>
                {team.filter((t) => t.active).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {!view.ownerId && currentUser && (
              <button type="button" onClick={() => void apply({ ownerId: currentUser.id }, 'به شما اختصاص یافت')} className="w-fit cursor-pointer text-caption font-semibold text-brand-green underline-offset-4 hover:underline">اختصاص به خودم</button>
            )}
          </Field>

          {API_ENABLED && detail && (
            <>
              <MemoryEditor
                memory={detail.memory}
                onSave={async (m) => {
                  const saved = await conversationService.saveCustomerMemory(view.id, m)
                  setDetail((d) => (d ? { ...d, memory: saved } : d))
                }}
              />
              <section aria-labelledby="crm-chats" className="flex flex-col gap-3">
                <h3 id="crm-chats" className="flex items-center gap-2 text-label font-bold"><MessagesSquare className="size-4 text-brand-green" aria-hidden /> گفتگوها</h3>
                {detail.conversations.length === 0 ? (
                  <p className="rounded-lg bg-surface-soft p-3.5 text-caption text-text-secondary">این مشتری هنوز گفتگویی نداشته است.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {detail.conversations.map((c) => (
                      <li key={c.id}>
                        <Link to={`/admin/conversations?c=${c.id}`} className="flex flex-col gap-1 rounded-lg border border-border-soft bg-card p-3 transition-colors duration-150 hover:border-brand-sage focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green">
                          <span className="flex items-center justify-between gap-2 text-label font-semibold">
                            <span>تیکت <bdi>{toFa(c.ticketNo)}</bdi></span>
                            <span className="rounded-full bg-accent px-2.5 py-0.5 text-caption text-text-secondary">{({ ai: 'دستیار', waiting_human: 'منتظر کارشناس', human: 'با کارشناس', resolved: 'بسته‌شده' } as Record<string, string>)[c.status]}</span>
                          </span>
                          <span className="truncate text-caption text-text-secondary">{c.lastMessagePreview || '—'}</span>
                          <span className="text-caption text-text-muted">{timeAgoFa(c.lastMessageAt)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}

          <Field>
            <FieldLabel>برچسب‌ها</FieldLabel>
            <div className="flex flex-wrap items-center gap-2">
              {view.tags.map((t) => (
                <Badge key={t} variant="secondary" className="h-9 gap-2 rounded-full bg-accent px-4 text-label">
                  {t}
                  <button type="button" aria-label={`حذف برچسب ${t}`} onClick={() => void apply({ tags: view.tags.filter((x) => x !== t) })} className="-me-1 flex size-5 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-border-soft"><X className="size-3" aria-hidden /></button>
                </Badge>
              ))}
              {addingTag ? (
                <form onSubmit={(e) => { e.preventDefault(); addTag(newTag) }} className="flex items-center gap-1">
                  <input autoFocus value={newTag} onChange={(e) => setNewTag(e.target.value)} onBlur={() => !newTag && setAddingTag(false)} aria-label="برچسب جدید" maxLength={24} className="h-9 w-28 rounded-full border border-border bg-card px-4 text-label" />
                  <Button type="submit" size="icon-sm" variant="ghost" aria-label="افزودن برچسب"><Check aria-hidden /></Button>
                </form>
              ) : (
                <Button variant="outline" size="sm" className="rounded-full border-dashed" onClick={() => setAddingTag(true)}><Plus aria-hidden /> برچسب</Button>
              )}
            </div>
            {view.tags.length === 0 && !addingTag && (
              <div className="mt-1 flex flex-wrap gap-2">
                {SUGGESTED_TAGS.map((t) => <button key={t} type="button" onClick={() => addTag(t)} className="cursor-pointer text-caption text-text-muted underline-offset-4 hover:text-brand-green hover:underline">+ {t}</button>)}
              </div>
            )}
          </Field>
        </TabsContent>

        <TabsContent value="quotes">
          <CustomerQuotes customer={{ id: view.id, name: view.name, phone: view.phone }} onChanged={() => void load()} />
        </TabsContent>

        <TabsContent value="history">
          {failed ? <p role="alert" className="rounded-lg bg-error/10 p-4 text-label text-error">{failed}</p> : detail ? <CustomerTimeline events={detail.timeline} /> : <Skeleton className="h-40 rounded-lg" />}
        </TabsContent>

        <TabsContent value="previews">
          <div className="flex flex-col gap-4">
            {API_ENABLED && <Button variant="outline" className="w-full sm:w-fit" onClick={() => setBuildingPreview(true)}><Sparkles data-icon="inline-start" aria-hidden /> ساخت پیش‌نمایش برای این مشتری</Button>}
            {API_ENABLED && <Button variant="outline" className="w-full sm:w-fit" onClick={() => setChatting(true)}><MessagesSquare data-icon="inline-start" aria-hidden /> شروع گفتگو با این مشتری</Button>}
            {API_ENABLED && <Button variant="outline" className="w-full sm:w-fit" onClick={() => setStaging(true)}><Box data-icon="inline-start" aria-hidden /> چیدمان سه‌بعدی در استودیو</Button>}
            {detail ? <PreviewGallery items={detail.previewList} customerId={view.id} /> : <Skeleton className="h-48 rounded-lg" />}
          </div>
          <NewChatDialog open={chatting} onOpenChange={setChatting} customer={{ id: view.id, name: view.name, registered: view.registered }} onStarted={(cid) => navigate(`/admin/conversations?c=${cid}`)} />
          <NewSceneDialog open={staging} onOpenChange={setStaging} customer={{ id: view.id, name: view.name }} />
          <StaffPreviewDialog open={buildingPreview} onOpenChange={setBuildingPreview} customer={{ id: view.id, name: view.name }} onDone={() => void load()} />
        </TabsContent>

        <TabsContent value="notes" className="flex flex-col gap-4">
          <div className="relative">
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void saveNote() }}
              rows={3}
              maxLength={500}
              placeholder="یادداشت جدید… (Ctrl+Enter برای ثبت)"
              aria-label="یادداشت جدید"
              className="min-h-24 resize-none rounded-lg bg-card p-4 pe-14"
            />
            <Button type="button" variant="ghost" size="icon-sm" className="absolute end-2 top-2" onClick={saveNote} disabled={!note.trim() || savingNote} aria-label="ثبت یادداشت">
              {savingNote ? <Spinner /> : <Pencil aria-hidden />}
            </Button>
          </div>
          {view.notes.length === 0 ? (
            <p className="rounded-lg bg-surface-soft p-4 text-label text-text-secondary">هنوز یادداشتی ثبت نشده است.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {view.notes.map((n) => (
                <li key={n.id} className="flex flex-col gap-1 rounded-lg bg-surface-soft p-3.5">
                  <span className="text-caption text-text-muted">{n.author} · {timeAgoFa(n.at)} · {clockFa(n.at)}</span>
                  <span className="text-label leading-relaxed">{n.text}</span>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

      </Tabs>
    </div>
  )
}
