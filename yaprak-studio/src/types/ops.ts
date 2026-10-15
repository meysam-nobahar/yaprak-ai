export type OpsSeverity = 'critical' | 'high' | 'normal' | 'info'
export type OpsKind = 'sla' | 'hot' | 'unowned' | 'failed' | 'quote' | 'data' | 'booking'

/** One thing that needs a person today, with the page that fixes it. */
export interface OpsItem {
  id: string
  kind: OpsKind
  severity: OpsSeverity
  title: string
  detail: string
  href: string
  at: string
  count?: number
}

export interface OpsInbox {
  items: OpsItem[]
  generatedAt: string
  counts: { critical: number; high: number; all: number }
  /** True only for the offline demo: the rows are made up and must be labelled that way. */
  sample?: boolean
}

export interface HealthIssue {
  id: string
  kind: 'product' | 'fabric'
  name: string
  problems: string[]
  blocking: boolean
  href: string
}

export interface CatalogHealth {
  issues: HealthIssue[]
  totals: { products: number; fabrics: number; blockedProducts: number; blockedFabrics: number }
}
