import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { gsap } from '@/lib/motion'

gsap.registerPlugin(ScrollTrigger)

/** Scroll-linked motion only for people who have not asked for less motion. */
export const MOTION_OK = '(prefers-reduced-motion: no-preference)'

export { ScrollTrigger }
