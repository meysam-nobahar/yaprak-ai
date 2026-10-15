import { randomUUID } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Db } from '../db/store'
import type { AuditEntry } from './types'

const KEEP = 5000

interface Rule {
  method: string
  match: RegExp
  text: string
}

/** Persian one-liners for what each change means. Anything not listed falls back to the method and path. */
const RULES: Rule[] = [
  { method: 'POST', match: /^\/api\/admin\/products$/, text: 'محصول تازه ساخت' },
  { method: 'PUT', match: /^\/api\/admin\/products\/[^/]+$/, text: 'محصول را ویرایش کرد' },
  { method: 'DELETE', match: /^\/api\/admin\/products\/[^/]+$/, text: 'محصول را بایگانی کرد' },
  { method: 'POST', match: /^\/api\/admin\/fabrics$/, text: 'پارچه‌ی تازه ساخت' },
  { method: 'PUT', match: /^\/api\/admin\/fabrics\/[^/]+$/, text: 'پارچه را ویرایش کرد' },
  { method: 'DELETE', match: /^\/api\/admin\/fabrics\/[^/]+$/, text: 'پارچه را حذف کرد' },
  { method: 'POST', match: /^\/api\/admin\/collections$/, text: 'کلکسیون تازه ساخت' },
  { method: 'PUT', match: /^\/api\/admin\/collections\/[^/]+$/, text: 'کلکسیون را ویرایش کرد' },
  { method: 'DELETE', match: /^\/api\/admin\/collections\/[^/]+$/, text: 'کلکسیون را حذف کرد' },
  { method: 'POST', match: /^\/api\/admin\/categories$/, text: 'دسته‌بندی تازه ساخت' },
  { method: 'PUT', match: /^\/api\/admin\/categories\/[^/]+$/, text: 'دسته‌بندی را ویرایش کرد' },
  { method: 'DELETE', match: /^\/api\/admin\/categories\/[^/]+$/, text: 'دسته‌بندی را حذف کرد' },
  { method: 'PUT', match: /^\/api\/admin\/settings$/, text: 'تنظیمات را تغییر داد' },
  { method: 'POST', match: /^\/api\/admin\/prompt\/history\/[^/]+\/restore$/, text: 'یک نسخه‌ی قدیمی پرامپت را بازگرداند' },
  { method: 'POST', match: /^\/api\/admin\/team$/, text: 'عضو تازه به تیم اضافه کرد' },
  { method: 'PATCH', match: /^\/api\/admin\/team\/[^/]+$/, text: 'نقش یا وضعیت یکی از اعضای تیم را تغییر داد' },
  { method: 'POST', match: /^\/api\/admin\/team\/[^/]+\/reset-password$/, text: 'رمز یکی از اعضای تیم را بازنشانی کرد' },
  { method: 'PATCH', match: /^\/api\/admin\/me$/, text: 'پروفایل خود را ویرایش کرد' },
  { method: 'POST', match: /^\/api\/admin\/me\/password$/, text: 'رمز خود را عوض کرد' },
  { method: 'POST', match: /^\/api\/admin\/me\/two-factor\/.+$/, text: 'تنظیم ورود دومرحله‌ای را تغییر داد' },
  { method: 'POST', match: /^\/api\/admin\/crm\/customers$/, text: 'مشتری تازه ثبت کرد' },
  { method: 'PATCH', match: /^\/api\/admin\/crm\/customers\/[^/]+$/, text: 'مشتری را ویرایش کرد (مرحله، مسئول یا برچسب)' },
  { method: 'POST', match: /^\/api\/admin\/crm\/customers\/[^/]+\/notes$/, text: 'یادداشتی برای مشتری نوشت' },
  { method: 'POST', match: /^\/api\/admin\/crm\/assign-unowned$/, text: 'مشتریان بدون مسئول را بین تیم تقسیم کرد' },
  { method: 'POST', match: /^\/api\/admin\/crm\/customers\/[^/]+\/previews$/, text: 'برای مشتری پیش‌نمایش ساخت' },
  { method: 'PATCH', match: /^\/api\/admin\/conversations\/[^/]+$/, text: 'گفتگو را تغییر داد (وضعیت یا مسئول)' },
  { method: 'POST', match: /^\/api\/admin\/conversations\/[^/]+\/messages$/, text: 'به مشتری پاسخ داد' },
  { method: 'POST', match: /^\/api\/admin\/conversations\/[^/]+\/notes$/, text: 'یادداشت داخلی گفتگو نوشت' },
  { method: 'POST', match: /^\/api\/admin\/quotes$/, text: 'پیش‌فاکتور نوشت' },
  { method: 'PATCH', match: /^\/api\/admin\/quotes\/[^/]+$/, text: 'پیش‌فاکتور را ویرایش کرد' },
  { method: 'POST', match: /^\/api\/admin\/quotes\/[^/]+\/status$/, text: 'وضعیت پیش‌فاکتور را عوض کرد' },
  { method: 'POST', match: /^\/api\/admin\/quotes\/[^/]+\/share$/, text: 'پیش‌فاکتور را برای مشتری فرستاد' },
  { method: 'POST', match: /^\/api\/admin\/quotes\/[^/]+\/duplicate$/, text: 'از پیش‌فاکتور کپی گرفت' },
  { method: 'POST', match: /^\/api\/admin\/quotes\/[^/]+\/payments$/, text: 'پرداخت پیش‌فاکتور را ثبت کرد' },
  { method: 'DELETE', match: /^\/api\/admin\/quotes\/[^/]+\/payments\/[^/]+$/, text: 'پرداخت پیش‌فاکتور را باطل کرد' },
  { method: 'DELETE', match: /^\/api\/admin\/quotes\/[^/]+$/, text: 'پیش‌نویس پیش‌فاکتور را حذف کرد' },
  { method: 'PUT', match: /^\/api\/admin\/quotes\/settings$/, text: 'تنظیمات برگه‌ی پیش‌فاکتور را تغییر داد' },
  { method: 'POST', match: /^\/api\/admin\/sms\/send$/, text: 'پیامک فرستاد' },
  { method: 'POST', match: /^\/api\/admin\/projects\/[^/]+\/archive$/, text: 'پروژه را بایگانی کرد' },
  { method: 'POST', match: /^\/api\/admin\/generations\/[^/]+\/rerun$/, text: 'ساخت تصویر را دوباره اجرا کرد' },
  { method: 'PUT', match: /^\/api\/admin\/assistant\/?.*$/, text: 'تنظیم دستیار را تغییر داد' },
  { method: 'PUT', match: /^\/api\/admin\/messaging.*$/, text: 'تنظیم ربات را تغییر داد' },
  { method: 'POST', match: /^\/api\/admin\/messaging.*$/, text: 'تنظیم ربات را تغییر داد' },
  { method: 'POST', match: /^\/api\/admin\/whatsapp\/send$/, text: 'پیام واتس‌اپ فرستاد' },
  { method: 'POST', match: /^\/api\/admin\/whatsapp\/send-preview$/, text: 'تصویر پیش‌نمایش را با واتس‌اپ فرستاد' },
  { method: 'PUT', match: /^\/api\/admin\/whatsapp\/settings$/, text: 'تنظیمات واتس‌اپ را تغییر داد' },
  { method: 'POST', match: /^\/api\/admin\/whatsapp\/key$/, text: 'کلید اتصال واتس‌اپ را عوض کرد' },
  { method: 'POST', match: /^\/api\/admin\/whatsapp\/[^/]+\/(cancel|retry)$/, text: 'پیام صف واتس‌اپ را لغو یا دوباره امتحان کرد' },
  { method: 'POST', match: /^\/api\/admin\/bookings.*$/, text: 'رزرو مشاوره را تغییر داد' },
  { method: 'PATCH', match: /^\/api\/admin\/bookings.*$/, text: 'رزرو مشاوره را تغییر داد' },
]

