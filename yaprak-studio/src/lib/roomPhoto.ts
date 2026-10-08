import type { RoomProfile } from '@/types/models'

export interface PhotoCheck {
  width: number
  height: number
  /** 0 (black) to 1 (white), average over the picture. */
  brightness: number
  light: RoomProfile['naturalLight']
  /** Short Persian notes shown under the picture; empty when the photo is fine. */
  hints: string[]
}

const SIDE = 48

/**
 * Looks at the photo in the browser (nothing is uploaded): how big it is and how bright.
 * The brightness is only a rough guess of the room's light, so the questionnaire keeps it editable.
 */
export async function inspectPhoto(url: string): Promise<PhotoCheck | null> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('unreadable'))
      el.src = url
    })
    const width = img.naturalWidth
    const height = img.naturalHeight
    if (!width || !height) return null

    const canvas = document.createElement('canvas')
    canvas.width = SIDE
    canvas.height = SIDE
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, SIDE, SIDE)
    const { data } = ctx.getImageData(0, 0, SIDE, SIDE)
    let sum = 0
    for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    const brightness = sum / (data.length / 4) / 255

    const light: PhotoCheck['light'] = brightness < 0.32 ? 'low' : brightness > 0.6 ? 'high' : 'medium'
    const hints: string[] = []
    if (Math.min(width, height) < 700) hints.push('وضوح عکس کم است؛ عکسی با کیفیت بالاتر نتیجهٔ بهتری می‌دهد.')
    if (brightness < 0.25) hints.push('عکس تاریک است؛ نور اتاق را روشن کنید یا در روز عکس بگیرید.')
    if (brightness > 0.85) hints.push('عکس بیش از حد روشن است؛ بدون فلاش و نور مستقیم عکس بگیرید.')
    if (height > width * 1.25) hints.push('عکس عمودی است؛ عکس افقی کل اتاق را بهتر نشان می‌دهد.')
    return { width, height, brightness, light, hints }
  } catch {
    return null
  }
}
