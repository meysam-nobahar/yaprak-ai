import { delay } from './delay'

export interface IAssistantService {
  reply(userText: string): Promise<string>
}

export const assistantService: IAssistantService = {
  reply: (text) => {
    let answer = 'متوجه شدم. این درخواست را برای نسخه‌ی بعدی در نظر می‌گیرم؛ اگر بخواهید می‌توانم با چند پارچه‌ی دیگر هم مقایسه کنم.'
    if (/لک|ضد/.test(text)) answer = 'پارچه‌ی YF-203 ضد لک و مناسب خانه‌ی دارای حیوان خانگی است. نسخه‌ی آن را برایتان آماده کنم؟'
    else if (/مشاور|طراح/.test(text)) answer = 'درخواست شما برای مشاور ثبت می‌شود و همکاران یاپراک به‌زودی تماس می‌گیرند.'
    else if (/مقایسه/.test(text)) answer = 'دو نسخه‌ی آخر را کنار هم می‌گذارم. تفاوت اصلی در رنگ پارچه و نور روی مبل است.'
    return delay(answer, 700)
  },
}
