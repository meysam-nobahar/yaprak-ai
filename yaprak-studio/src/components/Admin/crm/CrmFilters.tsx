import { useEffect, useState } from 'react'
import { Filter, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { adminMiscService } from '@/services/adminOps.service'
import { useAdminUi } from '@/store/adminUi.store'
import { STAGES } from '@/types/admin'
import type { TeamMember } from '@/types/admin'
import { toFa } from '@/utils/format'

/**
 * Stage and owner filters for the customers page, with the active ones shown as chips you can remove.
 * They live on this page only: nothing else in the panel uses them, so they must not sit in the global header.
 */
export function CrmFilters() {
  const { stage, ownerId, setStage, setOwner, reset } = useAdminUi()
  const [team, setTeam] = useState<TeamMember[]>([])
  const active = Number(stage !== 'all') + Number(ownerId !== 'all')

  useEffect(() => {
    adminMiscService.team().then(setTeam).catch(() => setTeam([]))
  }, [])

  const stageLabel = STAGES.find((s) => s.value === stage)?.label
  const ownerLabel = ownerId === 'none' ? 'بدون مسئول' : team.find((t) => t.id === ownerId)?.name

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="relative h-11" aria-label="فیلترها">
            <Filter aria-hidden /> فیلترها
            {active > 0 && <Badge className="size-5 rounded-full p-0 text-caption">{toFa(active)}</Badge>}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" dir="rtl" className="w-72 gap-4">
          <Field>
            <FieldLabel>مرحله‌ی فروش</FieldLabel>
            <Select value={stage} onValueChange={(v) => setStage(v as typeof stage)} dir="rtl">
              <SelectTrigger className="h-11 w-full"><SelectValue /></SelectTrigger>
              <SelectContent dir="rtl">
                <SelectItem value="all">همه‌ی مراحل</SelectItem>
                {STAGES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel>مسئول</FieldLabel>
            <Select value={ownerId} onValueChange={setOwner} dir="rtl">
              <SelectTrigger className="h-11 w-full"><SelectValue /></SelectTrigger>
              <SelectContent dir="rtl">
                <SelectItem value="all">همه‌ی مسئولان</SelectItem>
                <SelectItem value="none">بدون مسئول</SelectItem>
                {team.filter((t) => t.active).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Button variant="ghost" onClick={reset} disabled={active === 0}>حذف فیلترها</Button>
        </PopoverContent>
      </Popover>

      {stage !== 'all' && stageLabel && (
        <Badge variant="secondary" className="h-8 gap-1.5 rounded-full ps-3 pe-1.5">مرحله: {stageLabel}<button type="button" aria-label="حذف فیلتر مرحله" onClick={() => setStage('all')} className="rounded-full p-1 hover:bg-black/10"><X className="size-3" aria-hidden /></button></Badge>
      )}
      {ownerId !== 'all' && (
        <Badge variant="secondary" className="h-8 gap-1.5 rounded-full ps-3 pe-1.5">مسئول: {ownerLabel ?? '…'}<button type="button" aria-label="حذف فیلتر مسئول" onClick={() => setOwner('all')} className="rounded-full p-1 hover:bg-black/10"><X className="size-3" aria-hidden /></button></Badge>
      )}
    </div>
  )
}
