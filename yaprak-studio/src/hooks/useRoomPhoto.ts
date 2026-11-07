import { useCallback } from 'react'
import { toast } from 'sonner'
import { inspectPhoto } from '@/lib/roomPhoto'
import { useProjectStore } from '@/store/project.store'

const MAX_BYTES = 10 * 1024 * 1024

/** The event the bottom bar's «اتاق تازه» sends when the home page is already open: the page opens its file picker. */
export const PICK_ROOM_EVENT = 'yaprak:pick-room'

/**
 * Takes a room photo the customer picked or shot: checks the type and size, keeps it for the journey and guesses the
 * light level from the picture, so nobody has to answer that question.
 */
export function useRoomPhoto() {
  return useCallback((file: File | undefined) => {
    if (!file) return false
    if (!/^image\/(png|jpe?g)$/.test(file.type)) return void toast.error('این فایل پذیرفته نمی‌شود', { description: 'عکس را با فرمت JPG یا PNG انتخاب کنید.' }), false
    if (file.size > MAX_BYTES) return void toast.error('حجم عکس زیاد است', { description: 'عکسی تا ۱۰ مگابایت انتخاب کنید.' }), false
    const url = URL.createObjectURL(file)
    const { setPhoto, setPhotoCheck } = useProjectStore.getState()
    setPhoto({ url, label: file.name, isSample: false, file }, 'پروژهٔ جدید')
    setPhotoCheck(null)
    void inspectPhoto(url).then((check) => {
      if (!check || useProjectStore.getState().photo?.url !== url) return
      useProjectStore.getState().setPhotoCheck(check)
      useProjectStore.getState().patchProfile({ naturalLight: check.light })
    })
    return true
  }, [])
}
