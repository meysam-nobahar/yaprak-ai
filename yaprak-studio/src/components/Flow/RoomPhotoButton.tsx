import { useRef } from 'react'
import { ImagePlus } from 'lucide-react'
import { useRoomPhoto } from '@/hooks/useRoomPhoto'
import { useProjectStore } from '@/store/project.store'
import { cn } from '@/lib/utils'

/** Changes the room photo from wherever the room is on screen, without going back to the first page. */
export function RoomPhotoButton({ iconOnly, flat, className }: { iconOnly?: boolean; /** No glass of its own: it sits inside a surface that already has one. */ flat?: boolean; className?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const accept = useRoomPhoto()
  const isSample = useProjectStore((s) => s.photo?.isSample)
  const label = isSample ? 'عکس خودم' : 'عکس دیگر'
  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={() => input.current?.click()}
        className={cn(!flat && 'glass', 'press flex size-11 cursor-pointer items-center justify-center gap-2 rounded-full text-label font-bold text-text-primary hover:bg-surface', !iconOnly && 'w-auto px-4', className)}
      >
        <ImagePlus className="size-[18px]" aria-hidden />
        {!iconOnly && label}
      </button>
      <input ref={input} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => { accept(e.target.files?.[0]); e.target.value = '' }} />
    </>
  )
}
