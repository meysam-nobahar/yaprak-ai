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
    match: under('/api/admin/settings', '/api/admin/messaging', '/api/admin/openrouter', '/api/admin/prompt', '/api/admin/audit', '/api/admin/system', '/api/admin/assistant/prompt', '/api/admin/assistant/preview', '/api/admin/whatsapp/settings', '/api/admin/whatsapp/key', '/api/admin/assistant-bot'),
  },
  { roles: ['admin'], match: (m, p) => WRITE.has(m) && p.startsWith('/api/admin/team') },
  {
    roles: ['admin', 'manager'],
    match: (m, p) => WRITE.has(m) && ['/api/admin/products', '/api/admin/fabrics', '/api/admin/collections', '/api/admin/categories', '/api/admin/tags', '/api/admin/uploads'].some((x) => p === x || p.startsWith(`${x}/`)),
  },
  { roles: ['admin', 'manager'], match: under('/api/admin/sms') },
  // a studio render goes into a product's gallery: a catalog edit
  { roles: ['admin', 'manager'], match: (m, p) => m === 'POST' && /^\/api\/admin\/studio\/renders\/[^/]+\/to-product$/.test(p) },
  // the sheet's look and the default terms; everyone may read them (they print quotes), the sales lead edits them
  { roles: ['admin', 'manager'], match: (m, p) => WRITE.has(m) && p === '/api/admin/quotes/settings' },
  { roles: ['admin', 'manager'], match: (m, p) => m === 'POST' && /^\/api\/admin\/projects\/[^/]+\/archive$/.test(p) },
]

export function canAccess(role: AdminRole, method: string, path: string): boolean {
  return RULES.every((r) => !r.match(method.toUpperCase(), path) || r.roles.includes(role))
}

/** The screens and actions the permission table is shown for. The roles per row are asked from canAccess, so the table can never disagree with the server. */
const AREAS: { label: string; method: string; path: string }[] = [
  { label: 'مشتریان، گفتگوها و ساخت پیش‌نمایش', method: 'PATCH', path: '/api/admin/crm/customers/x' },
  { label: 'نوشتن و فرستادن پیش‌فاکتور، ثبت دریافتی', method: 'POST', path: '/api/admin/quotes' },
  { label: 'رزرو مشاوره (تأیید، جابه‌جایی)', method: 'PATCH', path: '/api/admin/bookings/x' },
  { label: 'دیدن کاتالوگ (محصول، پارچه)', method: 'GET', path: '/api/admin/products' },
  { label: 'ویرایش محصول، پارچه، دسته‌بندی و برچسب', method: 'PUT', path: '/api/admin/products/x' },
  { label: 'ارسال با واتس‌اپ (پیام، تصویر، پیش‌فاکتور)', method: 'POST', path: '/api/admin/whatsapp/send' },
  { label: 'تنظیمات و اتصال واتس‌اپ', method: 'PUT', path: '/api/admin/whatsapp/settings' },
  { label: 'پیامک انبوه', method: 'POST', path: '/api/admin/sms/send' },
  { label: 'بایگانی پروژه', method: 'POST', path: '/api/admin/projects/x/archive' },
  { label: 'تنظیمات برگه‌ی پیش‌فاکتور', method: 'PUT', path: '/api/admin/quotes/settings' },
  { label: 'مدیریت تیم (افزودن، نقش، رمز)', method: 'POST', path: '/api/admin/team' },
  { label: 'تنظیمات سیستم، کلید OpenRouter، مدل‌ها و پرامپت', method: 'PUT', path: '/api/admin/settings' },
  { label: 'ربات‌ها', method: 'GET', path: '/api/admin/messaging' },
  { label: 'گزارش تغییرات', method: 'GET', path: '/api/admin/audit' },
]

export function permissionMatrix() {
  const roles = Object.keys(ROLE_LABEL) as AdminRole[]
  return {
    roles: roles.map((r) => ({ id: r, label: ROLE_LABEL[r] })),
    rows: AREAS.map((a) => ({ label: a.label, allowed: roles.filter((r) => canAccess(r, a.method, a.path)) })),
  }
}
