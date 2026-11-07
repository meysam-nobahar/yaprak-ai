import * as React from "react"
import { cn } from "@/lib/utils"
import { Dialog as DialogPrimitive } from "radix-ui"

import { Button } from "@/components/ui/button"
import { createSpring, createVelocityTracker, projectMomentum, rubberband } from "@/lib/spring"
import type { Spring } from "@/lib/spring"
import { XIcon } from "lucide-react"

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/30 duration-300 supports-backdrop-filter:backdrop-blur-[2px] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

/**
 * The grip of a sheet on a phone. The sheet follows the finger down 1:1, resists upward, and on release either carries on
 * and leaves (judged by where the flick would land, not where the finger stopped) or settles back, keeping its speed.
 */
function SheetGrip({ onDismiss }: { onDismiss: () => void }) {
  const drag = React.useRef<{ id: number; y: number; sheet: HTMLElement; height: number; spring: Spring } | null>(null)
  const velocity = React.useRef(createVelocityTracker())

  return (
    <div
      aria-hidden
      onPointerDown={(e) => {
        const sheet = e.currentTarget.closest<HTMLElement>('[data-slot="dialog-content"]')
        if (!sheet || !e.isPrimary) return
        e.currentTarget.setPointerCapture(e.pointerId)
        velocity.current.reset()
        const spring = createSpring(0, (y) => { sheet.style.translate = `0 ${y}px` })
        drag.current = { id: e.pointerId, y: e.clientY, sheet, height: sheet.offsetHeight, spring }
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || d.id !== e.pointerId) return
        const dy = e.clientY - d.y
        velocity.current.add(e.clientY)
        d.spring.set(dy < 0 ? rubberband(dy, d.height) : dy)
      }}
      onPointerUp={(e) => {
        const d = drag.current
        if (!d || d.id !== e.pointerId) return
        drag.current = null
        const v = velocity.current.get()
        if (d.spring.value + projectMomentum(v) > d.height * 0.35) d.spring.to(d.height, { velocity: v, response: 0.3, onRest: onDismiss })
        else d.spring.to(0, { velocity: v, response: 0.34, damping: 0.85, onRest: () => { d.sheet.style.translate = '' } })
      }}
      onPointerCancel={() => { drag.current?.spring.to(0); drag.current = null }}
      className="absolute inset-x-0 top-0 z-20 flex h-7 cursor-grab touch-none items-start justify-center pt-2.5 active:cursor-grabbing sm:hidden"
    >
      <span className="h-1 w-10 rounded-full bg-black/20" />
    </div>
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
}) {
  const close = React.useRef<HTMLButtonElement>(null)
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          "fixed top-1/2 start-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 rtl:translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-4 text-body text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 max-sm:top-auto! max-sm:bottom-0 max-sm:start-0! max-sm:max-h-[92dvh] max-sm:max-w-none! max-sm:translate-x-0! max-sm:translate-y-0! max-sm:overflow-y-auto max-sm:overscroll-contain max-sm:rounded-b-none! max-sm:rounded-t-[1.75rem]! max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] max-sm:pt-7 max-sm:ring-0 max-sm:shadow-overlay max-sm:duration-500 max-sm:ease-[var(--ease-spring)] max-sm:data-open:zoom-in-100 max-sm:data-open:fade-in-100 max-sm:data-open:slide-in-from-bottom max-sm:data-closed:duration-200 max-sm:data-closed:ease-in max-sm:data-closed:zoom-out-100 max-sm:data-closed:fade-out-100 max-sm:data-closed:slide-out-to-bottom",
          className
        )}
        {...props}
      >
        {showCloseButton && <SheetGrip onDismiss={() => close.current?.click()} />}
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close ref={close} data-slot="dialog-close" asChild>
            <Button
              variant="ghost"
              className="absolute top-2 end-2 z-30"
              size="icon-sm"
            >
              <XIcon
              />
              <span className="sr-only">Close</span>
            </Button>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-4 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button variant="outline">Close</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "font-heading text-h3",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-body text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