/** Routes that only mark things read or fetch a draft: logging them would bury the real changes. */
const QUIET = [/\/read$/, /\/suggest$/, /^\/api\/admin\/settings\/test$/, /^\/api\/admin\/sms\/test$/, /^\/api\/admin\/assistant\/(preview|prompt)$/, /^\/api\/admin\/prompt\/preview$/, /^\/api\/admin\/uploads$/, /\/room-photo$/]

export function describeChange(method: string, path: string): string {
  return RULES.find((r) => r.method === method && r.match.test(path))?.text ?? `${method} ${path}`
}

export const isQuiet = (path: string) => QUIET.some((q) => q.test(path))

/** Appends one entry, trimming the oldest so the log stays bounded. */
export function recordAudit(db: Db, entry: Omit<AuditEntry, 'id' | 'at'>) {
  db.auditLog.upsert({ id: `au-${randomUUID().slice(0, 10)}`, at: new Date().toISOString(), ...entry })
  if (db.auditLog.size > KEEP + 200) {
    for (const old of db.auditLog.list().sort((a, b) => a.at.localeCompare(b.at)).slice(0, db.auditLog.size - KEEP)) db.auditLog.remove(old.id)
  }
}

/** onResponse hook for the admin area: every change a signed-in team member makes is written down (who, what, result), no values. */
export function auditHook(db: Db) {
  return (req: FastifyRequest, reply: FastifyReply, done: () => void) => {
    const method = req.method
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS' || !req.adminUser) return done()
    const path = req.url.split('?')[0]!
    if (isQuiet(path)) return done()
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? Object.keys(req.body as object).slice(0, 12) : undefined
    try {
      recordAudit(db, {
        by: { id: req.adminUser.id, name: req.adminUser.name, role: req.adminUser.role },
        method: method as AuditEntry['method'],
        path,
        status: reply.statusCode,
        summary: describeChange(method, path),
        ...(body?.length ? { fields: body } : {}),
      })
    } catch {
      /* the log must never break a request */
    }
    done()
  }
}
