import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { gsap } from '@/lib/motion'

gsap.registerPlugin(ScrollTrigger)

/** Scroll-linked motion only for people who have not asked for less motion. */
export const MOTION_OK = '(prefers-reduced-motion: no-preference)'

export { ScrollTrigger }

/**
 * Motion tied to the scroll position (parallax, a frame opening, a photo settling) only on larger screens. On phones it
 * repaints big pictures on every scrolled frame, and on mid-range Android that is what makes the start page feel heavy.
 */
export const SCRUB_OK = '(min-width: 1024px) and (prefers-reduced-motion: no-preference)'
