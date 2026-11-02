import { FolderOpen, House, MessageCircle, UserRound } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useUnreadChat } from '@/components/Customer/ChatDock'
import { useChatDock } from '@/store/chatDock.store'
import { useCustomerStore } from '@/store/customer.store'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

const tab = 'relative flex flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 text-caption font-semibold transition-colors'

/** Phone-only bottom bar: home, my projects, chat, account. Always one tap away, whatever step the customer is on. */
export function MobileNav() {
  const { pathname, hash } = useLocation()
  const unread = useUnreadChat()
  const chatOpen = useChatDock((s) => s.open)
  const setOpen = useChatDock((s) => s.setOpen)
  const signedIn = Boolean(useCustomerStore((s) => s.customer))
  const onAccount = pathname === '/account'
  const items = [
    { key: 'home', label: 'شروع', icon: House, to: '/start', active: pathname === '/start' || ['/taste', '/recommendations', '/studio', '/result'].includes(pathname) },
    { key: 'projects', label: 'پروژه‌ها', icon: FolderOpen, to: '/account#projects', active: onAccount && hash === '#projects' },
  ]

  return (
    <nav aria-label="دسترسی سریع" className="fixed inset-x-0 bottom-0 z-50 flex h-[var(--bottom-nav-h)] items-stretch border-t border-border-soft bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(25,28,24,0.06)] backdrop-blur-xl md:hidden">
      {items.map((i) => (
        <Link key={i.key} to={i.to} aria-current={i.active ? 'page' : undefined} className={cn(tab, i.active ? 'text-brand-green' : 'text-text-muted')}>
          <i.icon className="size-[22px]" strokeWidth={i.active ? 2 : 1.6} aria-hidden />
          {i.label}
        </Link>
      ))}
      <button type="button" onClick={() => setOpen(!chatOpen)} aria-pressed={chatOpen} className={cn(tab, chatOpen ? 'text-brand-green' : 'text-text-muted')}>
        <span className="relative">
          <MessageCircle className="size-[22px]" strokeWidth={chatOpen ? 2 : 1.6} aria-hidden />
          {unread > 0 && <span className="absolute -end-2 -top-1.5 flex min-w-4 items-center justify-center rounded-full bg-warning px-1 text-caption font-bold text-text-primary">{toFa(unread)}</span>}
        </span>
        گفتگو
      </button>
      <Link to="/account" aria-current={onAccount && hash !== '#projects' ? 'page' : undefined} className={cn(tab, onAccount && hash !== '#projects' ? 'text-brand-green' : 'text-text-muted')}>
        <UserRound className="size-[22px]" strokeWidth={onAccount && hash !== '#projects' ? 2 : 1.6} aria-hidden />
        {signedIn ? 'حساب من' : 'ورود'}
      </Link>
    </nav>
  )
}
