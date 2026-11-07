import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { settleRoute } from '@/lib/flowNav'

/** A new page starts at its top, at once, and then lets a waiting screen transition go ahead. */
export function RouteEffects() {
  const { pathname, key } = useLocation()
  useLayoutEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }, [pathname])
  useLayoutEffect(() => { settleRoute() }, [key])
  return null
}
