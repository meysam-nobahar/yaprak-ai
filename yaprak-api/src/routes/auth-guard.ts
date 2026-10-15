import type { FastifyRequest } from 'fastify'
import type { AdminUser } from '../contracts'
import type { Db } from '../db/store'
import { forbidden, unauthorized } from '../lib/errors'
import { canAccess } from './permissions'

declare module 'fastify' {
  interface FastifyRequest {
    /** The signed-in team member, loaded from the database on every admin request (so a role change or a deactivation takes effect at once). */
    adminUser?: AdminUser
  }
}

/**
 * One guard for every admin route: a valid team token, from a person who still exists and is active, whose
 * role may use this route (see permissions.ts). Customer tokens are refused.
 */
export function makeAdminGuard(db: Db) {
  return async (req: FastifyRequest) => {
    let sub: string | undefined
    try {
      const claims = await req.jwtVerify<{ sub?: string; role?: string }>()
      // only a real team token: not a customer's, and not the short-lived one that waits for the SMS code
      if (claims.role !== 'admin' && claims.role !== 'manager' && claims.role !== 'support') throw unauthorized()
      sub = claims.sub
    } catch {
      throw unauthorized()
    }
    const user = sub ? db.users.get(sub) : undefined
    if (!user || user.active === false) throw unauthorized()
    req.adminUser = user
    if (!canAccess(user.role, req.method, req.url.split('?')[0])) throw forbidden()
  }
}
