import { useRef, useState } from 'react'
import { Camera, ChevronLeft, FolderOpen, House, ImagePlus, MessageCircle, Plus, UserRound } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useUnreadChat } from '@/components/Customer/ChatDock'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useRoomPhoto } from '@/hooks/useRoomPhoto'
import { useFlowNavigate } from '@/lib/flowNav'
import { hapticTick } from '@/lib/haptics'
import { useChatDock } from '@/store/chatDock.store'
import { useCustomerStore } from '@/store/customer.store'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

const cell = 'press relative z-10 flex h-full flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 text-micro leading-tight transition-colors duration-200'

/**
 * Phone-only: a floating bar the page scrolls beneath. Home, projects, the one thing the app is for in the middle
 * (a new room photo), chat and account. One pill travels to whichever tab is open.
 */
export function MobileNav() {
  const { pathname, hash } = useLocation()
  const go = useFlowNavigate()
  const accept = useRoomPhoto()
  const [choosing, setChoosing] = useState(false)
  const gallery = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const unread = useUnreadChat()
  const chatOpen = useChatDock((s) => s.open)
  const setOpen = useChatDock((s) => s.setOpen)
  const signedIn = Boolean(useCustomerStore((s) => s.customer))
  const onAccount = pathname === '/account'
  const home = pathname === '/start'
  const projects = onAccount && hash === '#projects'
  const me = onAccount && hash !== '#projects'
  // five equal cells, right to left, the middle one being the new-room button
  const open = chatOpen ? 3 : me ? 4 : projects ? 1 : home ? 0 : -1

  // a new room starts with its photo: the customer says where it comes from, and a chosen photo goes straight to the studio
  const newRoom = () => { hapticTick(); setChoosing(true) }
  const from = (input: HTMLInputElement | null) => { setChoosing(false); input?.click() }
  const picked = (input: HTMLInputElement) => {
    const file = input.files?.[0]
    input.value = ''
    if (accept(file)) go('/studio')
  }
  const source = 'press flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-xl border border-border-soft bg-surface px-4 text-start transition-colors hover:bg-accent'

  const linkTab = (to: string, label: string, Icon: typeof House, on: boolean) => (
    <Link to={to} aria-current={on ? 'page' : undefined} className={cn(cell, on ? 'text-brand-ink' : 'text-text-secondary')}>
      <Icon className="size-[22px]" strokeWidth={on ? 2 : 1.6} aria-hidden />
      {label}
    </Link>
  )

  return (
    <>
    <nav aria-label="دسترسی سریع" className="chrome-glass fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 flex h-16 items-center rounded-full p-1 md:hidden">
      {open >= 0 && (
        <span
          aria-hidden
          className="absolute inset-y-1 start-1 w-[calc((100%-0.5rem)/5)] rounded-full bg-leaf-soft transition-transform duration-500 ease-[var(--ease-spring)] motion-reduce:transition-none"
          style={{ transform: `translateX(${-open * 100}%)` }}
        />
      )}
      {linkTab('/start', 'خانه', House, home && !chatOpen)}
      {linkTab('/account#projects', 'پروژه‌ها', FolderOpen, projects && !chatOpen)}
      {/* named like every other tab: a bare plus did not say what it starts */}
      <button type="button" onClick={newRoom} aria-label="اتاق تازه: عکس اتاق را انتخاب کنید" className={cn(cell, 'text-text-primary')}>
        <span className="bg-brand-gradient flex size-8 items-center justify-center rounded-full text-white shadow-brand" aria-hidden>
          <Plus className="size-5" strokeWidth={2} />
        </span>
        اتاق تازه
      </button>
      <button type="button" onClick={() => setOpen(!chatOpen)} aria-pressed={chatOpen} className={cn(cell, chatOpen ? 'text-brand-ink' : 'text-text-secondary')}>
        <span className="relative">
          <MessageCircle className="size-[22px]" strokeWidth={chatOpen ? 2 : 1.6} aria-hidden />
          {unread > 0 && <span className="absolute -end-2 -top-1.5 flex min-w-4 items-center justify-center rounded-full bg-brass px-1 text-micro font-bold leading-4 text-white">{toFa(unread)}</span>}
        </span>
        گفتگو
      </button>
      {linkTab('/account', signedIn ? 'من' : 'ورود', UserRound, me && !chatOpen)}
    </nav>
    <input ref={gallery} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => picked(e.currentTarget)} />
    <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => picked(e.currentTarget)} />
    <Dialog open={choosing} onOpenChange={setChoosing}>
      <DialogContent dir="rtl" lang="fa" className="gap-4 sm:max-w-md">
        <div className="flex flex-col gap-1">
          <DialogTitle className="text-h3 font-bold">عکس اتاق تازه</DialogTitle>
          <DialogDescription className="text-label text-text-muted">از جایی بگیرید که مبل قرار است بنشیند؛ از کمی دورتر و با نور روز.</DialogDescription>
        </div>
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => from(gallery.current)} className={source}>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-black/[0.05] text-text-secondary" aria-hidden><ImagePlus className="size-5" /></span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-label font-bold">انتخاب از گالری</span>
              <span className="text-caption text-text-muted">عکسی که قبلاً از اتاق گرفته‌اید</span>
            </span>
            <ChevronLeft className="size-4 shrink-0 text-text-muted" aria-hidden />
          </button>
          <button type="button" onClick={() => from(camera.current)} className={source}>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-black/[0.05] text-text-secondary" aria-hidden><Camera className="size-5" /></span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-label font-bold">گرفتن عکس با دوربین</span>
              <span className="text-caption text-text-muted">همین حالا از اتاق عکس بگیرید</span>
            </span>
            <ChevronLeft className="size-4 shrink-0 text-text-muted" aria-hidden />
          </button>
        </div>
      </DialogContent>
    </Dialog>
    </>
  )
}
