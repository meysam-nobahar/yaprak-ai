import { API_ENABLED, apiFetch } from '@/lib/api'

export interface ChannelView {
  id: 'bale'
  enabled: boolean
  hasToken: boolean
  /** False when a saved token cannot be decrypted (the server secret changed): enter it again. */
  tokenReadable: boolean
  tokenHint: string | null
  botUsername: string | null
  webhookUrl: string | null
  welcomeText: string
  consentText: string
  newsletterDefault: boolean
  autoSendResults: boolean
  modules: { results: boolean; newsletter: boolean }
  lastError: string | null
  /** True while nothing is really sent (development). */
  dryRun: boolean
  stats: { linked: number; newsletter: number; stopped: number; blocked: number }
}

export interface ChannelPatch {
  token?: string
  welcomeText?: string
  consentText?: string
  newsletterDefault?: boolean
  autoSendResults?: boolean
  modules?: Partial<ChannelView['modules']>
}

export interface IAdminMessagingService {
  load(): Promise<ChannelView | null>
  save(patch: ChannelPatch): Promise<ChannelView>
  connect(): Promise<ChannelView>
  disconnect(): Promise<ChannelView>
  test(chatId: string): Promise<void>
}

const http: IAdminMessagingService = {
  load: async () => (await apiFetch<{ channels: ChannelView[] }>('/api/admin/messaging')).channels[0] ?? null,
  save: (patch) => apiFetch<ChannelView>('/api/admin/messaging/bale', { method: 'PUT', json: patch }),
  connect: () => apiFetch<ChannelView>('/api/admin/messaging/bale/connect', { method: 'POST' }),
  disconnect: () => apiFetch<ChannelView>('/api/admin/messaging/bale/disconnect', { method: 'POST' }),
  test: (chatId) => apiFetch<unknown>('/api/admin/messaging/bale/test', { method: 'POST', json: { chatId } }).then(() => undefined),
}

const offline: IAdminMessagingService = {
  load: async () => null,
  save: async () => { throw new Error('سرور متصل نیست.') },
  connect: async () => { throw new Error('سرور متصل نیست.') },
  disconnect: async () => { throw new Error('سرور متصل نیست.') },
  test: async () => { throw new Error('سرور متصل نیست.') },
}

export const adminMessagingService: IAdminMessagingService = API_ENABLED ? http : offline
