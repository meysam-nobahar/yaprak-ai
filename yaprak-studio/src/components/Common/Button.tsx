import type { ComponentProps } from 'react'
import { Loader2 } from 'lucide-react'
import { Button as UiButton } from '@/components/ui/button'

type Variant = 'primary' | 'secondary' | 'ghost'
type Size = 'sm' | 'md' | 'lg' | 'icon'

interface ButtonProps extends Omit<ComponentProps<'button'>, 'ref'> {
  variant?: Variant
  size?: Size
  isLoading?: boolean
}

const VARIANT = { primary: 'default', secondary: 'outline', ghost: 'ghost' } as const
const SIZE = { sm: 'sm', md: 'default', lg: 'lg', icon: 'icon' } as const

export function Button({ variant = 'secondary', size = 'md', isLoading = false, disabled, children, ...props }: ButtonProps) {
  return (
    <UiButton variant={VARIANT[variant]} size={SIZE[size]} disabled={disabled || isLoading} {...props}>
      {isLoading && <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden />}
      {children}
    </UiButton>
  )
}
