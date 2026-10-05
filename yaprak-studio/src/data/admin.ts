import type {
  ActivityItem, AdminConversation, AdminNotification, AdminProject, AssistantSettings, CrmCustomer, TeamMember,
} from '@/types/admin'
import type { AdminAiSuggestion } from '@/types/models'
import { ago } from '@/utils/time'

export const adminUsers: TeamMember[] = [
  { id: 'adm-1', name: 'نیلوفر شمس', email: 'niloofar@yaprak.ir', role: 'manager', active: true },
  { id: 'adm-2', name: 'رضا کاظمی', email: 'reza@yaprak.ir', role: 'support', active: true },
  { id: 'adm-3', name: 'مریم فلاحی', email: 'maryam@yaprak.ir', role: 'support', active: true },
  { id: 'adm-4', name: 'علی نیک‌نام', email: 'ali@yaprak.ir', role: 'admin', active: false },
]

export const crmCustomers: CrmCustomer[] = [
  {
    id: 'cus-1', name: 'مهدی کریمی', phone: '09121112222', stage: 'new', ownerId: undefined, tags: ['اینستاگرام'],
    product: 'لوما', fabric: { name: 'کرم مدرن', hex: '#E4D9BE' }, badge: { label: 'از اینستاگرام', tone: 'amber' },
    lastActivityAt: ago(20), images: ['/images/sample-light.jpg'], source: 'اینستاگرام',
    notes: [],
  },
  {
    id: 'cus-2', name: 'پویا صادقی', phone: '09107778899', stage: 'new', ownerId: 'adm-2', tags: ['مشاوره'],
    product: 'آرکو', fabric: { name: 'زیتونی', hex: '#6B7A3A' }, badge: { label: 'درخواست مشاوره', tone: 'blue' },
    lastActivityAt: ago(10), images: ['/images/sample-warm.jpg', '/images/sample-minimal.jpg'], source: 'سایت',
    notes: [{ id: 'n-1', author: 'رضا کاظمی', text: 'برای فردا ساعت ۱۱ تماس گرفته شود.', at: ago(55) }],
  },
  {
    id: 'cus-3', name: 'نگار رضایی', phone: '09198764732', stage: 'interested', ownerId: 'adm-3', tags: ['حیوان خانگی'],
    product: 'لوما', fabric: { name: 'رز خاکی', hex: '#C9958B' }, badge: { label: 'مقایسه‌ی پارچه', tone: 'blue' },
    lastActivityAt: ago(60 * 26), images: ['/images/sample-warm.jpg'], source: 'سایت',
    notes: [],
  },
  {
    id: 'cus-4', name: 'سارا احمدی', phone: '09123366789', stage: 'consultation', ownerId: 'adm-1', tags: ['گربه دارد', 'فوری', 'ولنجک'],
    product: 'میلانو', fabric: { name: 'کتان پسته‌ای', hex: '#B9B58B' }, badge: { label: 'داغ', tone: 'red' },
    lastActivityAt: ago(20), images: ['/images/room-upload.jpg', '/images/sample-warm.jpg', '/images/sample-light.jpg'], source: 'سایت',
    notes: [{ id: 'n-2', author: 'نیلوفر شمس', text: 'به ظرفیت آسانسور حساس است؛ ابعاد تحویل را تأیید کنیم.', at: ago(95) }],
  },
  {
    id: 'cus-5', name: 'امیر حسینی', phone: '09351234567', stage: 'quotation', ownerId: 'adm-1', tags: ['فوری'],
    product: 'آرکو', fabric: { name: 'آبی نفتی', hex: '#2F4A5A' }, badge: { label: 'داغ', tone: 'red' },
    lastActivityAt: ago(60 * 5), images: ['/images/sample-minimal.jpg'], source: 'مشاور',
    notes: [],
  },
  {
    id: 'cus-6', name: 'الهه موسوی', phone: '09012223344', stage: 'purchase', ownerId: 'adm-2', tags: ['تحویل'],
    product: 'نوا', fabric: { name: 'زغالی', hex: '#34363A' }, badge: { label: 'در انتظار تحویل', tone: 'gray' },
    lastActivityAt: ago(60 * 24 * 2), images: ['/images/sample-light.jpg'], source: 'سایت',
    notes: [],
  },
]

