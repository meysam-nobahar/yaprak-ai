import { createOpenWaClient } from './client'
import { Gateway } from './gateway'

const apiUrl = process.env.API_URL
const key = process.env.GATEWAY_KEY
if (!apiUrl || !key) {
  console.error('API_URL و GATEWAY_KEY لازم است (کلید را در پنل: تنظیمات ← واتس‌اپ بسازید).')
  process.exit(1)
}

const client = await createOpenWaClient({ sessionId: process.env.SESSION_ID ?? 'yaprak', sessionDir: process.env.SESSION_DIR ?? './session', chromePath: process.env.CHROME_PATH })
const gateway = new Gateway({ apiUrl, key, client })

process.on('SIGTERM', () => gateway.stop())
process.on('SIGINT', () => gateway.stop())
await gateway.run()
