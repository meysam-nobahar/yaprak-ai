import type { TeamMember } from '@/types/admin'

export type AdminRole = TeamMember['role']

/** Persian names of the roles; the server enforces the same table (yaprak-api/src/routes/permissions.ts). */
export const ROLE_LABEL: Record<AdminRole, string> = { admin: 'مدیر کل', manager: 'سرپرست فروش', support: 'کارمند فروش' }

export const ROLE_HINT: Record<AdminRole, string> = {
  admin: 'همه‌چیز: تیم، تنظیمات سیستم، کلیدها و ربات‌ها',
  manager: 'همه‌چیز به‌جز تیم و تنظیمات سیستم؛ کاتالوگ و پیامک را مدیریت می‌کند',
  support: 'مشتریان، گفتگوها، پیش‌فاکتور و ساخت پیش‌نمایش؛ کاتالوگ را فقط می‌بیند',
}

/** Admin pages a role may open. Anything not listed is open to everyone. */
const RESTRICTED: { prefix: string; roles: AdminRole[] }[] = [
  { prefix: '/admin/settings', roles: ['admin'] },
  { prefix: '/admin/assistant', roles: ['admin', 'manager'] },
  { prefix: '/admin/products', roles: ['admin', 'manager'] },
  { prefix: '/admin/taxonomy', roles: ['admin', 'manager'] },
  { prefix: '/admin/fabrics', roles: ['admin', 'manager'] },
  { prefix: '/admin/collections', roles: ['admin', 'manager'] },
  { prefix: '/admin/health', roles: ['admin', 'manager'] },
]

export function canOpenAdminPath(role: AdminRole, path: string): boolean {
  const rule = RESTRICTED.find((r) => path === r.prefix || path.startsWith(`${r.prefix}/`))
  return !rule || rule.roles.includes(role)
}
