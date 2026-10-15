/** Failure codes in plain Persian (the same kinds the server maps OpenRouter errors to). */
export const FAIL_LABEL: Record<string, string> = {
  AUTH: 'کلید نامعتبر',
  QUOTA: 'اعتبار تمام شده',
  MODERATION: 'رد شده توسط فیلتر محتوا',
  RATE_LIMIT: 'سقف تعداد درخواست',
  TIMEOUT: 'زمان تمام شد',
  UNAVAILABLE: 'مدل در دسترس نبود',
  BAD_REQUEST: 'درخواست نامعتبر',
  NO_OUTPUT: 'مدل تصویری برنگرداند',
  UNKNOWN: 'نامشخص',
}
