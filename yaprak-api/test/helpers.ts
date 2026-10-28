import sharp from 'sharp'
import { loadConfig } from '../src/config'
import type { Config } from '../src/config'
import { createDb } from '../src/db/store'
import { MockProvider } from '../src/generation/providers/mock'
import type { ChatProvider } from '../src/chat/types'
import type { ImageProvider } from '../src/generation/providers/types'
import { buildApp } from '../src/server'
import type { AppDeps } from '../src/server'
import type { AdapterFactory } from '../src/messaging/service'
import { normalizeMobile } from '../src/sms/mobile'
import { MockSms } from '../src/sms/mock'
import type { SmsProvider } from '../src/sms/types'
import { createMemoryStorage } from '../src/storage'

export const ADMIN_EMAIL = 'admin@test.ir'
export const ADMIN_PASSWORD = 'test-password-123'

export function testConfig(over: Record<string, string> = {}): Config {
  return loadConfig({
    NODE_ENV: 'test', ADMIN_EMAIL, ADMIN_PASSWORD, JWT_SECRET: 'j'.repeat(40), ASSETS_DIR: '../yaprak-studio/public',
    FREE_GENERATIONS: '1000', REQUIRE_COMPLETE_CATALOG: 'false', GENERATION_CONCURRENCY: '2', GENERATION_MAX_ATTEMPTS: '2', MOCK_DELAY_MS: '0', ...over,
  } as NodeJS.ProcessEnv)
}

export async function makeApp(opts: { provider?: ImageProvider; sms?: SmsProvider; chat?: ChatProvider; config?: Record<string, string>; messagingAdapter?: AdapterFactory; payFetch?: typeof fetch; adminBotApi?: AppDeps['adminBotApi']; adminBotLlm?: AppDeps['adminBotLlm'] } = {}) {
  const config = testConfig(opts.config)
  const db = await createDb()
  const storage = createMemoryStorage()
  const provider = opts.provider ?? new MockProvider(0)
  const sms = opts.sms ?? new MockSms()
  const { app, jobs, conversations, messaging, adminBots } = await buildApp({ config, db, storage, provider, sms, chat: opts.chat, backoffScale: 0.001, messagingAdapter: opts.messagingAdapter, payFetch: opts.payFetch, adminBotApi: opts.adminBotApi, adminBotLlm: opts.adminBotLlm })
  return { app, jobs, db, storage, config, sms, conversations, messaging, adminBots }
}

export async function roomJpeg(width = 900, height = 600): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: '#d8cfc0' } }).jpeg().toBuffer()
}

export function multipart(file: Buffer, filename = 'room.jpg', mime = 'image/jpeg') {
  const boundary = '----yaprak' + Math.random().toString(16).slice(2)
  const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`)
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`)
  return { payload: Buffer.concat([head, file, tail]), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } }
}

/** Walks the whole sign-up: requests a code, reads it from the fake SMS outbox, confirms it. */
export async function signUp(app: Awaited<ReturnType<typeof makeApp>>['app'], sms: MockSms, rawMobile = '09123456789', name = 'سارا', age = 25, headers: Record<string, string> = {}) {
  const mobile = normalizeMobile(rawMobile)!
  const req = await app.inject({ method: 'POST', url: '/api/auth/otp/request', payload: { intent: 'signup', acceptTerms: true, city: 'تهران', mobile: rawMobile, name, age }, headers })
  if (req.statusCode !== 200) throw new Error(`otp request failed: ${req.body}`)
  const code = sms.outbox.filter((m) => m.mobile === mobile && m.otp).at(-1)!.text
  const res = await app.inject({ method: 'POST', url: '/api/auth/otp/verify', payload: { mobile: rawMobile, code }, headers })
  return { res, code, token: res.json().token as string }
}
