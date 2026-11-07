import { delay } from './delay'

export interface IAssistantService {
  reply(userText: string): Promise<string>
}

export const assistantService: IAssistantService = {
  reply: (text) => {
    let answer = 'متوجه شدم. این درخواست را برای نسخهٔ بعدی در نظر می‌گیرم؛ اگر بخواهید می‌توانم با چند پارچهٔ دیگر هم مقایسه کنم.'
    if (/لک|ضد/.test(text)) answer = 'برای خانهٔ دارای حیوان خانگی بهتر است پارچه‌ای با بافت فشرده و رنگ میانه انتخاب شود. چند پارچهٔ مناسب را در نسخهٔ جدید نشانتان بدهم؟'
    else if (/مشاور|طراح/.test(text)) answer = 'درخواست شما برای مشاور ثبت می‌شود و همکاران یاپراک به‌زودی تماس می‌گیرند.'
    else if (/مقایسه/.test(text)) answer = 'دو نسخهٔ آخر را کنار هم می‌گذارم. تفاوت اصلی در رنگ پارچه و نور روی مبل است.'
    return delay(answer, 700)
  },
}
