import { useRef, useState } from 'react'
import { MapPin, Wand2 } from 'lucide-react'
import { SpotLayer } from '@/components/Flow/SpotLayer'
import type { Spot } from '@/components/Flow/SpotLayer'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

export type { Spot }

interface SpotPickerProps {
  open: boolean
  /** The picture the piece goes into: the room photo, or the version being changed. */
  imageUrl: string
  pieceName: string
  pieceImage?: string
  initial?: Spot
  /** A spot, or undefined for «let the designer choose». */
  onConfirm: (spot: Spot | undefined) => void
  onClose: () => void
}

/**
 * «Where should it go?» for a piece added to a picture already made: the picture, and the same pin as on the first
 * screen, set down with a tap and carried with the finger. Mount it when it opens (it starts from the initial spot each time).
 */
export function SpotPicker({ open, imageUrl, pieceName, pieceImage, initial, onConfirm, onClose }: SpotPickerProps) {
  const image = useRef<HTMLImageElement>(null)
  const [spot, setSpot] = useState<Spot | undefined>(initial)

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" lang="fa" className="max-w-[min(96vw,980px)] gap-4 rounded-2xl p-4 sm:max-w-[min(96vw,980px)] sm:p-6">
        <div className="flex flex-col gap-1">
          <DialogTitle className="text-h3 font-bold">«{pieceName}» کجا باشد؟</DialogTitle>
          <DialogDescription className="text-label text-text-muted">روی عکس، همان جای کف اتاق را بزنید. می‌توانید آن را بکشید و جابه‌جا کنید.</DialogDescription>
        </div>

        <div className="bg-ink flex justify-center overflow-hidden rounded-2xl">
          <div className="relative w-fit">
            <img ref={image} src={imageUrl} alt="" draggable={false} className="block max-h-[58dvh] w-auto max-w-full select-none" />
            <SpotLayer image={image} spot={spot} onChange={setSpot} pieceName={pieceName} pieceImage={pieceImage} hint="روی کف اتاق بزنید" />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button variant="ghost" onClick={() => onConfirm(undefined)}><Wand2 aria-hidden /> جای مناسب را خودکار انتخاب کنید</Button>
          <Button size="lg" disabled={!spot} onClick={() => onConfirm(spot)}><MapPin aria-hidden /> همین‌جا بگذارید</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
