import { FolderOpen, House, MessageCircle, Plus, UserRound } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useUnreadChat } from '@/components/Customer/ChatDock'
import { PICK_ROOM_EVENT } from '@/hooks/useRoomPhoto'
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
  const navigate = useNavigate()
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

  const newRoom = () => {
    hapticTick()
    if (home) return void window.dispatchEvent(new Event(PICK_ROOM_EVENT))
    navigate('/start')
  }

  const linkTab = (to: string, label: string, Icon: typeof House, on: boolean) => (
    <Link to={to} aria-current={on ? 'page' : undefined} className={cn(cell, on ? 'text-brand-ink' : 'text-text-secondary')}>
      <Icon className="size-[22px]" strokeWidth={on ? 2 : 1.6} aria-hidden />
      {label}
    </Link>
  )

  return (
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
      <div className="relative z-10 flex flex-1 items-center justify-center">
        <button type="button" onClick={newRoom} aria-label="اتاق تازه: عکس اتاق را انتخاب کنید" className="press bg-brand-gradient flex size-[52px] cursor-pointer items-center justify-center rounded-full text-white shadow-brand">
          <Plus className="size-6" strokeWidth={2} aria-hidden />
        </button>
      </div>
      <button type="button" onClick={() => setOpen(!chatOpen)} aria-pressed={chatOpen} className={cn(cell, chatOpen ? 'text-brand-ink' : 'text-text-secondary')}>
        <span className="relative">
          <MessageCircle className="size-[22px]" strokeWidth={chatOpen ? 2 : 1.6} aria-hidden />
          {unread > 0 && <span className="absolute -end-2 -top-1.5 flex min-w-4 items-center justify-center rounded-full bg-brass px-1 text-micro font-bold leading-4 text-white">{toFa(unread)}</span>}
        </span>
        گفتگو
      </button>
      {linkTab('/account', signedIn ? 'من' : 'ورود', UserRound, me && !chatOpen)}
    </nav>
  )
}
