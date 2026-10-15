import { z } from 'zod'

/** How the team is kept on top of customers: answer-time targets, who gets new work, and the catalog quality bar. */
export interface OpsSettings {
  /** A customer waiting for a person is "late" after this many minutes. */
  slaMinutes: number
  /** ...and "critical" after this many. */
  slaCriticalMinutes: number
  /** Count only the team's working hours (Settings → Assistant) toward the waiting time. */
  slaWorkingHoursOnly: boolean
  /** A conversation handed to a person goes to the least-busy team member at once, so none waits without an owner. */
  autoAssignHandoffs: boolean
  /** A customer who signs up gets an owner the same way. */
  autoAssignCustomers: boolean
  /** Hide products without photos and fabrics without a texture photo from customers (the AI needs them to be faithful). */
  requireCompleteCatalog: boolean
  /** Photos and previews of visitors who never signed up are erased after this many days (0 = keep forever). */
  guestRetentionDays: number
}

export const DEFAULT_OPS: OpsSettings = {
  slaMinutes: 30,
  slaCriticalMinutes: 120,
  slaWorkingHoursOnly: true,
  autoAssignHandoffs: true,
  autoAssignCustomers: true,
  requireCompleteCatalog: true,
  guestRetentionDays: 30,
}

export const OpsPatchSchema = z
  .object({
    slaMinutes: z.number().int().min(5).max(1440).nullish(),
    slaCriticalMinutes: z.number().int().min(10).max(4320).nullish(),
    slaWorkingHoursOnly: z.boolean().nullish(),
    autoAssignHandoffs: z.boolean().nullish(),
    autoAssignCustomers: z.boolean().nullish(),
    requireCompleteCatalog: z.boolean().nullish(),
    guestRetentionDays: z.number().int().min(0).max(3650).nullish(),
  })
  .partial()
