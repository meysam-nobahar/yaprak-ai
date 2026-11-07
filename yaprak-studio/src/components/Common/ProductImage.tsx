import { Sofa } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ProductImageProps {
  src?: string
  alt?: string
  className?: string
  loading?: 'lazy' | 'eager'
}

/** A product photo, or a calm placeholder when the admin has not uploaded one yet. */
export function ProductImage({ src, alt = '', className, loading = 'lazy' }: ProductImageProps) {
  if (src) return <img src={src} alt={alt} loading={loading} decoding="async" onLoad={(e) => { e.currentTarget.dataset.loaded = '' }} className={cn('img-fade object-cover', className)} />
  return (
    <span role={alt ? 'img' : undefined} aria-label={alt || undefined} className={cn('flex items-center justify-center bg-surface-soft text-text-muted', className)}>
      <Sofa className="size-1/3 max-h-10 max-w-10" strokeWidth={1.4} aria-hidden />
    </span>
  )
}
