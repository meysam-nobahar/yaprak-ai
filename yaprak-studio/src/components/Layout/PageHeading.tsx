import type { ReactNode } from 'react'
import { Sofa } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Eyebrow } from '@/components/Start/Eyebrow'

interface PageHeadingProps {
  title: string
  /** One short line; longer help belongs next to the control it explains. */
  description?: string
  eyebrow?: string
  icon?: LucideIcon
  actions?: ReactNode
}

/** Page title in the same voice as the start page: a stitched kicker, a calm title, one line under it. */
export function PageHeading({ title, description, eyebrow, icon = Sofa, actions }: PageHeadingProps) {
  return (
    <header data-anim="head" className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex max-w-2xl flex-col gap-3">
        {eyebrow && <Eyebrow icon={icon}>{eyebrow}</Eyebrow>}
        <h1 className="text-balance text-[26px] font-bold leading-[1.45] text-text-primary sm:text-[32px]">{title}</h1>
        {description && <p className="text-body-lg leading-[1.85] text-text-secondary">{description}</p>}
      </div>
      {actions}
    </header>
  )
}
