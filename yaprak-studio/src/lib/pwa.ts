import { useSyncExternalStore } from 'react'

/**
 * Installing Yaprak as an app (PWA). Chrome and Samsung Internet on Android fire `beforeinstallprompt`; we keep that event and
 * show our own button instead of the browser's banner. iPhone Safari has no such event, so there the button explains
 * "Share, then Add to Home Screen". Already-installed copies (standalone display) never see the offer.
 */

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface PwaState {
  /** The browser can show its install dialog right now. */
  canPrompt: boolean
  /** iPhone/iPad Safari: installing is manual, through the share sheet. */
  ios: boolean
  /** Running as the installed app, or installed during this visit. */
  installed: boolean
}

const DISMISS_KEY = 'yaprak-install-dismissed'
const DISMISS_DAYS = 14

let deferred: InstallPromptEvent | null = null
let state: PwaState = { canPrompt: false, ios: false, installed: false }
const listeners = new Set<() => void>()

function set(patch: Partial<PwaState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

function standalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

function isIosSafari() {
  const ua = navigator.userAgent
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  // other iOS browsers (Chrome, Firefox) cannot add to the home screen before iOS 16.4 and word it differently; Safari is the sure path
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)
}

let started = false

/** Call once at start-up, before React renders, so an early `beforeinstallprompt` is not missed. */
export function initPwa() {
  if (started || typeof window === 'undefined') return
  started = true
  set({ installed: standalone(), ios: isIosSafari() })
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallPromptEvent
    set({ canPrompt: true })
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    set({ canPrompt: false, installed: true })
  })
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined) })
  }
}

/** Opens the browser's install dialog. Resolves true when the person accepted. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false
  const e = deferred
  deferred = null
  set({ canPrompt: false })
  await e.prompt()
  const { outcome } = await e.userChoice
  if (outcome === 'accepted') set({ installed: true })
  return outcome === 'accepted'
}

export function dismissInstall() {
  try { localStorage.setItem(DISMISS_KEY, String(Date.now())) } catch { /* private mode: it just shows again next time */ }
  set({})
}

function dismissedRecently() {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY))
    return Boolean(at) && Date.now() - at < DISMISS_DAYS * 86_400_000
  } catch {
    return false
  }
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const snapshot = () => state

export function usePwaInstall() {
  const s = useSyncExternalStore(subscribe, snapshot, snapshot)
  const available = !s.installed && (s.canPrompt || s.ios)
  return { ...s, available, dismissed: dismissedRecently() }
}
