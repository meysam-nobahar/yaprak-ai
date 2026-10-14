/** Customer-facing failure messages (Persian, no internals). The machine code stays on the job. */
export const FAILURE_MESSAGES: Record<string, string> = {
  RATE_LIMIT: 'در حال حاضر درخواست‌ها زیاد است. چند لحظه‌ی دیگر دوباره امتحان کنید.',
  TIMEOUT: 'ساخت تصویر بیش از حد طول کشید. دوباره امتحان کنید.',
  UNAVAILABLE: 'سرویس ساخت تصویر موقتاً در دسترس نیست. کمی بعد دوباره امتحان کنید.',
  SAFETY_BLOCKED: 'این عکس یا درخواست قابل پردازش نبود. عکس دیگری از اتاق امتحان کنید.',
  NO_IMAGE: 'این بار تصویری ساخته نشد. دوباره امتحان کنید یا عکس دیگری انتخاب کنید.',
  QUOTA: 'ظرفیت سرویس ساخت تصویر موقتاً تکمیل شده است. کمی بعد دوباره امتحان کنید یا با پشتیبانی تماس بگیرید.',
  AUTH: 'اتصال به سرویس ساخت تصویر برقرار نیست. لطفاً با پشتیبانی تماس بگیرید.',
  INVALID_REQUEST: 'درخواست ساخت تصویر معتبر نبود. صفحه را تازه کنید و دوباره امتحان کنید.',
  INVALID_OUTPUT: 'تصویر ساخته‌شده معتبر نبود. دوباره امتحان کنید.',
  OUTPUT_TOO_SMALL: 'تصویر ساخته‌شده کیفیت کافی نداشت. دوباره امتحان کنید.',
  MISSING_INPUT: 'یکی از تصاویر لازم پیدا نشد. عکس اتاق را دوباره بارگذاری کنید.',
  UNKNOWN: 'ساخت تصویر انجام نشد. لطفاً دوباره امتحان کنید.',
}

export const failureMessage = (code: string): string => FAILURE_MESSAGES[code] ?? FAILURE_MESSAGES.UNKNOWN
