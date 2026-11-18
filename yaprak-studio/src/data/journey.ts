import type { ChatMessage, ProjectSummary, SampleRoom } from '../types/journey'

export const mockSampleRooms: SampleRoom[] = [
  { id: 'sample-light', title: 'نشیمن روشن', subtitle: 'پنجرهٔ بزرگ، کف چوبی', image: '/images/start/room-light.jpg', size: { length: 6, width: 5 } },
  { id: 'sample-warm', title: 'پذیرایی گرم', subtitle: 'دیوار کرم، فرش پشمی', image: '/images/start/room-warm.jpg', size: { length: 5, width: 4 } },
  { id: 'sample-minimal', title: 'نشیمن مینیمال', subtitle: 'دیوار سفید، کف بتن', image: '/images/start/room-minimal.jpg', size: { length: 4, width: 3 } },
]

export const mockRecentProjects: ProjectSummary[] = [
  { id: 'prj-1', title: 'نشیمن آپارتمان ولنجک', statusLabel: 'در حال بررسی', statusTone: 'progress', progressPercent: 55, progressLabel: 'مرحلهٔ ۳ از ۴', image: '/images/room-upload.jpg', resumePath: '/recommendations' },
  { id: 'prj-2', title: 'اتاق پذیرایی', statusLabel: 'نتیجه آماده', statusTone: 'ready', progressPercent: 60, progressLabel: '۳ نسخه • ۳ روز پیش', image: '/images/sample-warm.jpg', resumePath: '/result' },
]

export const initialChat: ChatMessage[] = [
  { id: 'm1', role: 'assistant', time: '', text: 'پیش‌نمایش شما آماده است. دربارهٔ مبل، رنگ و پارچه هر چه می‌خواهید بپرسید؛ برای دیدن مدل یا پارچهٔ دیگر هم نسخهٔ تازه بسازید.' },
]
