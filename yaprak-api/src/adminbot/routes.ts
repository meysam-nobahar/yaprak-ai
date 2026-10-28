import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { BOT_MODELS } from './models'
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
  admin.get('/api/admin/assistant-bot', async (req) => ({
    notebook: bots.notebook(req.adminUser!.id),
    bots: ADMIN_BOT_CHANNELS.map((id) => bots.view(id)),
    models: BOT_MODELS,
    defaultModel: DEFAULT_ADMIN_MODEL,
    relayScript: RELAY_WORKER,
  }))
  admin.put<{ Params: { id: string } }>('/api/admin/assistant-bot/:id', async (req) => bots.update(channel(req.params.id), Patch.parse(req.body)))
  admin.post('/api/admin/assistant-bot/code', async (req) => bots.createCode(req.adminUser!))
  admin.delete<{ Params: { id: string } }>('/api/admin/assistant-bot/links/:id', async (req) => bots.unlink(req.params.id))
  admin.delete<{ Params: { id: string } }>('/api/admin/assistant-bot/memories/:id', async (req) => bots.removeMemory(req.adminUser!.id, req.params.id))
  admin.delete<{ Params: { id: string } }>('/api/admin/assistant-bot/reminders/:id', async (req) => bots.removeReminder(req.adminUser!.id, req.params.id))
  admin.put('/api/admin/assistant-bot/schedule', async (req) => bots.setSchedule(req.adminUser!.id, z.object({ briefTime: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/).nullable().optional(), alerts: z.boolean().optional() }).parse(req.body)))
}
