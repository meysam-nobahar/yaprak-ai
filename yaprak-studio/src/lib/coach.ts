/** Asks the guide of the page that is open to start again (the header's help button sends it). */
export const COACH_EVENT = 'yaprak:coach'

const key = (id: string) => `yaprak-coach-${id}`

export function coachSeen(id: string): boolean {
  try {
    return localStorage.getItem(key(id)) === '1'
  } catch {
    // no storage (a private window): better not to repeat the guide on every visit
    return true
  }
}

export function rememberCoach(id: string) {
  try {
    localStorage.setItem(key(id), '1')
  } catch {
    /* the guide simply shows again next time */
  }
}

export const replayCoach = () => window.dispatchEvent(new Event(COACH_EVENT))
