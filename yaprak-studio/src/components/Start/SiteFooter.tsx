import { Link } from 'react-router-dom'
import { AtSign } from 'lucide-react'
import { Logo } from '@/components/Common/Logo'
import { BRAND, BRANCHES } from '@/lib/brand'

export function SiteFooter() {
  return (
    <footer className="flex flex-col items-center gap-4 border-t border-border-soft pt-8 text-center">
      <Logo className="h-12" />
      <p className="text-label font-semibold text-text-secondary">{BRAND.tagline}</p>
      <nav aria-label="پیوندهای پایین صفحه" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-caption text-text-muted">
        <Link to="/privacy" className="inline-flex min-h-11 items-center hover:text-text-primary">حریم خصوصی</Link>
        <Link to="/terms" className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 hover:text-text-primary">قوانین</Link>
        {BRANCHES.map((b) => (
          <a key={b.id} href={`https://instagram.com/${b.instagram}`} target="_blank" rel="noreferrer" aria-label={`اینستاگرام ${b.name}`} dir="ltr" className="inline-flex min-h-11 items-center gap-1.5 hover:text-text-primary"><AtSign className="size-4" strokeWidth={1.5} aria-hidden />{b.instagram}</a>
        ))}
      </nav>
    </footer>
  )
}
