import { useEffect } from 'react'
import { customerAuthService } from '@/services/customerAuth.service'
import { useCustomerStore } from '@/store/customer.store'

/** Free previews left on this device (null until known, and for signed-in customers). */
export function useFreeQuota(): { left: number; limit: number } | null {
  const quota = useCustomerStore((s) => s.quota)
  const token = useCustomerStore((s) => s.token)
  const setQuota = useCustomerStore((s) => s.setQuota)

  useEffect(() => {
    if (!customerAuthService.required) return
    customerAuthService.session().then((s) => setQuota({ limit: s.freeLimit, used: s.freeUsed })).catch(() => undefined)
  }, [setQuota, token])

  if (!quota || token || !customerAuthService.required) return null
  return { left: Math.max(0, quota.limit - quota.used), limit: quota.limit }
}
