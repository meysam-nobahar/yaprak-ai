import type { AdminUser } from '../contracts'

export type AdminRole = AdminUser['role']

/** Persian names of the roles, for the team screen. */
export const ROLE_LABEL: Record<AdminRole, string> = { admin: 'مدیر کل', manager: 'سرپرست فروش', support: 'کارمند فروش' }

interface Rule {
  /** Who may use the matching routes. Everyone else gets 403. */
  roles: readonly AdminRole[]
  /** Which requests the rule covers. */
  match: (method: string, path: string) => boolean
}

const WRITE = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const under = (...prefixes: string[]) => (_m: string, path: string) => prefixes.some((p) => path === p || path.startsWith(`${p}/`))

/**
 * The whole permission table in one place. Order matters little: a request is allowed only if EVERY rule that
 * matches it lists the role. Anything no rule matches is open to every team member (customers, conversations,
 * projects, dashboard, notifications, reading the catalog, quotes).
 *
 *  - admin (مدیر کل): everything, including the team, system settings, keys, bots and AI models.
 *  - manager (سرپرست فروش): everything except those system areas.
 *  - support (کارمند فروش): customers, conversations, quotes and previews; reads the catalog; no catalog edits.
 */
const RULES: Rule[] = [
  {
    roles: ['admin'],
    match: under('/api/admin/settings', '/api/admin/messaging', '/api/admin/chat/models', '/api/admin/image/models', '/api/admin/prompt', '/api/admin/system', '/api/admin/assistant/prompt', '/api/admin/assistant/preview'),
  },
  { roles: ['admin'], match: (m, p) => WRITE.has(m) && p.startsWith('/api/admin/team') },
  {
    roles: ['admin', 'manager'],
    match: (m, p) => WRITE.has(m) && ['/api/admin/products', '/api/admin/fabrics', '/api/admin/collections', '/api/admin/categories', '/api/admin/uploads'].some((x) => p === x || p.startsWith(`${x}/`)),
  },
  { roles: ['admin', 'manager'], match: under('/api/admin/sms') },
  // the sheet's look and the default terms; everyone may read them (they print quotes), the sales lead edits them
  { roles: ['admin', 'manager'], match: (m, p) => WRITE.has(m) && p === '/api/admin/quotes/settings' },
  { roles: ['admin', 'manager'], match: (m, p) => m === 'POST' && /^\/api\/admin\/projects\/[^/]+\/archive$/.test(p) },
]

export function canAccess(role: AdminRole, method: string, path: string): boolean {
  return RULES.every((r) => !r.match(method.toUpperCase(), path) || r.roles.includes(role))
}
