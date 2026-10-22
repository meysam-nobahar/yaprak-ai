import { Link } from 'react-router-dom'
import { AtSign } from 'lucide-react'
import { Logo } from '@/components/Common/Logo'
import { BRAND } from '@/lib/brand'

export function SiteFooter() {
  return (
    <footer className="flex flex-col items-center gap-4 border-t border-border-soft pt-8 text-center">
      <Logo className="h-12" />
      <p className="text-label font-semibold text-text-secondary">{BRAND.tagline}</p>
      <nav aria-label="پیوندهای پایین صفحه" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-caption text-text-muted">
        <Link to="/privacy" className="hover:text-text-primary">حریم خصوصی</Link>
        <Link to="/terms" className="hover:text-text-primary">قوانین</Link>
        <a href={`https://instagram.com/${BRAND.instagram}`} target="_blank" rel="noreferrer" aria-label="اینستاگرام یاپراک" className="inline-flex items-center gap-1.5 hover:text-text-primary"><AtSign className="size-4" strokeWidth={1.5} aria-hidden />{BRAND.instagram}</a>
      </nav>
    </footer>
  )
}
