import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, MessageSquare, MoreHorizontal, Pencil, Plus, UserRound, X } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Field, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { conversationService } from '@/services/conversation.service'
import { crmService } from '@/services/crm.service'
import { STAGES } from '@/types/admin'
import type { AdminConversation, CrmCustomer, Stage, TeamMember } from '@/types/admin'
import { formatPhoneFa } from '@/utils/format'
import { clockFa, timeAgoFa } from '@/utils/time'
import { cn } from '@/lib/utils'

const SUGGESTED_TAGS = ['فوری', 'گربه دارد', 'ولنجک', 'اینستاگرام', 'کودک دارد']
const SAMPLE_IMAGES = ['/images/sample-light.jpg', '/images/sample-warm.jpg', '/images/sample-minimal.jpg', '/images/room-upload.jpg']

interface Props {
  customer: CrmCustomer
  team: TeamMember[]
  currentUser: TeamMember
  onChange: (customer: CrmCustomer) => void
}

export function CustomerPanel({ customer, team, currentUser, onChange }: Props) {
  const navigate = useNavigate()
  const [stage, setStage] = useState<Stage>(customer.stage)
  const [owner, setOwner] = useState(customer.ownerId ?? 'none')
  const [tags, setTags] = useState(customer.tags)
  const [images, setImages] = useState(customer.images)
  const [addingTag, setAddingTag] = useState(false)
  const [newTag, setNewTag] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [savingNote, setSavingNote] = useState(false)
  const [chats, setChats] = useState<AdminConversation[]>([])

  useEffect(() => {
    setStage(customer.stage); setOwner(customer.ownerId ?? 'none'); setTags(customer.tags); setImages(customer.images)
    setAddingTag(false); setNewTag(''); setNote('')
  }, [customer.id, customer.stage, customer.ownerId, customer.tags, customer.images])

  useEffect(() => {
    conversationService.list().then((l) => setChats(l.filter((c) => c.customerId === customer.id)))
  }, [customer.id])

  const dirty =
    stage !== customer.stage || owner !== (customer.ownerId ?? 'none') ||
    tags.join('|') !== customer.tags.join('|') || images.length !== customer.images.length

  const save = async () => {
    setSaving(true)
    const updated = await crmService.update(customer.id, { stage, ownerId: owner === 'none' ? undefined : owner, tags, images })
    setSaving(false)
    onChange(updated)
    toast.success('تغییرات ذخیره شد')
  }

  const addTag = (value: string) => {
    const v = value.trim()
    if (v && !tags.includes(v)) setTags([...tags, v])
    setNewTag(''); setAddingTag(false)
  }

  const saveNote = async () => {
    if (!note.trim()) return
    setSavingNote(true)
    const updated = await crmService.addNote(customer.id, currentUser.name, note.trim())
    setSavingNote(false)
    setNote('')
    onChange(updated)
  }

  const stageMeta = STAGES.find((s) => s.value === stage)
  const openChat = () => navigate(`/admin/conversations${chats[0] ? `?c=${chats[0].id}` : ''}`)

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-center gap-4">
        <Avatar className="size-14"><AvatarFallback className="bg-brand-sage/60 text-h3 font-bold text-brand-green">{customer.name.charAt(0)}</AvatarFallback></Avatar>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="truncate text-h3 font-bold">{customer.name}</h2>
          <a href={`tel:${customer.phone}`} className="text-label text-text-secondary hover:text-brand-green">{formatPhoneFa(customer.phone)}</a>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="گزینه‌های بیشتر"><MoreHorizontal aria-hidden /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onSelect={() => { void navigator.clipboard?.writeText(customer.phone); toast.success('شماره کپی شد') }}>کپی شماره</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setOwner(currentUser.id)}>اختصاص به خودم</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <Tabs defaultValue="info" dir="rtl" className="gap-5">
        <TabsList variant="line" className="grid w-full grid-cols-2 border-b border-border-soft p-0 group-data-horizontal/tabs:h-12">
          <TabsTrigger value="info" className="h-12 gap-2"><UserRound className="size-4" aria-hidden /> اطلاعات مشتری</TabsTrigger>
          <TabsTrigger value="chat" className="h-12 gap-2"><MessageSquare className="size-4" aria-hidden /> تاریخچه‌ی گفتگو</TabsTrigger>
        </TabsList>

        <TabsContent value="info" className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-4">
            <Field>
              <FieldLabel>مرحله‌ی فروش</FieldLabel>
              <Select value={stage} onValueChange={(v) => setStage(v as Stage)} dir="rtl">
                <SelectTrigger className="h-12 w-full">
                  <span className="flex items-center gap-2"><span className={cn('size-2.5 rounded-full', stageMeta?.dot)} aria-hidden /><SelectValue /></span>
                </SelectTrigger>
                <SelectContent dir="rtl">{STAGES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel>مسئول</FieldLabel>
              <Select value={owner} onValueChange={setOwner} dir="rtl">
                <SelectTrigger className="h-12 w-full"><SelectValue /></SelectTrigger>
                <SelectContent dir="rtl">
                  <SelectItem value="none">بدون مسئول</SelectItem>
                  {team.filter((t) => t.active).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field>
            <FieldLabel>برچسب‌ها</FieldLabel>
            <div className="flex flex-wrap items-center gap-2">
              {tags.map((t) => (
                <Badge key={t} variant="secondary" className="h-9 gap-2 rounded-full bg-accent px-4 text-label">
                  {t}
                  <button type="button" aria-label={`حذف برچسب ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))} className="-me-1 flex size-5 items-center justify-center rounded-full hover:bg-border-soft"><X className="size-3" aria-hidden /></button>
                </Badge>
              ))}
              {addingTag ? (
                <form onSubmit={(e) => { e.preventDefault(); addTag(newTag) }} className="flex items-center gap-1">
                  <input autoFocus value={newTag} onChange={(e) => setNewTag(e.target.value)} onBlur={() => !newTag && setAddingTag(false)} aria-label="برچسب جدید" className="h-9 w-28 rounded-full border border-border bg-card px-4 text-label" />
                  <Button type="submit" size="icon-sm" variant="ghost" aria-label="افزودن برچسب"><Check aria-hidden /></Button>
                </form>
              ) : (
                <Button variant="outline" size="sm" className="rounded-full border-dashed" onClick={() => setAddingTag(true)}><Plus aria-hidden /> برچسب</Button>
              )}
            </div>
            {tags.length === 0 && !addingTag && (
              <div className="mt-1 flex flex-wrap gap-2">
                {SUGGESTED_TAGS.map((t) => <button key={t} type="button" onClick={() => addTag(t)} className="text-caption text-text-muted underline-offset-4 hover:text-brand-green hover:underline">+ {t}</button>)}
              </div>
            )}
          </Field>

          <Field>
            <FieldLabel>تصاویر پروژه</FieldLabel>
            <div className="grid grid-cols-4 gap-2">
              {images.map((src, i) => <img key={`${src}-${i}`} src={src} alt={`تصویر پروژه ${i + 1}`} className="aspect-square w-full rounded-sm object-cover" loading="lazy" />)}
              <button type="button" onClick={() => setImages([...images, SAMPLE_IMAGES[images.length % SAMPLE_IMAGES.length]])} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-sm bg-surface-soft text-caption text-text-secondary transition-colors hover:bg-accent">
                <Plus className="size-5" aria-hidden /> افزودن
              </button>
            </div>
          </Field>

          <Field>
            <FieldLabel>یادداشت‌ها</FieldLabel>
            {customer.notes.length > 0 && (
              <ul className="flex flex-col gap-2">
                {customer.notes.map((n) => (
                  <li key={n.id} className="flex flex-col gap-1 rounded-sm bg-surface-soft p-3">
                    <span className="text-caption text-text-muted">{n.author} · {timeAgoFa(n.at)} · {clockFa(n.at)}</span>
                    <span className="text-label leading-relaxed">{n.text}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="relative">
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="یادداشت جدید…" aria-label="یادداشت جدید" className="min-h-24 resize-none rounded-sm bg-card p-4 pe-14" />
              <Button type="button" variant="ghost" size="icon-sm" className="absolute end-2 top-2" onClick={saveNote} disabled={!note.trim() || savingNote} aria-label="ثبت یادداشت">
                {savingNote ? <Spinner /> : <Pencil aria-hidden />}
              </Button>
            </div>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Button size="lg" onClick={save} disabled={!dirty || saving}>{saving ? <Spinner data-icon="inline-start" /> : <Check aria-hidden />} ذخیره‌ی تغییرات</Button>
            <Button size="lg" variant="outline" onClick={openChat}><MessageSquare aria-hidden /> باز کردن گفتگو</Button>
          </div>
        </TabsContent>

        <TabsContent value="chat" className="flex flex-col gap-3">
          {chats.length === 0 && <p className="rounded-sm bg-surface-soft p-4 text-label text-text-secondary">هنوز گفتگویی با این مشتری ثبت نشده است.</p>}
          {chats.flatMap((c) => c.messages).slice(-6).map((m) => (
            <div key={m.id} className={cn('flex max-w-[90%] flex-col gap-1 rounded-lg px-4 py-3 text-label leading-relaxed', m.sender === 'customer' ? 'self-start bg-surface-soft' : m.sender === 'ai' ? 'self-end bg-accent' : 'self-end bg-brand-green text-white')}>
              {m.text}
              <span className={cn('text-[11px]', m.sender === 'admin' ? 'text-white/70' : 'text-text-muted')}>{clockFa(m.at)}</span>
            </div>
          ))}
          {chats.length > 0 && <Button variant="outline" onClick={openChat}>ادامه‌ی گفتگو</Button>}
        </TabsContent>
      </Tabs>
    </div>
  )
}
