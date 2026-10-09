import { API_ENABLED, apiFetch } from '@/lib/api'

export interface BotIdentity {
  id: string
  channel: 'bale'
  username: string | null
  status: 'active' | 'stopped' | 'blocked'
  newsletter: boolean
  linkedAt: string
}

export interface BotStatus {
  channels: { id: 'bale'; name: string; available: boolean; botUsername: string | null }[]
  identities: BotIdentity[]
  consentText: string
  newsletterAvailable: boolean
}

export interface BotLink {
  url: string
  expiresAt: string
  botUsername: string
}

export interface IMessagingService {
  status(): Promise<BotStatus>
  link(): Promise<BotLink>
  unlink(identityId: string): Promise<void>
  setNewsletter(identityId: string, enabled: boolean): Promise<void>
}

const EMPTY: BotStatus = { channels: [], identities: [], consentText: '', newsletterAvailable: false }

const http: IMessagingService = {
  status: () => apiFetch<BotStatus>('/api/messaging/status'),
  link: () => apiFetch<BotLink>('/api/messaging/link', { method: 'POST' }),
  unlink: (id) => apiFetch<unknown>(`/api/messaging/identities/${id}`, { method: 'DELETE' }).then(() => undefined),
  setNewsletter: (id, enabled) => apiFetch<unknown>(`/api/messaging/identities/${id}`, { method: 'PATCH', json: { newsletter: enabled } }).then(() => undefined),
}

/** Without a server there is no bot: nothing is offered. */
const offline: IMessagingService = {
  status: async () => EMPTY,
  link: async () => {
    throw new Error('ربات در حالت آفلاین در دسترس نیست.')
  },
  unlink: async () => undefined,
  setNewsletter: async () => undefined,
}

export const messagingService: IMessagingService = API_ENABLED ? http : offline
