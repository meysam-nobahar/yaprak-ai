import type { GenerationJob } from '../contracts'
import type { Db } from '../db/store'

const DAY = 86_400_000

/** The value below which `p` percent of the numbers fall (nearest-rank); 0 for an empty list. */
export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[rank]!
}

const round = (n: number, digits = 2) => Math.round(n * 10 ** digits) / 10 ** digits

export interface ModelRow {
  model: string
  jobs: number
  succeeded: number
  failed: number
  successRate: number
  p50Seconds: number
  p95Seconds: number
  costUsd: number
  avgCostUsd: number
}

/** What the picture-making cost and how it went in the last `days` days: by model, by failure reason, by day. */
export function aiStats(db: Db, days: number, now = Date.now()) {
  const since = now - days * DAY
  const jobs = db.generations.filter((j) => Date.parse(j.createdAt) >= since && j.status !== 'queued' && j.status !== 'running')
  const done = jobs.filter((j) => j.status === 'succeeded' && j.result)
  const seconds = (j: GenerationJob) => (j.result?.durationMs ?? 0) / 1000
  const cost = (j: GenerationJob) => j.result?.costUsd ?? 0

  const modelOf = (j: GenerationJob) => j.result?.model ?? j.requestedModel ?? 'نامشخص'
  const byModel = new Map<string, GenerationJob[]>()
  for (const j of jobs) byModel.set(modelOf(j), [...(byModel.get(modelOf(j)) ?? []), j])
  const models: ModelRow[] = [...byModel.entries()]
    .map(([model, list]) => {
      const ok = list.filter((j) => j.status === 'succeeded' && j.result)
      const c = ok.reduce((a, j) => a + cost(j), 0)
      return {
        model,
        jobs: list.length,
        succeeded: ok.length,
        failed: list.length - ok.length,
        successRate: list.length ? Math.round((ok.length / list.length) * 100) : 0,
        p50Seconds: round(percentile(ok.map(seconds), 50), 1),
        p95Seconds: round(percentile(ok.map(seconds), 95), 1),
        costUsd: round(c, 3),
        avgCostUsd: ok.length ? round(c / ok.length, 3) : 0,
      }
    })
    .sort((a, b) => b.jobs - a.jobs)

  const failures = new Map<string, number>()
  for (const j of jobs.filter((x) => x.status === 'failed')) failures.set(j.error?.code ?? 'UNKNOWN', (failures.get(j.error?.code ?? 'UNKNOWN') ?? 0) + 1)

  const totalCost = done.reduce((a, j) => a + cost(j), 0)
  const daily = Array.from({ length: Math.min(days, 30) }, (_, i) => {
    const day = new Date(now - (Math.min(days, 30) - 1 - i) * DAY)
    const key = day.toISOString().slice(0, 10)
    const list = done.filter((j) => (j.finishedAt ?? j.createdAt).slice(0, 10) === key)
    return { day: key, jobs: list.length, costUsd: round(list.reduce((a, j) => a + cost(j), 0), 3) }
  })

  return {
    days,
    totals: {
      jobs: jobs.length,
      succeeded: done.length,
      failed: jobs.length - done.length,
      successRate: jobs.length ? Math.round((done.length / jobs.length) * 100) : 0,
      p50Seconds: round(percentile(done.map(seconds), 50), 1),
      p95Seconds: round(percentile(done.map(seconds), 95), 1),
      costUsd: round(totalCost, 3),
      avgCostUsd: done.length ? round(totalCost / done.length, 3) : 0,
      /** Pictures made before the cost was recorded: their cost is unknown, not zero. */
      withoutCost: done.filter((j) => j.result?.costUsd === undefined).length,
    },
    models,
    failures: [...failures.entries()].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count),
    daily,
  }
}
