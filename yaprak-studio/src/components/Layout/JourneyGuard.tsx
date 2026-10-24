import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useProjectStore } from '@/store/project.store'

/** What each step needs from the ones before it. */
type Need = 'photo' | 'size' | 'result'

const MISSING: Record<Need, { to: string; message: string }> = {
  photo: { to: '/start', message: 'اول عکس اتاق را بگذارید یا یک اتاق آماده انتخاب کنید.' },
  size: { to: '/taste', message: 'اول ابعاد اتاق را بنویسید.' },
  result: { to: '/studio', message: 'هنوز پیش‌نمایشی ساخته نشده است.' },
}

function Redirect({ need }: { need: Need }) {
  const { to, message } = MISSING[need]
  // one notice per redirect (the effect runs once for this element)
  useEffect(() => { toast(message, { id: `guard-${need}` }) }, [message, need])
  return <Navigate to={to} replace />
}

/**
 * Keeps the steps in order: a page opened before its earlier steps are done (a link, a bookmark, the back button
 * after starting over) sends the customer to the first unfinished step and says why, instead of opening half-empty.
 */
export function JourneyGuard({ needs, children }: { needs: Need[]; children: ReactNode }) {
  const photo = useProjectStore((s) => s.photo)
  const sized = useProjectStore((s) => s.profile.dimensions.length > 0 && s.profile.dimensions.width > 0)
  const hasResult = useProjectStore((s) => s.results.length > 0)
  const ok: Record<Need, boolean> = { photo: Boolean(photo), size: sized, result: hasResult }
  const missing = (['photo', 'size', 'result'] as const).find((n) => needs.includes(n) && !ok[n])
  return missing ? <Redirect need={missing} /> : <>{children}</>
}
