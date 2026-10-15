import { API_ENABLED, apiFetch } from '@/lib/api'
import type { TeamMember } from '@/types/admin'

export interface TeamAccount extends TeamMember {
  roleLabel: string
  createdAt: string | null
  twoFactor?: boolean
  mobileHint?: string | null
}

export interface NewMember {
  name: string
  email: string
  role: TeamMember['role']
}

export interface IAdminTeamService {
  list(): Promise<TeamAccount[]>
  create(input: NewMember): Promise<{ member: TeamAccount; tempPassword: string }>
  update(id: string, patch: Partial<Pick<TeamAccount, 'name' | 'role' | 'active'>>): Promise<TeamAccount>
  resetPassword(id: string): Promise<string>
  me(): Promise<TeamAccount>
  updateMe(patch: { name?: string; email?: string }): Promise<TeamAccount>
  changePassword(current: string, next: string): Promise<void>
  twoFactorStart(mobile: string): Promise<{ devCode?: string; resendSeconds: number }>
  twoFactorEnable(mobile: string, code: string): Promise<TeamAccount>
  twoFactorDisable(password: string): Promise<TeamAccount>
}

const http: IAdminTeamService = {
  list: () => apiFetch<TeamAccount[]>('/api/admin/team'),
  create: (input) => apiFetch('/api/admin/team', { method: 'POST', json: input }),
  update: (id, patch) => apiFetch<TeamAccount>(`/api/admin/team/${id}`, { method: 'PATCH', json: patch }),
  resetPassword: async (id) => (await apiFetch<{ tempPassword: string }>(`/api/admin/team/${id}/reset-password`, { method: 'POST' })).tempPassword,
  me: () => apiFetch<TeamAccount>('/api/admin/me'),
  updateMe: (patch) => apiFetch<TeamAccount>('/api/admin/me', { method: 'PATCH', json: patch }),
  changePassword: (current, next) => apiFetch<unknown>('/api/admin/me/password', { method: 'POST', json: { current, next } }).then(() => undefined),
  twoFactorStart: (mobile) => apiFetch('/api/admin/me/two-factor/start', { method: 'POST', json: { mobile } }),
  twoFactorEnable: (mobile, code) => apiFetch<TeamAccount>('/api/admin/me/two-factor/enable', { method: 'POST', json: { mobile, code } }),
  twoFactorDisable: (password) => apiFetch<TeamAccount>('/api/admin/me/two-factor/disable', { method: 'POST', json: { password } }),
}

const needsServer = () => Promise.reject(new Error('برای مدیریت تیم، برنامه باید به سرور وصل باشد.'))

const offline: IAdminTeamService = {
  list: () => Promise.resolve([]),
  create: needsServer,
  update: needsServer,
  resetPassword: needsServer,
  me: needsServer,
  updateMe: needsServer,
  changePassword: needsServer,
  twoFactorStart: needsServer,
  twoFactorEnable: needsServer,
  twoFactorDisable: needsServer,
}

export const adminTeamService: IAdminTeamService = API_ENABLED ? http : offline
