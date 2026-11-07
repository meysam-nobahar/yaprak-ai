import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell, Box, CalendarClock, ChevronDown, FileText, HeartPulse, Home, Layers, LayoutGrid, LogOut, MessageSquare, Package, PenLine, Search, Settings, Sparkles, Tags, UserRound, SwatchBook, Users,
} from 'lucide-react'
import { Logo } from '@/components/Common/Logo'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { InstallAppMenuItem } from '@/components/Common/InstallApp'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarInset, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarProvider, useSidebar,
} from '@/components/ui/sidebar'
import { ErrorBoundary } from '@/components/Common/ErrorBoundary'
import { TooltipProvider } from '@/components/ui/tooltip'
import { crmService } from '@/services/crm.service'
import { adminMiscService, markNotificationsRead } from '@/services/adminOps.service'
import { adminTeamService } from '@/services/adminTeam.service'
import { canOpenAdminPath, ROLE_LABEL } from '@/lib/adminAccess'
import { useAuthStore } from '@/store/auth.store'
import { usePageEnter } from '@/lib/motion'
import type { AdminNotification, CrmCustomer, TeamMember } from '@/types/admin'
import { timeAgoFa } from '@/utils/time'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

const NAV_GROUPS = [
  { label: 'فروش', items: [
    { to: '/admin', label: 'داشبورد', icon: Home, end: true },
    { to: '/admin/customers', label: 'مشتریان', icon: Users },
    { to: '/admin/conversations', label: 'گفتگوها', icon: MessageSquare },
    { to: '/admin/quotes', label: 'پیش‌فاکتور و فاکتور', icon: FileText },
    { to: '/admin/bookings', label: 'رزرو مشاوره', icon: CalendarClock },
  ] },
  { label: 'کاتالوگ', items: [
    { to: '/admin/products', label: 'محصولات', icon: Package },
    { to: '/admin/fabrics', label: 'پارچه‌ها', icon: SwatchBook },
    { to: '/admin/collections', label: 'کلکسیون پارچه', icon: Layers },
    { to: '/admin/taxonomy', label: 'دسته‌بندی و برچسب', icon: Tags },
    { to: '/admin/health', label: 'سلامت کاتالوگ', icon: HeartPulse },
  ] },
  { label: 'طراحی', items: [
    { to: '/admin/projects', label: 'پروژه‌های طراحی', icon: PenLine },
    { to: '/admin/studio', label: 'استودیوی چیدمان', icon: Box },
  ] },
  { label: 'سیستم', items: [
    { to: '/admin/assistant', label: 'دستیار هوشمند', icon: Sparkles },
    { to: '/admin/settings', label: 'تنظیمات', icon: Settings },
  ] },
]
const NAV = NAV_GROUPS.flatMap((g) => g.items)

/** The phone's bottom bar: the four things done all day, and the rest one tap further. */
const QUICK = [
  { to: '/admin', label: 'داشبورد', icon: Home, end: true },
  { to: '/admin/customers', label: 'مشتریان', icon: Users },
  { to: '/admin/conversations', label: 'گفتگوها', icon: MessageSquare },
  { to: '/admin/quotes', label: 'پیش‌فاکتور', icon: FileText },
]

function initials(name: string) {
  return name.trim().charAt(0)
}

function BrandLink({ tone }: { tone?: 'light' }) {
  return (
    <Link to="/admin" className="flex min-h-11 items-center" aria-label="داشبورد یاپراک">
      <Logo className="h-6" tone={tone} alt="" />
    </Link>
  )
}

