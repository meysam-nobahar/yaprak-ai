export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message)
  }
}

export const badRequest = (code: string, message: string) => new AppError(400, code, message)
export const unauthorized = (message = 'ابتدا وارد شوید.') => new AppError(401, 'UNAUTHORIZED', message)
export const notFound = (message = 'پیدا نشد.') => new AppError(404, 'NOT_FOUND', message)
export const conflict = (code: string, message: string) => new AppError(409, code, message)
/** The free allowance is used up: the app opens the sign-up form on this code. */
export const signupRequired = (message: string) => new AppError(401, 'SIGNUP_REQUIRED', message)
export const tooMany = (message: string) => new AppError(429, 'RATE_LIMITED', message)
export const forbidden = (message = 'دسترسی به این بخش برای شما مجاز نیست.') => new AppError(403, 'FORBIDDEN', message)
