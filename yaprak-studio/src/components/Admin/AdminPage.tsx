import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface AdminPageProps {
  title: string
  description?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}

export function AdminPage({ title, description, actions, children, className }: AdminPageProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-6', className)}>
      <header data-anim="head" className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-h2 font-bold text-text-primary">{title}</h1>
          {description && <p className="text-body text-text-secondary">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:*:flex-1 sm:gap-3">{actions}</div>}
      </header>
      {children}
    </div>
  )
}
