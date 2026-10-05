import { API_ENABLED, apiFetch } from '@/lib/api'
import type { Customer } from '@/store/customer.store'
import { delay } from './delay'

export interface AuthResult {
  customer: Customer
  token: string
}

export interface ICustomerAuthService {
  /** False when the app runs without a server: sign-in is not needed there. */
  readonly required: boolean
  login(username: string, password: string): Promise<AuthResult>
  register(input: { username: string; password: string; name?: string }): Promise<AuthResult>
}

const http: ICustomerAuthService = {
  required: true,
  login: (username, password) => apiFetch<AuthResult>('/api/customers/login', { method: 'POST', json: { username, password } }),
  register: (input) => apiFetch<AuthResult>('/api/customers/register', { method: 'POST', json: input }),
}

/** Offline mode keeps the journey open: there is no server to sign in to. */
const offline: ICustomerAuthService = {
  required: false,
  login: async (username) => delay({ customer: { id: 'local', username, name: username }, token: 'local' }, 300),
  register: async (input) => delay({ customer: { id: 'local', username: input.username, name: input.name ?? input.username }, token: 'local' }, 300),
}

export const customerAuthService: ICustomerAuthService = API_ENABLED ? http : offline
