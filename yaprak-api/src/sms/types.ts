export type SmsErrorCode = 'NOT_CONFIGURED' | 'AUTH' | 'CREDIT' | 'INVALID_NUMBER' | 'RATE_LIMIT' | 'TIMEOUT' | 'UNAVAILABLE' | 'UNKNOWN'

export class SmsError extends Error {
  constructor(
    public readonly code: SmsErrorCode,
    message: string
  ) {
    super(message)
  }
}

export interface BulkResult {
  messageIds: number[]
  packId?: number | string
  cost: number
}

export interface SmsProvider {
  readonly name: 'smsir' | 'mock'
  /** Sends a one-time code through the provider's approved verification template. */
  sendOtp(mobile: string, code: string): Promise<{ messageId?: number }>
  /** One text to many numbers; `sendAt` is a Unix timestamp in seconds for scheduled sending. */
  sendBulk(mobiles: string[], text: string, sendAt?: number): Promise<BulkResult>
  credit(): Promise<number>
}
