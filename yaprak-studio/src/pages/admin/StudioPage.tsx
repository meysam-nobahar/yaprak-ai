import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Box, Plus, Trash2, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { AdminPage } from '@/components/Admin/AdminPage'
import { NewSceneDialog } from '@/components/Admin/studio/NewSceneDialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { studioService } from '@/services/studio.service'
import type { StudioSceneSummary } from '@/services/studio.service'
import { timeAgoFa } from '@/utils/time'
import { toFa } from '@/utils/format'

const STAGE_BG = { light: 'bg-[#EEEAE3]', warm: 'bg-[#E5D8C4]', stone: 'bg-[#D4D2CC]' } as const

/** The layout studio's scenes: each is a room photo or an empty stage with pieces placed in 3D. */
export function StudioPage() {
  const [scenes, setScenes] = useState<StudioSceneSummary[] | null>(null)
  const [creating, setCreating] = useState(false)

  const load = () => studioService.listScenes().then(setScenes).catch((e) => { setScenes([]); toast.error('صحنه‌ها باز نشد', { description: e instanceof Error ? e.message : undefined }) })
  useEffect(() => { void load() }, [])

  const remove = async (s: StudioSceneSummary) => {
    if (!window.confirm(`صحنهٔ «${s.title}» حذف شود؟ رندرهای ساخته‌شده در پروندهٔ مشتری می‌مانند.`)) return
    await studioService.deleteScene(s.id).then(load).catch(() => toast.error('حذف نشد'))
  }

  return (
    <AdminPage
      title="استودیوی چیدمان"
      description="محصولات را به‌صورت سه‌بعدی روی عکس اتاق یا استودیوی خالی کنار هم بچینید و با هوش مصنوعی رندر واقعی بگیرید."
      actions={<Button size="lg" onClick={() => setCreating(true)}><Plus data-icon="inline-start" aria-hidden /> صحنهٔ تازه</Button>}
    >
      {scenes === null ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="aspect-[4/3] rounded-2xl" />)}</div>
      ) : scenes.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border-default bg-surface p-12 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-leaf-soft text-brand-green"><Box className="size-7" aria-hidden /></span>
          <div className="flex flex-col gap-1">
            <h2 className="text-h3 font-bold">هنوز صحنه‌ای نساخته‌اید</h2>
            <p className="max-w-md text-label text-text-secondary">یک عکس اتاق (یا استودیوی خالی) انتخاب کنید، مبل و میز را کنار هم بچینید، بچرخانید و جابه‌جا کنید؛ بعد یک رندر واقعی بگیرید.</p>
          </div>
          <Button onClick={() => setCreating(true)}><Plus data-icon="inline-start" aria-hidden /> اولین صحنه</Button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {scenes.map((s) => (
            <li key={s.id} className="group relative overflow-hidden rounded-2xl border border-border-soft bg-card transition-shadow hover:shadow-md">
              <Link to={`/admin/studio/${s.id}`} className="flex flex-col">
                <div className={`aspect-[4/3] overflow-hidden ${s.background.kind === 'stage' ? STAGE_BG[s.background.tone] : 'bg-surface-soft'}`}>
                  {s.coverUrl ? <img src={s.coverUrl} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" /> : <span className="flex size-full items-center justify-center text-label text-text-muted">استودیوی خالی</span>}
                </div>
                <div className="flex flex-col gap-1 p-4">
                  <h2 className="truncate text-body font-bold">{s.title}</h2>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-text-muted">
                    <span>{toFa(s.items)} قطعه</span>
                    {s.customerName && <span className="flex items-center gap-1"><UserRound className="size-3.5" aria-hidden />{s.customerName}</span>}
                    <span>{timeAgoFa(s.updatedAt)}</span>
                  </p>
                </div>
              </Link>
              <button type="button" onClick={() => void remove(s)} aria-label={`حذف ${s.title}`} className="absolute end-3 top-3 flex size-9 items-center justify-center rounded-full bg-white/85 text-error opacity-0 shadow-sm backdrop-blur transition-opacity focus-visible:opacity-100 group-hover:opacity-100">
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <NewSceneDialog open={creating} onOpenChange={setCreating} />
    </AdminPage>
  )
}
