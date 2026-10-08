import { buildAssistantPrompt } from '../assistant/prompt'
import type { ChatContext } from '../assistant/prompt'
import { catalogDigest } from '../assistant/catalog'
import { DEFAULT_ASSISTANT } from '../assistant/settings'
import type { Db } from '../db/store'

export type { ChatContext }

/** The customer prompt with the built-in assistant settings (used where no admin settings are at hand). */
export function customerSystemPrompt(db: Db, ctx: ChatContext | undefined): string {
  return buildAssistantPrompt({ db, settings: DEFAULT_ASSISTANT, ctx })
}

export function adminSystemPrompt(db: Db): string {
  const jobs = db.generations.list()
  const ok = jobs.filter((j) => j.status === 'succeeded').length
  const bad = jobs.filter((j) => j.status === 'failed').length
  return [
    'تو دستیار هوشمند پنل مدیریت یاپراک هستی و به مدیر فروش فارسی، دقیق و خلاصه پاسخ می‌دهی.',
    'فقط بر اساس داده‌های زیر پاسخ بده و اگر داده‌ای نداری، صادقانه بگو ندارم. عدد یا مشتری از خودت نساز.',
    `آمار ساخت تصویر: کل ${jobs.length}، موفق ${ok}، ناموفق ${bad}.`,
    `تعداد مشتریان ثبت‌نام‌شده: ${db.customers.size}.`,
    'کاتالوگ:',
    catalogDigest(db),
  ].join('\n')
}
