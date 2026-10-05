import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ApiError } from '@/lib/api'
import { customerAuthService } from '@/services/customerAuth.service'
import { generationService } from '@/services/generation.service'
import { useCustomerStore } from '@/store/customer.store'
import { useProjectStore } from '@/store/project.store'
import type { GenerationResult, GenerationStage } from '@/types/journey'

export interface GenerateInput {
  productId: string
  fabricId: string
  notes: string
}

const FALLBACK_ROOM = { url: '/images/room-studio.jpg', label: 'اتاق', isSample: true }

/**
 * One place that builds a preview: sign-in gate, progress (with a creeping bar between server updates),
 * result bookkeeping. Used by the studio and by the edit dialog on the result page.
 */
export function useGenerate(onDone?: (result: GenerationResult) => void) {
  const token = useCustomerStore((s) => s.token)
  const [building, setBuilding] = useState(false)
  const [progress, setProgress] = useState(0)
  const [serverPercent, setServerPercent] = useState(0)
  const [stage, setStage] = useState<GenerationStage>('queued')
  const pending = useRef<GenerateInput | null>(null)
  const onDoneRef = useRef(onDone)
  useEffect(() => { onDoneRef.current = onDone }, [onDone])

  useEffect(() => {
    if (!building) return
    const ceiling = serverPercent < 60 ? 55 : serverPercent < 90 ? 88 : 99
    const id = setInterval(() => setProgress((p) => (p < ceiling ? p + 1 : p)), 450)
    return () => clearInterval(id)
  }, [building, serverPercent])

  const execute = useCallback(async (input: GenerateInput): Promise<GenerationResult | null> => {
    const { photo, profile, versionCount, addResult, addVersion, rememberUpload } = useProjectStore.getState()
    setBuilding(true)
    setProgress(0)
    setServerPercent(0)
    setStage('queued')
    try {
      const result = await generationService.generate(
        { ...input, profile, roomPhoto: photo ?? FALLBACK_ROOM },
        versionCount + 1,
        (p) => { setServerPercent(p.percent); setStage(p.stage); setProgress((c) => Math.max(c, p.percent)) }
      )
      if (result.uploadId && result.beforeUrl) rememberUpload(result.uploadId, result.beforeUrl)
      addResult(result)
      addVersion()
      setProgress(100)
      onDoneRef.current?.(result)
      return result
    } catch (e) {
      // A 401 already opened the sign-in dialog; everything else gets a clear message.
      if (!(e instanceof ApiError && e.status === 401)) {
        toast.error('ساخت تصویر انجام نشد', { description: e instanceof Error ? e.message : undefined })
      }
      return null
    } finally {
      setBuilding(false)
    }
  }, [])

  const run = useCallback(async (input: GenerateInput) => {
    const { token: current, openAuth } = useCustomerStore.getState()
    if (customerAuthService.required && !current) {
      pending.current = input
      openAuth()
      return null
    }
    return execute(input)
  }, [execute])

  // Signed in from the dialog while a build was waiting: continue where the customer left off.
  useEffect(() => {
    if (token && pending.current) {
      const input = pending.current
      pending.current = null
      void execute(input)
    }
  }, [token, execute])

  return { run, building, progress, stage }
}
