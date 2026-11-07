import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { prefersReducedMotion } from '@/lib/motion'

let settle: (() => void) | null = null

/** Called once the new route has been committed to the page: the browser may now take its picture of it. */
export function settleRoute() {
  settle?.()
  settle = null
}

/**
 * Moves between the steps of the journey as one continuous thing: the room photo travels from its place on one screen to
 * its place on the next, the bottom dock stays put and the rest crosses over, sliding in the direction of travel.
 * Where the browser has no view transitions (or motion is reduced) it is a plain navigation.
 */
export function useFlowNavigate() {
  const navigate = useNavigate()
  return useCallback(
    (to: string, options: { back?: boolean; replace?: boolean } = {}) => {
      const go = () => navigate(to, { replace: options.replace })
      if (typeof document.startViewTransition !== 'function' || prefersReducedMotion() || document.visibilityState !== 'visible') return void go()
      document.documentElement.dataset.nav = options.back ? 'back' : 'forward'
      // the router commits inside a React transition, so the page says when it has really changed; never wait long, the page is frozen meanwhile
      const transition = document.startViewTransition(
        () =>
          new Promise<void>((resolve) => {
            settle = resolve
            go()
            window.setTimeout(resolve, 400)
          })
      )
      void transition.finished.catch(() => undefined).finally(() => { delete document.documentElement.dataset.nav })
    },
    [navigate]
  )
}
