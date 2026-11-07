/** Failure codes in plain Persian (the same kinds the server maps OpenRouter errors to). */
export const FAIL_LABEL: Record<string, string> = {
  AUTH: 'کلید نامعتبر',
  QUOTA: 'اعتبار تمام شده',
  MODERATION: 'رد شده توسط فیلتر محتوا',
  RATE_LIMIT: 'سقف تعداد درخواست',
  TIMEOUT: 'زمان تمام شد',
  UNAVAILABLE: 'OpenRouter یا مدل پاسخ نداد',
  ROUTE: 'مسیر اینترنت به OpenRouter قطع یا فیلتر بود (رله را بررسی کنید)',
  RELAY: 'رله کلید را نپذیرفت (کلید رله در پنل و کلادفلر یکی نیست)',
  SAFETY_BLOCKED: 'رد شده توسط فیلتر محتوا',
  INVALID_REQUEST: 'درخواست نامعتبر',
  NO_IMAGE: 'مدل تصویری برنگرداند',
  BAD_REQUEST: 'درخواست نامعتبر',
  NO_OUTPUT: 'مدل تصویری برنگرداند',
  UNKNOWN: 'نامشخص',
}
