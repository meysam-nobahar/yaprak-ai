/** One saved state of the image prompt: who changed it, when, and the whole text, so any version can be compared or restored. */
export interface PromptVersion {
  id: string
  /** "v2.2.0" for the built-in text, "custom-ab12cd" for an edited one (the label results are stamped with). */
  version: string
  template: string
  at: string
  by: string
  note?: string
}

/** One change a team member made in the panel: who, what, when. Secrets are never stored. */
export interface AuditEntry {
  id: string
  at: string
  by: { id: string; name: string; role: string }
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  /** The route with ids kept, e.g. /api/admin/products/prd-12ab. */
  path: string
  status: number
  /** Short human summary in Persian. */
  summary: string
  /** Names of the fields that were sent (never their values when they could be secret). */
  fields?: string[]
}
