const KEY = 'yaprak-onboarded'

/** Whether this device has seen the introduction (a convenience only: when storage is blocked it is not shown). */
export function onboardingSeen(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return true
  }
}

export function rememberOnboarding() {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    /* private window: nothing to keep */
  }
}
