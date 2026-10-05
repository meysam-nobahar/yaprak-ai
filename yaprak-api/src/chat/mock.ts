import type { ChatProvider, ChatRequest } from './types'

/** Offline assistant: short rule-based Persian answers so the chat never looks broken. */
export class MockChat implements ChatProvider {
  readonly name = 'mock'
  readonly model = 'rules'

  async *stream(req: ChatRequest): AsyncGenerator<string> {
    const text = [...req.messages].reverse().find((m) => m.role === 'user')?.content ?? ''
    let answer = 'متوجه شدم. اگر بخواهید می‌توانم پارچه یا مدل دیگری را پیشنهاد بدهم؛ از دکمه‌ی «ویرایش» هم می‌توانید نسخه‌ی جدید بسازید.'
    if (/لک|حیوان|گربه|سگ|بچه|کودک/.test(text)) answer = 'برای خانه‌ای با حیوان خانگی یا کودک، پارچه‌های ضدلک و بافت‌دار مثل کتان ضدلک مناسب‌ترند. از «ویرایش» می‌توانید پارچه را عوض کنید.'
    else if (/مشاور|طراح|تماس/.test(text)) answer = 'درخواست شما برای مشاوره ثبت می‌شود؛ همکاران یاپراک به‌زودی تماس می‌گیرند.'
    else if (/رنگ|پارچه/.test(text)) answer = 'برای فضای روشن، رنگ‌های گرم و خنثی مثل کرم یا کتان بستانی آرامش می‌دهند؛ برای فضای تیره، سبز زیتونی یا سفالی گرم‌تر است.'
    for (const word of answer.split(/(\s+)/)) {
      yield word
      await new Promise((r) => setTimeout(r, 12))
    }
  }
}
