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
export const tooMany = (message: string) => new AppError(429, 'RATE_LIMITED', message)
