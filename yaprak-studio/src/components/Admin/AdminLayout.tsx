import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell, ChevronDown, FileText, Filter, Home, Layers, Leaf, LogOut, MessageSquare, Package, PenLine, Search, Settings, Sparkles, UserRound, SwatchBook, Users,
} from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Field, FieldLabel } from '@/components/ui/field'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarInset, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar,
} from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { crmService } from '@/services/crm.service'
import { adminMiscService, markNotificationsRead } from '@/services/adminOps.service'
import { adminTeamService } from '@/services/adminTeam.service'
import { canOpenAdminPath, ROLE_LABEL } from '@/lib/adminAccess'
import { useAuthStore } from '@/store/auth.store'
import { useAdminUi } from '@/store/adminUi.store'
import { usePageEnter } from '@/lib/motion'
import { STAGES } from '@/types/admin'
import type { AdminNotification, CrmCustomer, TeamMember } from '@/types/admin'
import { timeAgoFa } from '@/utils/time'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

const NAV = [
  { to: '/admin', label: 'داشبورد', icon: Home, end: true },
  { to: '/admin/customers', label: 'مشتریان', icon: Users },
  { to: '/admin/conversations', label: 'گفتگوها', icon: MessageSquare },
  { to: '/admin/quotes', label: 'پیش‌فاکتورها', icon: FileText },
  { to: '/admin/products', label: 'محصولات', icon: Package },
  { to: '/admin/fabrics', label: 'پارچه‌ها', icon: SwatchBook },
  { to: '/admin/collections', label: 'کلکسیون پارچه', icon: Layers },
  { to: '/admin/projects', label: 'پروژه‌های طراحی', icon: PenLine },
  { to: '/admin/assistant', label: 'دستیار هوشمند', icon: Sparkles },
  { to: '/admin/settings', label: 'تنظیمات', icon: Settings },
]


function initials(name: string) {
  return name.trim().charAt(0)
}

function Logo() {
  return (
    <Link to="/admin" className="flex items-center gap-3 text-brand-green" aria-label="داشبورد یاپراک">
      <Leaf className="size-8 shrink-0" strokeWidth={1.5} />
      <span className="hidden flex-col leading-none sm:flex">
        <span className="text-[24px] font-medium tracking-[0.22em]">YAPRAK</span>
        <span className="mt-1 text-[9px] tracking-[0.32em] text-text-secondary">INTERIOR AI</span>
      </span>
    </Link>
  )
}