export const adminConversations: AdminConversation[] = [
  {
    id: 'con-1', customerId: 'cus-4', customerName: 'سارا احمدی', status: 'handoff_suggested', assignedAdminId: 'adm-1',
    unread: 2, updatedAt: ago(8), internalNotes: 'مشتری به پارچه‌ی ضد خراش حساس است.',
    suggestedReplies: [
      'سلام سارا خانم، پارچه‌ی YF-203 برای گربه مناسب‌تر است. اگر بخواهید نسخه‌اش را در اتاق شما می‌سازم.',
      'ابعاد کابین آسانسور را تأیید کردم؛ مبل میلانو بدون مشکل وارد می‌شود.',
    ],
    messages: [
      { id: 'm1', sender: 'customer', text: 'سلام، گربه دارم. این پارچه خط‌خطی نمی‌شود؟', at: ago(40) },
      { id: 'm2', sender: 'ai', text: 'کتان پیشنهادی برای خراش حساسیت کمتر دارد و بافت مقاوم است. پارچه‌ی ضد لک YF-203 هم گزینه‌ی خوبی است.', at: ago(39) },
      { id: 'm3', sender: 'customer', text: 'آسانسور ما کوچک است، مبل رد می‌شود؟', at: ago(12) },
      { id: 'm4', sender: 'customer', text: 'می‌خواهم با یک مشاور صحبت کنم.', at: ago(8) },
    ],
  },
  {
    id: 'con-2', customerId: 'cus-2', customerName: 'پویا صادقی', status: 'ai_active', assignedAdminId: undefined,
    unread: 0, updatedAt: ago(30), internalNotes: '',
    suggestedReplies: ['سلام پویا آقا، مدل آرکو در سه رنگ زیتونی موجود است. کدام را ترجیح می‌دهید؟'],
    messages: [
      { id: 'm1', sender: 'customer', text: 'آرکو با پارچه‌ی زیتونی موجود است؟', at: ago(34) },
      { id: 'm2', sender: 'ai', text: 'بله، آرکو با پارچه‌ی زیتونی YF-306 موجود است. می‌خواهید روی عکس اتاقتان ببینید؟', at: ago(33) },
    ],
  },
  {
    id: 'con-3', customerId: 'cus-5', customerName: 'امیر حسینی', status: 'human_assigned', assignedAdminId: 'adm-1',
    unread: 1, updatedAt: ago(60 * 3), internalNotes: 'قیمت نهایی تا فردا ارسال شود.',
    suggestedReplies: ['پیشنهاد قیمت آرکو با پارچه‌ی آبی نفتی آماده است؛ برایتان ارسال می‌کنم.'],
    messages: [
      { id: 'm1', sender: 'customer', text: 'قیمت نهایی آرکو آبی نفتی چقدر می‌شود؟', at: ago(200) },
      { id: 'm2', sender: 'admin', text: 'سلام آقای حسینی، تا فردا پیشنهاد دقیق را برایتان می‌فرستم.', at: ago(190) },
      { id: 'm3', sender: 'customer', text: 'ممنون، منتظرم.', at: ago(180) },
    ],
  },
  {
    id: 'con-4', customerId: 'cus-6', customerName: 'الهه موسوی', status: 'closed', assignedAdminId: 'adm-2',
    unread: 0, updatedAt: ago(60 * 48), internalNotes: 'تحویل انجام شد.',
    suggestedReplies: [],
    messages: [
      { id: 'm1', sender: 'customer', text: 'مبل رسید، خیلی ممنون!', at: ago(60 * 49) },
      { id: 'm2', sender: 'admin', text: 'خوشحالیم که پسندیدید. اگر مشکلی بود در خدمتیم.', at: ago(60 * 48) },
    ],
  },
]

