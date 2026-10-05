import type { ActivityItem, AdminNotification, AdminProject, AssistantMessage, AssistantSettings, Kpi, TeamMember } from '@/types/admin'
import type { AdminAiSuggestion } from '@/types/models'
import { API_ENABLED } from '@/lib/api'
import { askAdminAssistant } from './chat.service'
import { activities, adminNotifications, adminProjects, adminUsers, aiSuggestions, defaultAssistantSettings } from '@/data/admin'
import { crmService } from './crm.service'
import { conversationService } from './conversation.service'
import { delay } from './delay'

export interface IDashboardService {
  kpis(): Promise<Kpi[]>
  weekly(): Promise<{ day: string; projects: number; customers: number }[]>
  funnel(): Promise<{ stage: string; count: number }[]>
  activities(): Promise<ActivityItem[]>
  topFabrics(): Promise<{ name: string; hex: string; share: number }[]>
}

export const dashboardService: IDashboardService = {
  async kpis() {
    const customers = await crmService.list()
    const conversations = await conversationService.list()
    const hot = customers.filter((c) => c.badge?.tone === 'red').length
    const handoff = conversations.filter((c) => c.status === 'handoff_suggested').length
    return delay<Kpi[]>([
      { id: 'new', label: 'مشتری جدید امروز', value: customers.filter((c) => c.stage === 'new').length, delta: 12, hint: 'نسبت به دیروز' },
      { id: 'hot', label: 'سرنخ داغ', value: hot, delta: 25, hint: 'آماده‌ی پیگیری' },
      { id: 'handoff', label: 'نیازمند پاسخ انسانی', value: handoff, delta: -8, hint: 'گفتگوهای منتظر' },
      { id: 'jobs', label: 'پیش‌نمایش در حال ساخت', value: 3, delta: 0, hint: 'در صف پردازش' },
    ], 200)
  },
  weekly: () =>
    delay([
      { day: 'شنبه', projects: 8, customers: 5 }, { day: 'یکشنبه', projects: 12, customers: 7 }, { day: 'دوشنبه', projects: 9, customers: 6 },
      { day: 'سه‌شنبه', projects: 15, customers: 9 }, { day: 'چهارشنبه', projects: 18, customers: 11 }, { day: 'پنجشنبه', projects: 14, customers: 8 },
      { day: 'جمعه', projects: 20, customers: 12 },
    ], 200),
  async funnel() {
    const customers = await crmService.list()
    const base = [
      ['جدید', 'new'], ['علاقه‌مند', 'interested'], ['مشاوره', 'consultation'], ['پیشنهاد قیمت', 'quotation'], ['خرید', 'purchase'],
    ] as const
    return base.map(([stage, key]) => ({ stage, count: customers.filter((c) => c.stage === key).length + (key === 'new' ? 4 : key === 'interested' ? 3 : 1) }))
  },
  activities: () => delay([...activities], 150),
  topFabrics: () =>
    delay([
      { name: 'سبز زیتونی', hex: '#556B3F', share: 38 }, { name: 'کتان بستانی', hex: '#B9B58B', share: 26 },
      { name: 'آبی نفتی', hex: '#2F4A5A', share: 19 }, { name: 'زغالی', hex: '#34363A', share: 17 },
    ], 150),
}

export interface IProjectAdminService {
  list(): Promise<AdminProject[]>
  archive(id: string): Promise<void>
}

const projectDb: AdminProject[] = adminProjects.map((p) => ({ ...p }))

export const projectAdminService: IProjectAdminService = {
  list: () => delay(projectDb.map((p) => ({ ...p })), 200),
  archive: (id) => {
    const p = projectDb.find((x) => x.id === id)
    if (p) p.status = 'archived'
    return delay(undefined, 200)
  },
}

export interface IAdminAiService {
  suggestions(): Promise<AdminAiSuggestion[]>
  ask(question: string): Promise<AssistantMessage>
  getSettings(): Promise<AssistantSettings>
  saveSettings(settings: AssistantSettings): Promise<AssistantSettings>
}

let settings: AssistantSettings = { ...defaultAssistantSettings }

export const adminAiService: IAdminAiService = {
  suggestions: () => delay([...aiSuggestions], 250),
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
  getSettings: () => delay({ ...settings }, 100),
  saveSettings: (next) => {
    settings = { ...next }
    return delay({ ...settings }, 300)
  },
}

export interface IAdminMiscService {
  team(): Promise<TeamMember[]>
  notifications(): Promise<AdminNotification[]>
}

export const adminMiscService: IAdminMiscService = {
  team: () => delay(adminUsers.map((u) => ({ ...u })), 150),
  notifications: () => delay(adminNotifications.map((n) => ({ ...n })), 100),
}