function SearchPalette({ open, onOpenChange, role }: { open: boolean; onOpenChange: (v: boolean) => void; role: TeamMember['role'] }) {
  const navigate = useNavigate()
  const [customers, setCustomers] = useState<CrmCustomer[]>([])

  useEffect(() => {
    if (open) crmService.list().then(setCustomers)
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

function FiltersPopover() {
  const { stage, ownerId, setStage, setOwner, reset } = useAdminUi()
  const [team, setTeam] = useState<TeamMember[]>([])
  const active = Number(stage !== 'all') + Number(ownerId !== 'all')

  useEffect(() => {
    adminMiscService.team().then(setTeam)
  }, [])

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="relative" aria-label="فیلترها">
          <Filter aria-hidden /> <span className="hidden sm:inline">فیلترها</span>
          {active > 0 && <Badge className="size-5 rounded-full p-0 text-[10px]">{toFa(active)}</Badge>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" dir="rtl" className="w-72 gap-4">
        <Field>
          <FieldLabel>مرحله‌ی فروش</FieldLabel>
          <Select value={stage} onValueChange={(v) => setStage(v as typeof stage)} dir="rtl">
            <SelectTrigger className="h-11 w-full"><SelectValue /></SelectTrigger>
            <SelectContent dir="rtl">
              <SelectItem value="all">همه‌ی مراحل</SelectItem>
              {STAGES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel>مسئول</FieldLabel>
          <Select value={ownerId} onValueChange={setOwner} dir="rtl">
            <SelectTrigger className="h-11 w-full"><SelectValue /></SelectTrigger>
            <SelectContent dir="rtl">
              <SelectItem value="all">همه‌ی مسئولان</SelectItem>
              {team.filter((t) => t.active).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Button variant="ghost" onClick={reset} disabled={active === 0}>حذف فیلترها</Button>
      </PopoverContent>
    </Popover>
  )
}

function NotificationsPopover() {
  const navigate = useNavigate()
  const [items, setItems] = useState<AdminNotification[]>([])

  useEffect(() => {
    adminMiscService.notifications().then(setItems)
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
                  <span className="text-[11px] text-text-muted">{timeAgoFa(n.at)}</span>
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
        <button type="button" className="flex items-center gap-2 rounded-full border border-border-soft bg-surface-soft p-1 pe-3 transition-colors hover:bg-accent" aria-label="منوی کاربر">
          <Avatar className="size-9"><AvatarFallback className="bg-brand-sage/60 font-bold text-brand-green">{initials(user.name)}</AvatarFallback></Avatar>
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
    <Sidebar side="right" dir="rtl" className="top-16 h-[calc(100svh-4rem)]">
      <div className="flex h-16 shrink-0 items-center border-b border-sidebar-border px-5 md:hidden"><Logo /></div>
      <SidebarContent className="pt-4">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {NAV.filter((n) => canOpenAdminPath(user.role, n.to)).map((n) => {
                const active = n.end ? pathname === n.to : pathname.startsWith(n.to)
                return (
                  <SidebarMenuItem key={n.to}>
                    <SidebarMenuButton asChild isActive={active} size="lg" tooltip={n.label} className="h-12 gap-3 rounded-sm px-4 text-body font-semibold data-active:bg-sidebar-accent data-active:shadow-[inset_-3px_0_0_var(--color-brand-green)]">
                      <NavLink to={n.to} end={n.end} onClick={() => setOpenMobile(false)}>
                        <n.icon className="size-5" aria-hidden /> {n.label}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border p-4">
        <div className="flex items-center gap-3">
          <Avatar className="size-11"><AvatarFallback className="bg-brand-sage/60 text-body-lg font-bold text-brand-green">{initials(user.name)}</AvatarFallback></Avatar>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-body font-bold">{user.name}</span>
            <span className="text-caption text-text-muted">{ROLE_LABEL[user.role]}</span>
          </div>
          <Button variant="ghost" size="icon" aria-label="خروج از حساب" onClick={onLogout}><LogOut aria-hidden /></Button>
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}

function Topbar({ user, onLogout, openSearch }: { user: TeamMember; onLogout: () => void; openSearch: () => void }) {
  return (
    <header dir="ltr" className="sticky top-0 z-30 flex h-16 w-full items-center gap-3 border-b border-border-soft bg-surface/95 px-3 backdrop-blur sm:px-6">
      <SidebarTrigger className="size-11 md:hidden" aria-label="باز کردن منو" />
      <Logo />
      <div className="flex-1" />
      <button
        type="button"
        onClick={openSearch}
        className="hidden h-11 w-full max-w-md items-center gap-3 rounded-sm border border-border-soft bg-surface-soft px-4 text-start text-body text-text-muted transition-colors hover:bg-accent md:flex"
        dir="rtl"
        aria-label="جستجو"
      >
        <Search className="size-[18px]" aria-hidden />
        <span className="flex-1">جستجوی نام، شماره، محصول…</span>
        <kbd className="rounded-xs border border-border bg-surface px-2 py-0.5 text-[11px]" dir="ltr">Ctrl K</kbd>
      </button>
      <Button variant="outline" size="icon" className="rounded-full md:hidden" aria-label="جستجو" onClick={openSearch}><Search aria-hidden /></Button>
      <div dir="rtl" className="flex items-center gap-2">
        <FiltersPopover />
        <NotificationsPopover />
      </div>
      <div dir="rtl"><UserMenu user={user} onLogout={onLogout} /></div>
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
      <SidebarProvider className="min-h-dvh flex-col bg-canvas" dir="rtl" lang="fa" style={{ "--sidebar-width": "15rem" } as React.CSSProperties}>
        <Topbar user={user} onLogout={onLogout} openSearch={() => setSearchOpen(true)} />
        <div className="flex min-h-0 flex-1">
          <AppSidebar user={user} onLogout={onLogout} />
          <SidebarInset className="min-w-0 bg-canvas">
            <main key={pathname} ref={scope} className="min-w-0 p-4 sm:p-6 xl:p-8">
              <Outlet />
            </main>
          </SidebarInset>
        </div>
        <SearchPalette open={searchOpen} onOpenChange={setSearchOpen} role={user.role} />
      </SidebarProvider>
    </TooltipProvider>
  )
}
