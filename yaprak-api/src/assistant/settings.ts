import { z } from 'zod'

export const PERSONA_PRESETS = {
  friendly: {
    label: 'دوستانه و صمیمی',
    text: 'لحن گرم، صمیمی و محترمانه داری؛ مثل یک مشاور مهربان که مشتری را راحت می‌کند. از «شما» استفاده کن و خشک و اداری حرف نزن.',
  },
  professional: {
    label: 'رسمی و حرفه‌ای',
    text: 'لحن رسمی، مؤدب و دقیق داری؛ مثل یک مشاور فروش حرفه‌ای. جمله‌ها روشن و مرتب باشند و از شوخی و عامیانه‌گویی پرهیز کن.',
  },
  expert: {
    label: 'مشاور خبره',
    text: 'مثل یک طراح داخلی باتجربه حرف بزن: دلیل هر پیشنهاد را کوتاه توضیح بده (نور، رنگ، دوام پارچه، اندازهٔ فضا) و مشتری را در تصمیم‌گیری راهنمایی کن.',
  },
  concise: {
    label: 'کوتاه و مختصر',
    text: 'خیلی کوتاه و مستقیم جواب بده؛ بدون مقدمه و تعارف زیاد، فقط چیزی که مشتری لازم دارد.',
  },
} as const

export type PersonaPreset = keyof typeof PERSONA_PRESETS | 'custom'

export interface AssistantSettings {
  enabled: boolean
  name: string
  preset: PersonaPreset
  customPersona: string
  replyLength: 'short' | 'medium' | 'detailed'
  emoji: boolean
  extraInstructions: string
  forbidden: string[]
  knowledge: string
  faq: { q: string; a: string }[]
  greeting: string
  quickReplies: string[]
  cannedReplies: string[]
  handoffKeywords: string[]
  handoffAiRules: string
  handoffMessage: string
  handoffOffHoursMessage: string
  handoffOfferButton: boolean
  handoffPauseAi: boolean
  hoursEnabled: boolean
  hoursFrom: string
  hoursTo: string
  /** Days the team answers, 0 = Saturday ... 6 = Friday. */
  hoursDays: number[]
  memoryEnabled: boolean
  memoryWindow: number
  memoryAutoSummarize: boolean
  memoryMaxFacts: number
}

export const DEFAULT_ASSISTANT: AssistantSettings = {
  enabled: true,
  name: 'دستیار یاپراک',
  preset: 'friendly',
  customPersona: '',
  replyLength: 'short',
  emoji: false,
  extraInstructions: '',
  forbidden: [
    'اعلام قیمت نهایی، پیشنهاد قیمت یا تخفیف',
    'قول دادن زمان تحویل یا موجودی',
    'مقایسه با برندهای دیگر یا نظر دادن دربارهٔ رقبا',
    'درخواست اطلاعات بانکی یا پرداخت از مشتری',
  ],
  knowledge: '',
  faq: [],
  greeting: 'سلام! من دستیار یاپراک هستم. دربارهٔ مبل، پارچه و چیدمان هر سؤالی دارید بپرسید.',
  quickReplies: ['پارچهٔ ضدلک پیشنهاد بده', 'کدام رنگ برای اتاق من بهتر است؟', 'گفتگو با کارشناس'],
  cannedReplies: [
    'سلام، وقتتان بخیر. برای بررسی دقیق‌تر یک لحظه صبر کنید.',
    'ممنون از صبر شما. همکاران ما برای قیمت و زمان تحویل با شما تماس می‌گیرند.',
    'اگر عکس دیگری از اتاق دارید بفرستید تا پیش‌نمایش دقیق‌تری بسازیم.',
  ],
  handoffKeywords: ['کارشناس', 'مشاور', 'طراح', 'اپراتور', 'انسان', 'تماس', 'شکایت', 'ناراضی', 'پیگیری سفارش', 'مرجوع', 'ضمانت', 'قرارداد'],
  handoffAiRules:
    'قیمت نهایی یا پیشنهاد قیمت، ثبت یا پیگیری سفارش، شکایت و نارضایتی، درخواست تماس یا مشاورهٔ حضوری، و هر سؤالی که پاسخش در اطلاعات بالا نیست.',
  handoffMessage: 'درخواست شما برای کارشناسان یاپراک ثبت شد. به‌زودی در همین گفتگو یا با تماس تلفنی پاسخ می‌دهند.',
  handoffOffHoursMessage: 'درخواست شما ثبت شد. کارشناسان ما در ساعت کاری پاسخ می‌دهند و در اولین فرصت به شما خبر می‌دهیم.',
  handoffOfferButton: true,
  handoffPauseAi: true,
  hoursEnabled: false,
  hoursFrom: '09:00',
  hoursTo: '18:00',
  hoursDays: [0, 1, 2, 3, 4],
  memoryEnabled: true,
  memoryWindow: 16,
  memoryAutoSummarize: true,
  memoryMaxFacts: 12,
}

const line = (max: number) => z.string().trim().min(1).max(max)
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'ساعت را به شکل ۰۹:۰۰ وارد کنید.')

/** What the admin may change; every field is optional. */
export const AssistantPatchSchema = z
  .object({
    enabled: z.boolean(),
    name: line(40),
    preset: z.enum(['friendly', 'professional', 'expert', 'concise', 'custom']),
    customPersona: z.string().trim().max(1200),
    replyLength: z.enum(['short', 'medium', 'detailed']),
    emoji: z.boolean(),
    extraInstructions: z.string().trim().max(3000),
    forbidden: z.array(line(200)).max(25),
    knowledge: z.string().trim().max(6000),
    faq: z.array(z.object({ q: line(200), a: line(800) })).max(30),
    greeting: line(300),
    quickReplies: z.array(line(60)).max(6),
    cannedReplies: z.array(line(400)).max(20),
    handoffKeywords: z.array(line(40)).max(40),
    handoffAiRules: z.string().trim().max(1200),
    handoffMessage: line(400),
    handoffOffHoursMessage: line(400),
    handoffOfferButton: z.boolean(),
    handoffPauseAi: z.boolean(),
    hoursEnabled: z.boolean(),
    hoursFrom: time,
    hoursTo: time,
    hoursDays: z.array(z.number().int().min(0).max(6)).max(7),
    memoryEnabled: z.boolean(),
    memoryWindow: z.number().int().min(4).max(40),
    memoryAutoSummarize: z.boolean(),
    memoryMaxFacts: z.number().int().min(3).max(30),
  })
  .partial()

export type AssistantPatch = z.infer<typeof AssistantPatchSchema>
