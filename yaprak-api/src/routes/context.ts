import type { FastifyRequest } from 'fastify'
import type { ChatProvider } from '../chat/types'
import type { SettingsService } from '../settings'
import type { Config } from '../config'
import type { ScenePiece } from '../generation/scene'
import type { GenerationJob } from '../contracts'
import type { Db } from '../db/store'
import type { JobService } from '../generation/service'
import { badRequest } from '../lib/errors'
import type { ConversationService } from '../assistant/service'
import type { MessagingService } from '../messaging/service'
import type { OtpService } from '../sms/otp'
import type { SmsProvider } from '../sms/types'
import type { Storage } from '../storage'
import type { WhatsAppService } from '../whatsapp/service'
import type { AdminBotService } from '../adminbot/service'

export interface Ctx {
  config: Config
  db: Db
  storage: Storage
  jobs: JobService
  chat: ChatProvider
  settings: SettingsService
  sms: SmsProvider
  otp: OtpService
  conversations: ConversationService
  messaging: MessagingService
  whatsapp: WhatsAppService
  adminBots: AdminBotService
}

const CLIENT_ID = /^[A-Za-z0-9-]{8,64}$/

/** Customers are anonymous: the app sends a random per-browser id that scopes uploads, jobs and limits. */
export function clientIdOf(req: FastifyRequest): string {
  const raw = req.headers['x-client-id']
  const id = Array.isArray(raw) ? raw[0] : raw
  if (!id || !CLIENT_ID.test(id)) throw badRequest('CLIENT_ID_REQUIRED', 'شناسه‌ی مرورگر ارسال نشده است.')
  return id
}

/** What the customer app may see of a job (no client id, no internal snapshot details). */
export function publicJob(job: GenerationJob) {
  // attemptErrors and error.detail are technical text for the team; the customer gets the code and a plain message
  const { clientId: _c, customerId: _u, idempotencyKey: _i, attemptErrors: _a, snapshot, scene, ...rest } = job
  const error = rest.error ? { code: rest.error.code, message: rest.error.message } : null
  const out = { ...rest, error, product: { id: snapshot.product.id, name: snapshot.product.name }, fabric: { id: snapshot.fabric.id, name: snapshot.fabric.name, hex: snapshot.fabric.hex } }
  if (!scene) return out
  // the pieces in the picture after this step, so the page can offer the next one (photos and guidance stay here)
  const view = (p: ScenePiece) => ({ product: { id: p.product.id, name: p.product.name }, fabric: p.fabric ? { id: p.fabric.id, name: p.fabric.name, hex: p.fabric.hex } : null, mirror: p.mirror })
  return { ...out, scene: { action: scene.action, parentJobId: scene.parentJobId ?? null, pieces: scene.pieces.map(view), target: scene.target ? view(scene.target) : null } }
}
