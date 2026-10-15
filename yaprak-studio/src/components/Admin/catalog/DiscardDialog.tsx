import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

/** "You have unsaved changes": shown when someone closes an edit panel they changed but did not save. */
export function DiscardDialog({ open, onKeep, onDiscard }: { open: boolean; onKeep: () => void; onDiscard: () => void }) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onKeep()}>
      <AlertDialogContent dir="rtl">
        <AlertDialogHeader className="text-start">
          <AlertDialogTitle>تغییرات ذخیره‌نشده دارید</AlertDialogTitle>
          <AlertDialogDescription>اگر ببندید، آنچه تغییر داده‌اید از بین می‌رود.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:justify-start">
          <AlertDialogCancel onClick={onKeep}>ادامهٔ ویرایش</AlertDialogCancel>
          <AlertDialogAction onClick={onDiscard}>دور انداختن تغییرات</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
