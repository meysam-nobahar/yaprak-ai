import { useRef } from 'react'
import type { RefObject } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'

gsap.registerPlugin(useGSAP)

export const EASE_OUT = 'power3.out'
export const NO_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia(NO_MOTION_QUERY).matches

/**
 * One orchestrated entrance per page: header first, then the main blocks.
 * Elements opt in with data-anim="head" | "block" | "aside".
 */
export function usePageEnter(): RefObject<HTMLDivElement | null> {
  const scope = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: EASE_OUT } })
        tl.from('[data-anim="head"]', { autoAlpha: 0, y: 14, duration: 0.5, stagger: 0.08, clearProps: 'opacity,visibility,transform' })
          .from('[data-anim="block"]', { autoAlpha: 0, y: 18, duration: 0.55, stagger: 0.07, clearProps: 'opacity,visibility,transform' }, '-=0.25')
          .from('[data-anim="aside"]', { autoAlpha: 0, x: -16, duration: 0.55, clearProps: 'opacity,visibility,transform' }, '<0.05')
      })
      return () => mm.revert()
    },
    { scope }
  )

  return scope
}

/** Gentle confirmation when something becomes selected (answers a user action). */
export function popOnce(el: Element | null) {
  if (!el || prefersReducedMotion()) return
  gsap.fromTo(el, { scale: 0.94 }, { scale: 1, duration: 0.45, ease: 'back.out(2.4)', overwrite: 'auto' })
}

/** Smoothly tween a bar's width (0-100). */
export function tweenWidth(el: Element | null, percent: number) {
  if (!el) return
  if (prefersReducedMotion()) {
    gsap.set(el, { width: `${percent}%` })
    return
  }
  gsap.to(el, { width: `${percent}%`, duration: 0.5, ease: EASE_OUT, overwrite: 'auto' })
}

export { gsap, useGSAP }
