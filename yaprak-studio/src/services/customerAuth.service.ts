import { API_ENABLED, apiFetch } from '@/lib/api'
import type { Customer } from '@/store/customer.store'
import { delay } from './delay'

export interface AuthResult {
  customer: Customer
  token: string
  isNew: boolean
}

export interface AuthConfig {
  freeGenerations: number
  askAge: boolean
  ageRequired: boolean
  minAge: number
  otpLength: number
  resendSeconds: number
  signupMessage: string
  /** Days a visitor's photos are kept before they are erased (0 = no limit). */
  guestRetentionDays?: number
  /** False while verification codes cannot be delivered. */
  smsReady: boolean
}

export interface Session {
  signedIn: boolean
  freeLimit: number
  freeUsed: number
}

export interface CodeRequest {
  intent: 'signup' | 'login'
  mobile: string
  name?: string
  age?: number
  /** Sign-up only: where the person lives (the city is required) and, optionally, the Jalali birth date. */
  province?: string
  city?: string
  address?: string
  birthDate?: string
  /** Sign-up only: the person agreed to the terms and the privacy statement. */
  acceptTerms?: boolean
}

export interface ProfilePatch {
  name?: string
  age?: number | null
  province?: string | null
  city?: string
  address?: string | null
  birthDate?: string | null
}

export interface CodeSent {
  ttlSeconds: number
  resendSeconds: number
  length: number
  /** Only present in development with the offline SMS sender. */
  devCode?: string
}

export interface ICustomerAuthService {
  /** False when the app runs without a server: sign-in is not needed there. */
  readonly required: boolean
  config(): Promise<AuthConfig>
  session(): Promise<Session>
  requestCode(input: CodeRequest): Promise<CodeSent>
  verifyCode(mobile: string, code: string): Promise<AuthResult>
  updateProfile(patch: ProfilePatch): Promise<Customer>
  /** Erases the account and everything tied to it. */
  deleteAccount(): Promise<void>
}

const http: ICustomerAuthService = {
  required: true,
  config: () => apiFetch<AuthConfig>('/api/auth/config'),
  session: () => apiFetch<Session>('/api/session'),
  requestCode: (input) => apiFetch<CodeSent>('/api/auth/otp/request', { method: 'POST', json: input }),
  verifyCode: (mobile, code) => apiFetch<AuthResult>('/api/auth/otp/verify', { method: 'POST', json: { mobile, code } }),
  updateProfile: async (patch) => (await apiFetch<{ customer: Customer }>('/api/customers/me', { method: 'PATCH', json: patch })).customer,
  deleteAccount: () => apiFetch<unknown>('/api/customers/me', { method: 'DELETE' }).then(() => undefined),
}

/** Offline mode keeps the journey open: there is no server to sign in to. */
const offline: ICustomerAuthService = {
  required: false,
  config: async () => ({ freeGenerations: 1000, askAge: true, ageRequired: false, minAge: 0, otpLength: 5, resendSeconds: 30, signupMessage: '', smsReady: true }),
  session: async () => ({ signedIn: false, freeLimit: 1000, freeUsed: 0 }),
  requestCode: async () => delay({ ttlSeconds: 120, resendSeconds: 30, length: 5, devCode: '12345' }, 300),
  verifyCode: async (mobile) => delay({ customer: { id: 'local', mobile, name: 'مهمان' }, token: 'local', isNew: true }, 300),
  updateProfile: async (patch) => ({ id: 'local', mobile: '', name: patch.name ?? 'مهمان', age: patch.age, province: patch.province, city: patch.city, address: patch.address, birthDate: patch.birthDate }),
  deleteAccount: async () => undefined,
}

export const customerAuthService: ICustomerAuthService = API_ENABLED ? http : offline
