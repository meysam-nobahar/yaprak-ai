import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { CHAT_MODELS } from '../openrouter/catalog'
import { notFound } from '../lib/errors'
import type { BotChannel } from './botapi'
import { ADMIN_BOT_CHANNELS, DEFAULT_ADMIN_MODEL } from './service'
import type { AdminBotService } from './service'
import { RELAY_WORKER } from './relay'

const Patch = z.object({
  enabled: z.boolean().optional(),
  token: z.string().max(200).optional(),
  relayUrl: z.string().max(300).optional(),
  relayKey: z.string().max(200).optional(),
  model: z.string().max(100).optional(),
})

/** The panel's page for the manager's assistant bot (owner only, see permissions.ts). */
export function registerAdminBot(admin: FastifyInstance, bots: AdminBotService) {
  const channel = (id: string): BotChannel => {
    if (!ADMIN_BOT_CHANNELS.includes(id as BotChannel)) throw notFound()
    return id as BotChannel
  }
  admin.get('/api/admin/assistant-bot', async () => ({
    bots: ADMIN_BOT_CHANNELS.map((id) => bots.view(id)),
    models: CHAT_MODELS,
    defaultModel: DEFAULT_ADMIN_MODEL,
    relayScript: RELAY_WORKER,
  }))
  admin.put<{ Params: { id: string } }>('/api/admin/assistant-bot/:id', async (req) => bots.update(channel(req.params.id), Patch.parse(req.body)))
  admin.post('/api/admin/assistant-bot/code', async (req) => bots.createCode(req.adminUser!))
  admin.delete<{ Params: { id: string } }>('/api/admin/assistant-bot/links/:id', async (req) => bots.unlink(req.params.id))
}
