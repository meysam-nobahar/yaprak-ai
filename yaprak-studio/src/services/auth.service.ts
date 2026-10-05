import type { TeamMember } from '@/types/admin'
import { adminUsers } from '@/data/admin'
import { API_ENABLED, adminToken, apiFetch, ApiError } from '@/lib/api'
import { delay } from './delay'

export interface IAuthService {
  login(email: string, password: string): Promise<TeamMember>
}

export class AuthError extends Error {}

const httpAuthService: IAuthService = {
  async login(email, password) {
    try {
      const res = await apiFetch<{ token: string; user: Omit<TeamMember, 'active'> }>('/api/auth/login', { method: 'POST', json: { email: email.trim(), password } })
      adminToken.set(res.token)
      return { ...res.user, active: true }
    } catch (e) {
      throw e instanceof ApiError && e.code !== 'NETWORK' ? new AuthError(e.message) : e
    }
  },
}

const mockAuthService: IAuthService = {
  async login(email, password) {
    await delay(null, 700)
    if (!email.includes('@') || password.length < 4) throw new AuthError('ایمیل یا رمز عبور درست نیست.')
    return adminUsers.find((u) => u.email === email.trim().toLowerCase()) ?? adminUsers[0]
  },
}

export const authService: IAuthService = API_ENABLED ? httpAuthService : mockAuthService
