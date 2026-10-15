import type { AssistantSettings } from '../assistant/settings'
import type { Conversation } from '../contracts'
import { workingMinutes } from './hours'
import type { OpsSettings } from './settings'

export type SlaState = 'ok' | 'late' | 'critical'

export interface Sla {
  state: SlaState
  /** Minutes the customer has waited (working minutes only, when that is how the team counts). */
  waitingMinutes: number
  /** Real minutes since the customer asked for a person. */
  elapsedMinutes: number
  slaMinutes: number
  criticalMinutes: number
  /** Minutes left before it becomes "late"; 0 once it is. */
  minutesLeft: number
}

/** The answer-time status of a conversation: only customers waiting for a person have one. */
export function slaOf(c: Pick<Conversation, 'status' | 'handoffAt'>, ops: OpsSettings, assistant: AssistantSettings, now = Date.now()): Sla | null {
  if (c.status !== 'waiting_human' || !c.handoffAt) return null
  const from = Date.parse(c.handoffAt)
  if (!Number.isFinite(from)) return null
  const waiting = workingMinutes(from, now, ops.slaWorkingHoursOnly ? assistant : { ...assistant, hoursEnabled: false })
  const state: SlaState = waiting >= ops.slaCriticalMinutes ? 'critical' : waiting >= ops.slaMinutes ? 'late' : 'ok'
  return {
    state,
    waitingMinutes: waiting,
    elapsedMinutes: Math.max(0, Math.floor((now - from) / 60_000)),
    slaMinutes: ops.slaMinutes,
    criticalMinutes: ops.slaCriticalMinutes,
    minutesLeft: Math.max(0, ops.slaMinutes - waiting),
  }
}

/** "45 دقیقه" / "3 ساعت و 10 دقیقه" (the screen turns the digits Persian). */
export function durationText(minutes: number): string {
  if (minutes < 60) return `${minutes} دقیقه`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h < 48) return m ? `${h} ساعت و ${m} دقیقه` : `${h} ساعت`
  return `${Math.floor(h / 24)} روز`
}
