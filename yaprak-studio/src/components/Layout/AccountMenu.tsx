import { FolderOpen, LogIn, LogOut, MessageCircle, UserRound } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useChatDock } from '@/store/chatDock.store'
import { toast } from 'sonner'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { customerAuthService } from '@/services/customerAuth.service'
import { useCustomerStore } from '@/store/customer.store'
import { cn } from '@/lib/utils'
import { formatPhoneFa } from '@/utils/format'
import { InstallAppMenuItem } from '@/components/Common/InstallApp'

interface AccountMenuProps {
  /** On phones with a back button the pill collapses to the icon only. */
  compact?: boolean
}

/** Header account pill: "ورود" when signed out, a menu with the name and sign-out when signed in. */
export function AccountMenu({ compact }: AccountMenuProps) {
  const customer = useCustomerStore((s) => s.customer)
  const openAuth = useCustomerStore((s) => s.openAuth)
  const signOut = useCustomerStore((s) => s.signOut)
  const navigate = useNavigate()
  const openChat = useChatDock((s) => s.setOpen)

  // Offline mode has no server to sign in to, so there is nothing to show.
  if (!customerAuthService.required) return null

  const pill = 'items-center gap-3 rounded-full border border-border-soft bg-surface-soft p-1.5 transition-colors hover:bg-surface-selected xl:py-2 xl:pe-4 xl:ps-2'

  if (!customer) {
    return (
      <button type="button" dir="rtl" onClick={() => openAuth()} className={cn('flex', pill, compact && 'hidden md:flex')}>
        <LogIn className="size-8 rounded-full border border-border-default bg-surface p-1.5" strokeWidth={1.6} aria-hidden />
        <span className="hidden whitespace-nowrap text-label font-semibold xl:inline">ورود / ثبت‌نام</span>
        <span className="sr-only xl:hidden">ورود به حساب</span>
      </button>
    )
  }

  return (
    <DropdownMenu dir="rtl">
      <DropdownMenuTrigger asChild>
        <button type="button" dir="rtl" className={cn('flex', pill, compact && 'hidden md:flex')} aria-label={`حساب ${customer.name}`}>
          <span className="flex size-8 items-center justify-center rounded-full bg-brand-green text-label font-bold text-white">{customer.name.charAt(0).toUpperCase()}</span>
          <span className="hidden max-w-32 truncate text-label font-semibold xl:inline">{customer.name}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex items-center gap-3">
          <UserRound className="size-5 text-text-muted" aria-hidden />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-body font-bold">{customer.name}</span>
            <bdi dir="ltr" className="truncate text-caption font-normal text-text-muted">{formatPhoneFa(customer.mobile)}</bdi>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('/account')}><UserRound aria-hidden /> حساب من</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigate('/account#projects')}><FolderOpen aria-hidden /> پروژه‌های من</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => openChat(true)}><MessageCircle aria-hidden /> گفتگوها</DropdownMenuItem>
        <InstallAppMenuItem />
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => { signOut(); toast('از حساب خارج شدید') }} className="text-error focus:text-error">
          <LogOut aria-hidden /> خروج
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
