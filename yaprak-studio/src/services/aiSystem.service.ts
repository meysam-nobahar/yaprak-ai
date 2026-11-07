import { API_ENABLED, apiFetch, apiUrl } from '@/lib/api'

export interface AiSystemInfo {
  provider: { name: 'mock' | 'openrouter'; model: string; fallbackModel: string | null; keyConfigured: boolean; keyHint: string | null }
  prompt: { version: string }
  chat: { provider: 'openrouter' | 'mock'; model: string; fallbackModel: string | null }
  analysis: { enabled: boolean; model: string }
  customers: number
  limits: { concurrency: number; timeoutSeconds: number; budgetSeconds?: number; maxAttempts: number; dailyPerClient: number }
  stats: { total: number; succeeded: number; failed: number; active: number; last24h: number; avgSeconds: number }
  server: { environment: string }
}

export interface AiJobRow {
  id: string
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  createdAt: string
  attempts: number
  roomPhotoUrl: string
  snapshot: { product: { name: string }; fabric: { name: string } }
  result: { imageUrl: string; durationMs: number; model: string; costUsd?: number } | null
  rerunOf?: string
  error: { code: string; message: string; detail?: string } | null
}

export interface AiStats {
  days: number
  totals: { jobs: number; succeeded: number; failed: number; successRate: number; p50Seconds: number; p95Seconds: number; costUsd: number; avgCostUsd: number; withoutCost: number }
  models: { model: string; jobs: number; succeeded: number; failed: number; successRate: number; p50Seconds: number; p95Seconds: number; costUsd: number; avgCostUsd: number }[]
  failures: { code: string; count: number }[]
  daily: { day: string; jobs: number; costUsd: number }[]
}

export interface IAiSystemService {
  info(): Promise<AiSystemInfo | null>
  jobs(): Promise<AiJobRow[]>
  stats(days: number): Promise<AiStats | null>
  rerun(id: string): Promise<void>
}

const withUrls = (j: AiJobRow): AiJobRow => ({ ...j, roomPhotoUrl: apiUrl(j.roomPhotoUrl), result: j.result ? { ...j.result, imageUrl: apiUrl(j.result.imageUrl) } : null })

export const aiSystemService: IAiSystemService = {
  async info() {
    return API_ENABLED ? apiFetch<AiSystemInfo>('/api/admin/system') : null
  },
  async jobs() {
    return API_ENABLED ? (await apiFetch<AiJobRow[]>('/api/admin/generations')).map(withUrls) : []
  },
  async stats(days) {
    return API_ENABLED ? apiFetch<AiStats>(`/api/admin/ops/ai-stats?days=${days}`) : null
  },
  async rerun(id) {
    await apiFetch<unknown>(`/api/admin/generations/${id}/rerun`, { method: 'POST' })
  },
}
