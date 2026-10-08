import type { BulkResult, SmsProvider } from './types'

export interface MockMessage {
  mobile: string
  text: string
  otp: boolean
}

/** Delivers nothing. Used until sms.ir is configured, and in tests (read `outbox`). */
export class MockSms implements SmsProvider {
  readonly name = 'mock' as const
  readonly outbox: MockMessage[] = []

  constructor(private readonly echo = false) {}

  async sendOtp(mobile: string, code: string): Promise<{ messageId?: number }> {
    this.outbox.push({ mobile, text: code, otp: true })
    // visible in the server log only while no real SMS service is set up
    if (this.echo) console.info(`[sms-mock] verification code for ${mobile}: ${code}`)
    return {}
  }

  async sendBulk(mobiles: string[], text: string): Promise<BulkResult> {
    for (const mobile of mobiles) this.outbox.push({ mobile, text, otp: false })
    if (this.echo) console.info(`[sms-mock] bulk message to ${mobiles.length} numbers: ${text.slice(0, 60)}`)
    return { messageIds: mobiles.map((_, i) => i + 1), cost: 0 }
  }

  async credit(): Promise<number> {
    return 0
  }
}