export const adminProjects: AdminProject[] = [
  { id: 'prj-a1', customerId: 'cus-4', customerName: 'سارا احمدی', title: 'نشیمن آپارتمان ولنجک', roomType: 'اتاق نشیمن', status: 'in-progress', productName: 'میلانو', fabricName: 'کتان پسته‌ای', fabricHex: '#B9B58B', versions: 2, image: '/images/room-studio.jpg', updatedAt: ago(20) },
  { id: 'prj-a2', customerId: 'cus-2', customerName: 'پویا صادقی', title: 'پذیرایی خانه‌ی باغ', roomType: 'پذیرایی', status: 'draft', productName: 'آرکو', fabricName: 'زیتونی', fabricHex: '#6B7A3A', versions: 0, image: '/images/sample-warm.jpg', updatedAt: ago(10) },
  { id: 'prj-a3', customerId: 'cus-3', customerName: 'نگار رضایی', title: 'نشیمن خانواده', roomType: 'اتاق نشیمن', status: 'in-progress', productName: 'لوما', fabricName: 'رز خاکی', fabricHex: '#C9958B', versions: 3, image: '/images/sample-light.jpg', updatedAt: ago(60 * 26) },
  { id: 'prj-a4', customerId: 'cus-5', customerName: 'امیر حسینی', title: 'دفتر کار شخصی', roomType: 'دفتر کار', status: 'completed', productName: 'آرکو', fabricName: 'آبی نفتی', fabricHex: '#2F4A5A', versions: 4, image: '/images/sample-minimal.jpg', updatedAt: ago(60 * 5) },
  { id: 'prj-a5', customerId: 'cus-6', customerName: 'الهه موسوی', title: 'اتاق پذیرایی', roomType: 'پذیرایی', status: 'completed', productName: 'نوا', fabricName: 'زغالی', fabricHex: '#34363A', versions: 3, image: '/images/room-upload.jpg', updatedAt: ago(60 * 48) },
  { id: 'prj-a6', customerId: 'cus-1', customerName: 'مهدی کریمی', title: 'نشیمن مینیمال', roomType: 'اتاق نشیمن', status: 'archived', productName: 'لوما', fabricName: 'کرم مدرن', fabricHex: '#E4D9BE', versions: 1, image: '/images/sample-minimal.jpg', updatedAt: ago(60 * 24 * 9) },
]

export const adminNotifications: AdminNotification[] = [
  { id: 'nt-1', title: 'درخواست مشاوره‌ی جدید', body: 'پویا صادقی مشاوره با طراح خواست.', at: ago(10), read: false, href: '/admin/customers' },
  { id: 'nt-2', title: 'گفتگو نیاز به پاسخ انسانی دارد', body: 'دستیار پیشنهاد تحویل گفتگوی سارا احمدی را داده است.', at: ago(8), read: false, href: '/admin/conversations' },
  { id: 'nt-3', title: 'پیش‌نمایش آماده شد', body: 'نسخه‌ی ۲ پروژه‌ی ولنجک ساخته شد.', at: ago(60 * 2), read: true, href: '/admin/projects' },
]

export const activities: ActivityItem[] = [
  { id: 'a1', text: 'مهدی کریمی از اینستاگرام وارد شد.', at: ago(20), kind: 'customer' },
  { id: 'a2', text: 'سارا احمدی نسخه‌ی ۲ پروژه‌ی ولنجک را ساخت.', at: ago(25), kind: 'project' },
  { id: 'a3', text: 'پویا صادقی درخواست مشاوره داد.', at: ago(10), kind: 'conversation' },
  { id: 'a4', text: 'سفارش الهه موسوی تحویل شد.', at: ago(60 * 48), kind: 'order' },
  { id: 'a5', text: 'نگار رضایی دو پارچه را مقایسه کرد.', at: ago(60 * 26), kind: 'project' },
]

export const aiSuggestions: AdminAiSuggestion[] = [
  { id: 'sg-1', type: 'hotlead', title: 'سارا احمدی آماده‌ی خرید است', description: 'سه بار نسخه ساخته و درباره‌ی تحویل پرسیده. پیشنهاد می‌شود امروز تماس بگیرید.', actionText: 'باز کردن مشتری', targetId: 'cus-4', confidence: 0.91, createdAt: new Date() },
  { id: 'sg-2', type: 'conversation_draft', title: 'پیش‌نویس پاسخ برای نگار رضایی', description: 'درباره‌ی پارچه‌ی ضد خراش برای حیوان خانگی پیش‌نویس آماده است.', actionText: 'مشاهده‌ی پیش‌نویس', targetId: 'con-2', confidence: 0.78, createdAt: new Date() },
  { id: 'sg-3', type: 'customer_outreach', title: 'مهدی کریمی هنوز پروژه‌اش را کامل نکرده', description: 'سه روز است عکس اتاق را آپلود کرده. یک پیام یادآوری مناسب است.', actionText: 'ارسال پیش‌نویس', targetId: 'cus-1', confidence: 0.66, createdAt: new Date() },
  { id: 'sg-4', type: 'analytics', title: 'پارچه‌ی سبز زیتونی محبوب‌ترین است', description: 'در هفته‌ی گذشته ۳۸٪ پروژه‌ها آن را انتخاب کرده‌اند.', confidence: 0.84, createdAt: new Date() },
]

export const defaultAssistantSettings: AssistantSettings = { tone: 'friendly', draftsOnly: true, dailyLimit: 200, suggestHandoff: true }
