import path from 'node:path'
import { loadConfig } from './config'
import { createDb } from './db/store'
import { buildApp } from './server'
import { createLocalStorage } from './storage'

const config = loadConfig()
const db = await createDb(path.join(config.dataDir, 'db.json'))
const storage = createLocalStorage(config.dataDir)

const { app, jobs } = await buildApp({ config, db, storage, logger: config.NODE_ENV !== 'test' })

if (config.generatedAdminPassword) {
  app.log.warn({ email: config.ADMIN_EMAIL, password: config.ADMIN_PASSWORD }, 'ADMIN_PASSWORD not set: generated a one-time password for this run (development only)')
}
app.log.info({ provider: config.provider }, 'providers are chosen from the admin settings (environment values are the defaults)')

const shutdown = async () => {
  await app.close()
  await jobs.idle()
  await db.flush()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

await app.listen({ host: config.HOST, port: config.PORT })
