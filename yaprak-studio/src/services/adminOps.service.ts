import type { ActivityItem, AdminNotification, AdminProject, AssistantMessage, Kpi, TeamMember } from '@/types/admin'
import { API_ENABLED, apiFetch } from '@/lib/api'
import { askAdminAssistant } from './chat.service'
import { activities, adminNotifications, adminProjects, adminUsers } from '@/data/admin'
import { crmService } from './crm.service'
import { delay } from './delay'

export interface FunnelStepRow {
  id: string
  label: string
  count: number
  /** Share of those who reached the step before. */
  stepRate: number
  /** Share of everyone who joined. */
  overallRate: number
  /** The customer list for exactly these people. */
  href: string
}

export interface DashboardData {
  kpis: Kpi[]
  weekly: { day: string; projects: number; customers: number }[]
  funnel: FunnelStepRow[]
  activities: ActivityItem[]
  topFabrics: { name: string; hex: string; share: number }[]
}

export interface IDashboardService {
  load(days: number): Promise<DashboardData>
}

/** Offline demo only; with a server every number is computed from real records. */
const mockDashboard: IDashboardService = {
  async load(days) {
    const customers = await crmService.list()
    const hot = customers.filter((c) => c.badge?.tone === 'red').length
    const base = [['signup', 'ثبت‌نام / ورود به فهرست', 40], ['preview', 'پیش‌نمایش ساخت', 28], ['contact', 'با تیم صحبت کرد یا مشاوره خواست', 12], ['quote', 'پیش‌فاکتور برایش ارسال شد', 6], ['won', 'پذیرفت یا پرداخت کرد', 3]] as const
    return delay(
      {
        kpis: [
          { id: 'new', label: 'مشتری جدید', value: customers.length, delta: 12, hint: 'نمونه' },
          { id: 'done', label: 'پیش‌نمایش ساخته‌شده', value: 28, delta: 8, hint: 'نمونه' },
          { id: 'booking', label: 'درخواست مشاوره', value: 5, delta: 0, hint: 'نمونه' },
          { id: 'sales', label: 'فروش پذیرفته‌شده', value: 0, unit: 'تومان', delta: 0, hint: 'نمونه' },
          { id: 'hot', label: 'سرنخ داغ', value: hot, delta: 0, hint: 'نمونه' },
          { id: 'handoff', label: 'نیازمند پاسخ انسانی', value: 0, delta: 0, hint: 'نمونه' },
        ],
        weekly: ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'].map((day, i) => ({ day, projects: 8 + i * 2, customers: 5 + i })),
        funnel: base.map(([id, label, count], i) => ({ id, label, count, stepRate: i === 0 ? 100 : Math.round((count / base[i - 1]![2]) * 100), overallRate: Math.round((count / base[0][2]) * 100), href: `/admin/customers?funnel=${id}&days=${days}` })),
        activities: [...activities],
        topFabrics: [{ name: 'سبز زیتونی', hex: '#556B3F', share: 38 }, { name: 'کتان بستانی', hex: '#B9B58B', share: 26 }, { name: 'آبی نفتی', hex: '#2F4A5A', share: 19 }, { name: 'زغالی', hex: '#34363A', share: 17 }],
      },
      200
    )
  },
}

export interface IProjectAdminService {
  list(): Promise<AdminProject[]>
  archive(id: string): Promise<void>
}

const projectDb: AdminProject[] = adminProjects.map((p) => ({ ...p }))

const mockProjects: IProjectAdminService = {
  list: () => delay(projectDb.map((p) => ({ ...p })), 200),
  archive: (id) => {
    const p = projectDb.find((x) => x.id === id)
    if (p) p.status = 'archived'
    return delay(undefined, 200)
  },
}

export const dashboardService: IDashboardService = API_ENABLED ? { load: (days) => apiFetch<DashboardData>(`/api/admin/dashboard?days=${days}`) } : mockDashboard

export const projectAdminService: IProjectAdminService = API_ENABLED
  ? {
      list: () => apiFetch<AdminProject[]>('/api/admin/projects'),
      archive: (id) => apiFetch<void>(`/api/admin/projects/${id}/archive`, { method: 'POST' }),
    }
  : mockProjects

export interface IAdminAiService {
  ask(question: string): Promise<AssistantMessage>
}

export const adminAiService: IAdminAiService = {
  ask: async (question) => {
    if (API_ENABLED) {
      // Real model, grounded only in what the server knows (catalog, generation stats, customer count).
      const text = await askAdminAssistant(question)
      return { id: `as-${Date.now()}`, role: 'assistant' as const, text, at: new Date().toISOString() }
    }
    const customers = await crmService.list()
    let text = 'برای این پرسش داده‌ی کافی ندارم؛ می‌توانید دقیق‌تر بپرسید، مثلاً درباره‌ی مشتریان، گفتگوها یا پارچه‌ها.'
    if (/داغ|آماده.*خرید|سرنخ/.test(question)) {
      const hot = customers.filter((c) => c.badge?.tone === 'red').map((c) => c.name).join(' و ')
      text = `سرنخ‌های داغ فعلی: ${hot}. پیشنهاد می‌کنم امروز با آن‌ها تماس بگیرید و ابعاد تحویل را تأیید کنید.`
    } else if (/پارچه|محبوب/.test(question)) {
      text = 'پارچه‌ی سبز زیتونی با ۳۸٪ انتخاب، محبوب‌ترین پارچه‌ی هفته است؛ بعد از آن کتان بستانی و آبی نفتی قرار دارند.'
    } else if (/گفتگو|پاسخ|منتظر/.test(question)) {
      text = 'یک گفتگو نیاز به پاسخ انسانی دارد (سارا احمدی) و دو گفتگو را دستیار پاسخ می‌دهد. برای مورد اول پیش‌نویس آماده کرده‌ام.'
    } else if (/هفته|گزارش|آمار/.test(question)) {
      text = 'در هفته‌ی گذشته ۹۶ پروژه ساخته شد و ۵۸ مشتری جدید ثبت شد. بیشترین فعالیت در روزهای جمعه و چهارشنبه بود.'
    }
    return delay({ id: `as-${Date.now()}`, role: 'assistant' as const, text, at: new Date().toISOString() }, 800)
  },
}

export interface IAdminMiscService {
  team(): Promise<TeamMember[]>
  notifications(): Promise<AdminNotification[]>
}

const mockMisc: IAdminMiscService = {
  team: () => delay(adminUsers.map((u) => ({ ...u })), 150),
  notifications: () => delay(adminNotifications.map((n) => ({ ...n })), 100),
}

const READ_KEY = 'yaprak-admin-notifications-read'
const readIds = (): string[] => {
  try { return JSON.parse(localStorage.getItem(READ_KEY) ?? '[]') as string[] } catch { return [] }
}

export const adminMiscService: IAdminMiscService = API_ENABLED
  ? {
      team: () => apiFetch<TeamMember[]>('/api/admin/team'),
      notifications: async () => {
        const seen = new Set(readIds())
        return (await apiFetch<AdminNotification[]>('/api/admin/notifications')).map((n) => ({ ...n, read: seen.has(n.id) }))
      },
    }
  : mockMisc

/** Remembers in this browser which notifications were opened. */
export function markNotificationsRead(ids: string[]) {
  try { localStorage.setItem(READ_KEY, JSON.stringify([...new Set([...readIds(), ...ids])].slice(-200))) } catch { /* ignore */ }
}
