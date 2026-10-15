import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { customerAuthService } from '@/services/customerAuth.service'

/** "Delete my account and data": asks once, then erases everything on the server. */
export function DeleteAccount({ onDeleted }: { onDeleted: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const remove = async () => {
    setBusy(true)
    try {
      await customerAuthService.deleteAccount()
      setOpen(false)
      onDeleted()
    } catch (e) {
      toast.error('حذف انجام نشد', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant="ghost" className="text-error" onClick={() => setOpen(true)}><Trash2 data-icon="inline-start" aria-hidden /> حذف حساب و اطلاعات من</Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader className="text-start">
            <AlertDialogTitle>حساب شما برای همیشه پاک شود؟</AlertDialogTitle>
            <AlertDialogDescription>عکس‌های اتاق، پیش‌نمایش‌ها، گفتگوها و اطلاعات حساب شما پاک می‌شود و برنمی‌گردد. پیش‌فاکتورهای صادرشده برای سوابق فروشگاه می‌ماند، اما نام و شمارهٔ شما از آن‌ها برداشته می‌شود.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:justify-start">
            <AlertDialogAction disabled={busy} onClick={(e) => { e.preventDefault(); void remove() }}>{busy ? 'در حال پاک‌کردن…' : 'بله، پاک شود'}</AlertDialogAction>
            <AlertDialogCancel>انصراف</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
