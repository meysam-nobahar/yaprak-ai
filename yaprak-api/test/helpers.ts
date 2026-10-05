import sharp from 'sharp'
import { loadConfig } from '../src/config'
import type { Config } from '../src/config'
import { createDb } from '../src/db/store'
import { MockProvider } from '../src/generation/providers/mock'
import type { ImageProvider } from '../src/generation/providers/types'
import { buildApp } from '../src/server'
import { createMemoryStorage } from '../src/storage'

export const ADMIN_EMAIL = 'admin@test.ir'
export const ADMIN_PASSWORD = 'test-password-123'

export function testConfig(over: Record<string, string> = {}): Config {
  return loadConfig({
    NODE_ENV: 'test', ADMIN_EMAIL, ADMIN_PASSWORD, JWT_SECRET: 'j'.repeat(40), ASSETS_DIR: '../yaprak-studio/public',
    GENERATION_CONCURRENCY: '2', GENERATION_MAX_ATTEMPTS: '2', MOCK_DELAY_MS: '0', ...over,
  } as NodeJS.ProcessEnv)
}

export async function makeApp(opts: { provider?: ImageProvider; config?: Record<string, string> } = {}) {
  const config = testConfig(opts.config)
  const db = await createDb()
  const storage = createMemoryStorage()
  const provider = opts.provider ?? new MockProvider(0)
  const { app, jobs } = await buildApp({ config, db, storage, provider, backoffScale: 0.001 })
  return { app, jobs, db, storage, config }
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
