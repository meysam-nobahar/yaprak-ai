import type { ReactNode } from 'react'

interface PageHeadingProps {
  title: string
  description?: string
  eyebrow?: string
  actions?: ReactNode
}

export function PageHeading({ title, description, eyebrow, actions }: PageHeadingProps) {
  return (
    <header data-anim="head" className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex max-w-prose flex-col gap-2">
        {eyebrow && <span className="hidden text-caption text-text-muted md:block">{eyebrow}</span>}
        <h1 className="text-balance text-h1 font-extrabold text-text-primary">{title}</h1>
        {description && <p className="text-body text-text-secondary">{description}</p>}
      </div>
      {actions}
    </header>
  )
}
