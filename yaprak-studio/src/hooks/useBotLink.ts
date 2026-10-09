import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { messagingService } from '@/services/messaging.service'
import type { BotLink, BotStatus } from '@/services/messaging.service'
import { useCustomerStore } from '@/store/customer.store'

const POLL_MS = 2500

/**
 * Where the customer stands with the Bale bot: available, linked or not, and a ready link to open it.
 * While `watch` is on it asks every few seconds, so the "connected" state appears the moment they press Start in the app.
 */
export function useBotLink(watch: boolean, prepareLink: boolean) {
  const token = useCustomerStore((s) => s.token)
  const [status, setStatus] = useState<BotStatus | null>(null)
  const [link, setLink] = useState<BotLink | null>(null)
  const making = useRef(false)

  const refresh = useCallback(async () => {
    try {
      setStatus(await messagingService.status())
    } catch {
      /* the next check tries again */
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh, token])

  useEffect(() => {
    if (!watch) return
    const id = setInterval(() => { if (!document.hidden) void refresh() }, POLL_MS)
    return () => clearInterval(id)
  }, [watch, refresh])

  const available = Boolean(status?.channels.some((c) => c.available))
  const linked = status?.identities.find((i) => i.status === 'active')

  const make = useCallback(async () => {
    if (making.current) return
    making.current = true
    try {
      setLink(await messagingService.link())
    } catch {
      /* the card simply has no link yet */
    } finally {
      making.current = false
    }
  }, [])

  // a fresh link when the card needs one, and again when the old one has expired
  useEffect(() => {
    if (!prepareLink || !available || linked) return
    if (!link || Date.parse(link.expiresAt) < Date.now() + 30_000) void make()
  }, [prepareLink, available, linked, link, make])

  const setNewsletter = async (enabled: boolean) => {
    if (!linked) return
    try {
      await messagingService.setNewsletter(linked.id, enabled)
      await refresh()
    } catch (e) {
      toast.error('تغییر انجام نشد', { description: e instanceof Error ? e.message : undefined })
    }
  }

  const unlink = async () => {
    if (!linked) return
    try {
      await messagingService.unlink(linked.id)
      setLink(null)
      await refresh()
    } catch (e) {
      toast.error('قطع ارتباط انجام نشد', { description: e instanceof Error ? e.message : undefined })
    }
  }

  return { status, available, linked, link, make, refresh, setNewsletter, unlink }
}