function SearchPalette({ open, onOpenChange, role }: { open: boolean; onOpenChange: (v: boolean) => void; role: TeamMember['role'] }) {
  const navigate = useNavigate()
  const [customers, setCustomers] = useState<CrmCustomer[]>([])

  useEffect(() => {
    if (open) crmService.list().then(setCustomers).catch(() => setCustomers([]))
  }, [open])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  const go = (to: string) => {
    onOpenChange(false)
    navigate(to)
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="جستجوی سریع" description="مشتری یا صفحه را پیدا کنید">
      <CommandInput placeholder="نام، شماره، محصول یا بخش…" />
      <CommandList dir="rtl">
        <CommandEmpty>موردی پیدا نشد.</CommandEmpty>
        <CommandGroup heading="بخش‌ها">
          {NAV.filter((n) => canOpenAdminPath(role, n.to)).map((n) => (
            <CommandItem key={n.to} value={`بخش ${n.label}`} onSelect={() => go(n.to)}>
              <n.icon aria-hidden /> {n.label}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="مشتریان">
          {customers.map((c) => (
            <CommandItem key={c.id} value={`${c.name} ${c.phone} ${c.product ?? ''}`} onSelect={() => go(`/admin/customers?c=${c.id}`)}>
              <Users aria-hidden /> {c.name}
              <span className="ms-auto text-caption text-text-muted" dir="ltr">{c.phone}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}

function NotificationsPopover() {
  const navigate = useNavigate()
  const [items, setItems] = useState<AdminNotification[]>([])

  useEffect(() => {
    adminMiscService.notifications().then(setItems).catch(() => setItems([]))
  }, [])

  const unread = items.filter((i) => !i.read).length

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" className="relative rounded-full" aria-label={`اعلان‌ها${unread ? `، ${toFa(unread)} خوانده‌نشده` : ''}`}>
          <Bell aria-hidden />
          {unread > 0 && <span className="absolute end-2 top-2 size-2.5 rounded-full bg-error ring-2 ring-card" aria-hidden />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" dir="rtl" className="w-80 gap-0 p-0">
        <div className="flex items-center justify-between border-b border-border-soft p-4">
          <h2 className="text-body-lg font-bold">اعلان‌ها</h2>
          <Button variant="ghost" size="xs" disabled={unread === 0} onClick={() => { markNotificationsRead(items.map((i) => i.id)); setItems((l) => l.map((i) => ({ ...i, read: true }))) }}>
            خوانده شد
          </Button>
        </div>
        <ul className="max-h-80 overflow-y-auto">
          {items.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => { markNotificationsRead([n.id]); setItems((l) => l.map((i) => (i.id === n.id ? { ...i, read: true } : i))); if (n.href) navigate(n.href) }}
                className="flex w-full items-start gap-3 border-b border-border-soft p-4 text-start transition-colors last:border-b-0 hover:bg-surface-soft"
              >
                <span className={cn('mt-2 size-2 shrink-0 rounded-full', n.read ? 'bg-border' : 'bg-brand-green')} aria-hidden />
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="text-label font-bold">{n.title}</span>
                  <span className="text-caption text-text-secondary">{n.body}</span>
                  <span className="text-caption text-text-muted">{timeAgoFa(n.at)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

function UserMenu({ user, onLogout }: { user: TeamMember; onLogout: () => void }) {
  const navigate = useNavigate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border-soft bg-surface p-1 transition-colors hover:border-border-default md:pe-3" aria-label="منوی کاربر">
          <Avatar className="size-9"><AvatarFallback className="bg-leaf-soft font-bold text-brand-ink">{initials(user.name)}</AvatarFallback></Avatar>
          <span className="hidden text-label font-semibold md:inline">{ROLE_LABEL[user.role]}</span>
          <ChevronDown className="hidden size-4 text-text-secondary md:block" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel className="flex flex-col gap-1">
          <span className="text-body font-bold text-text-primary">{user.name}</span>
          <span className="text-caption font-normal text-text-muted" dir="ltr">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('/admin/account')}><UserRound aria-hidden /> حساب من</DropdownMenuItem>
        <InstallAppMenuItem />
        {canOpenAdminPath(user.role, '/admin/settings') && <DropdownMenuItem onSelect={() => navigate('/admin/settings')}><Settings aria-hidden /> تنظیمات</DropdownMenuItem>}
        <DropdownMenuItem onSelect={onLogout} className="text-error focus:text-error"><LogOut aria-hidden /> خروج از حساب</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function AppSidebar({ user, onLogout }: { user: TeamMember; onLogout: () => void }) {
  const { setOpenMobile } = useSidebar()
  const { pathname } = useLocation()

  return (
    <Sidebar side="right" dir="rtl">
      <div className="flex h-16 shrink-0 items-center justify-between px-5">
        <BrandLink tone="light" />
        <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-caption text-text-on-ink-muted">پنل مدیریت</span>
      </div>
      <SidebarContent className="scrollbar-none pb-2">
        {NAV_GROUPS.map((g) => {
          const items = g.items.filter((n) => canOpenAdminPath(user.role, n.to))
          if (!items.length) return null
          return (
            <SidebarGroup key={g.label} className="py-1">
              <SidebarGroupLabel className="h-7 px-3 text-caption font-semibold text-text-on-ink-muted/80">{g.label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {items.map((n) => {
                    const active = 'end' in n && n.end ? pathname === n.to : pathname.startsWith(n.to)
                    return (
                      <SidebarMenuItem key={n.to}>
                        <SidebarMenuButton asChild isActive={active} tooltip={n.label} className="h-11 gap-3 rounded-full px-3 text-body font-semibold transition-colors data-active:bg-white/12 data-active:font-semibold data-active:text-white">
                          <NavLink to={n.to} end={'end' in n && n.end} onClick={() => setOpenMobile(false)}>
                            <n.icon className={cn('size-5', active && 'text-brass-300')} strokeWidth={1.75} aria-hidden /> {n.label}
                          </NavLink>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )
        })}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-3">
          <Avatar className="size-10"><AvatarFallback className="bg-white/10 text-body font-bold text-brass-300">{initials(user.name)}</AvatarFallback></Avatar>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-label font-bold text-white">{user.name}</span>
            <span className="text-caption text-text-on-ink-muted">{ROLE_LABEL[user.role]}</span>
          </div>
          <button type="button" aria-label="خروج از حساب" onClick={onLogout} className="flex size-11 cursor-pointer items-center justify-center rounded-full text-text-on-ink-muted transition-colors hover:bg-white/10 hover:text-white"><LogOut className="size-5" aria-hidden /></button>
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}

/** Phones and small tablets: the bottom bar. «بیشتر» opens the whole menu. */
function BottomNav({ role }: { role: TeamMember['role'] }) {
  const { setOpenMobile, openMobile } = useSidebar()
  const { pathname } = useLocation()
  const tab = 'relative flex flex-1 cursor-pointer flex-col items-center justify-center gap-1 text-caption font-semibold transition-colors'
  const quick = QUICK.filter((n) => canOpenAdminPath(role, n.to))
  const inQuick = quick.some((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to)))
  return (
    <nav aria-label="دسترسی سریع پنل" className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(3.5rem+env(safe-area-inset-bottom))] items-stretch border-t border-border-soft bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(28,37,27,0.06)] backdrop-blur-xl md:hidden">
      {quick.map((n) => {
        const on = n.end ? pathname === n.to : pathname.startsWith(n.to)
        return (
          <NavLink key={n.to} to={n.to} end={n.end} aria-current={on ? 'page' : undefined} className={cn(tab, on ? 'text-brand-green' : 'text-text-muted')}>
            <n.icon className="size-6" strokeWidth={on ? 2 : 1.6} aria-hidden />
            {n.label}
          </NavLink>
        )
      })}
      <button type="button" onClick={() => setOpenMobile(!openMobile)} aria-expanded={openMobile} className={cn(tab, !inQuick ? 'text-brand-green' : 'text-text-muted')}>
        <LayoutGrid className="size-6" strokeWidth={!inQuick ? 2 : 1.6} aria-hidden />
        بیشتر
      </button>
    </nav>
  )
}

function Topbar({ user, onLogout, openSearch }: { user: TeamMember; onLogout: () => void; openSearch: () => void }) {
  return (
    <header dir="rtl" className="sticky top-0 z-30 flex h-16 w-full items-center gap-2 border-b border-border-soft/60 bg-canvas/80 px-3 backdrop-blur-xl backdrop-saturate-150 sm:gap-3 sm:px-6 xl:px-8">
      <span className="md:hidden"><BrandLink /></span>
      <button
        type="button"
        onClick={openSearch}
        className="hidden h-11 w-full max-w-md cursor-pointer items-center gap-3 rounded-full border border-border-soft bg-surface px-4 text-start text-body text-text-muted transition-colors hover:border-border-default md:flex"
        aria-label="جستجو"
      >
        <Search className="size-[18px]" aria-hidden />
        <span className="flex-1">جستجوی مشتری، شماره یا بخش…</span>
        <kbd className="rounded-full border border-border-soft bg-surface-soft px-2 py-0.5 text-caption" dir="ltr">Ctrl K</kbd>
      </button>
      <div className="flex-1" />
      <Button variant="outline" size="icon" className="md:hidden" aria-label="جستجو" onClick={openSearch}><Search aria-hidden /></Button>
      <NotificationsPopover />
      <UserMenu user={user} onLogout={onLogout} />
    </header>
  )
}

export function RequireAuth() {
  const user = useAuthStore((s) => s.user)
  const location = useLocation()
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  return <AdminLayout user={user} />
}

function AdminLayout({ user }: { user: TeamMember }) {
  const logout = useAuthStore((s) => s.logout)
  const navigate = useNavigate()
  const [searchOpen, setSearchOpen] = useState(false)
  const { pathname } = useLocation()
  const scope = usePageEnter()
  const login = useAuthStore((s) => s.login)

  // The role may have changed since the last sign-in (or the account was switched off): ask the server who we are.
  useEffect(() => {
    adminTeamService.me().then((me) => { if (me.role !== user.role || me.name !== user.name) login({ ...user, name: me.name, email: me.email, role: me.role }) }).catch((e: { status?: number }) => { if (e?.status === 401 || e?.status === 403) onLogout() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onLogout = () => {
    logout()
    navigate('/admin/login', { replace: true })
  }

  if (!canOpenAdminPath(user.role, pathname)) return <Navigate to="/admin" replace />

  return (
    <TooltipProvider>
      <SidebarProvider className="min-h-dvh bg-canvas" dir="rtl" lang="fa" style={{ "--sidebar-width": "16rem" } as React.CSSProperties}>
        <AppSidebar user={user} onLogout={onLogout} />
        <SidebarInset className="min-w-0 bg-canvas">
          <Topbar user={user} onLogout={onLogout} openSearch={() => setSearchOpen(true)} />
          <main key={pathname} ref={scope} className="min-w-0 p-4 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-6 xl:p-8">
            <ErrorBoundary resetKey={pathname}><Outlet /></ErrorBoundary>
          </main>
        </SidebarInset>
        <BottomNav role={user.role} />
        <ErrorBoundary resetKey={String(searchOpen)} fallback={null} onError={() => setSearchOpen(false)}><SearchPalette open={searchOpen} onOpenChange={setSearchOpen} role={user.role} /></ErrorBoundary>
      </SidebarProvider>
    </TooltipProvider>
  )
}
