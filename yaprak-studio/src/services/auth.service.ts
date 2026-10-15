import type { TeamMember } from '@/types/admin'
import { adminUsers } from '@/data/admin'
import { API_ENABLED, adminToken, apiFetch, ApiError } from '@/lib/api'
import { delay } from './delay'

/** Either signed in, or the password was right and a code sent by SMS is still needed (two-step sign-in). */
export type LoginResult =
  | { kind: 'done'; user: TeamMember }
  | { kind: 'code'; challenge: string; mobileHint: string; length: number; resendSeconds: number; devCode?: string }

export interface IAuthService {
  login(email: string, password: string): Promise<LoginResult>
  verify(challenge: string, code: string): Promise<TeamMember>
}

export class AuthError extends Error {}

type Signed = { token: string; user: Omit<TeamMember, 'active'> }
const asAuthError = (e: unknown) => (e instanceof ApiError && e.code !== 'NETWORK' ? new AuthError(e.message) : e)

const httpAuthService: IAuthService = {
  async login(email, password) {
    try {
      const res = await apiFetch<Signed | { twoFactor: true; challenge: string; mobileHint: string; length: number; resendSeconds: number; devCode?: string }>('/api/auth/login', { method: 'POST', json: { email: email.trim(), password } })
      if ('twoFactor' in res) return { kind: 'code', challenge: res.challenge, mobileHint: res.mobileHint, length: res.length, resendSeconds: res.resendSeconds, devCode: res.devCode }
      adminToken.set(res.token)
      return { kind: 'done', user: { ...res.user, active: true } }
    } catch (e) {
      throw asAuthError(e)
    }
  },
  async verify(challenge, code) {
    try {
      const res = await apiFetch<Signed>('/api/auth/login/verify', { method: 'POST', json: { challenge, code } })
      adminToken.set(res.token)
      return { ...res.user, active: true }
    } catch (e) {
      throw asAuthError(e)
    }
  },
}

const mockAuthService: IAuthService = {
  async login(email, password) {
    await delay(null, 700)
    if (!email.includes('@') || password.length < 4) throw new AuthError('ایمیل یا رمز عبور درست نیست.')
    return { kind: 'done', user: adminUsers.find((u) => u.email === email.trim().toLowerCase()) ?? adminUsers[0]! }
  },
  async verify() {
    throw new AuthError('ورود دومرحله‌ای فقط با سرور کار می‌کند.')
  },
}

export const authService: IAuthService = API_ENABLED ? httpAuthService : mockAuthService
