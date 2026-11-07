import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ApiError } from '@/lib/api'
import { customerAuthService } from '@/services/customerAuth.service'
import { generationService } from '@/services/generation.service'
import { useCustomerStore } from '@/store/customer.store'
import { useProjectStore } from '@/store/project.store'
import type { GenerationResult, GenerationStage, ScenePiece, StepOptions } from '@/types/journey'

export interface GenerateInput extends StepOptions {
  productId: string
  fabricId: string
  notes: string
  /** The pieces of the version this step changes. */
  baseScene?: ScenePiece[]
}

const FALLBACK_ROOM = { url: '/images/room-studio.jpg', label: 'اتاق', isSample: true }

/** Refreshes the free-preview counter; once a visitor has used the last one, the sign-up form opens after they have seen the result. */
async function afterBuild() {
  try {
    const s = await customerAuthService.session()
    const { setQuota, openAuth } = useCustomerStore.getState()
    setQuota({ limit: s.freeLimit, used: s.freeUsed })
    if (!s.signedIn && s.freeUsed >= s.freeLimit) setTimeout(() => { if (!useCustomerStore.getState().token) openAuth('free-used') }, 1800)
  } catch {
    /* the counter is a convenience; never break a finished build */
  }
}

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
  const executeRef = useRef<((input: GenerateInput) => Promise<GenerationResult | null>) | null>(null)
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
      void afterBuild()
      return result
    } catch (e) {
      // A 401 already opened the sign-in dialog; everything else gets a clear message.
      if (e instanceof ApiError && e.code === 'SIGNUP_REQUIRED') pending.current = input
      if (!(e instanceof ApiError && e.status === 401)) {
        toast.error('ساخت تصویر انجام نشد', { description: e instanceof Error ? e.message : undefined, action: { label: 'دوباره', onClick: () => void executeRef.current?.(input) }, duration: 8000 })
      }
      return null
    } finally {
      setBuilding(false)
    }
  }, [])

  useEffect(() => { executeRef.current = execute }, [execute])

  // Visitors may build a few previews before signing up; the server says when that allowance is used up.
  const run = useCallback((input: GenerateInput) => execute(input), [execute])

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
