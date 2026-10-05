import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import type { Tone } from '@/types/admin'
import { cn } from '@/lib/utils'

const TONE: Record<Tone, string> = {
  amber: 'bg-warning/10 text-warning',
  red: 'bg-error/10 text-error',
  blue: 'bg-info/10 text-info',
  green: 'bg-success/10 text-success',
  gray: 'bg-border-soft text-text-secondary',
}

export function ToneBadge({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <Badge variant="secondary" className={cn('h-6 rounded-full border-transparent px-3 text-caption font-semibold', TONE[tone], className)}>
      {children}
    </Badge>
  )
}
