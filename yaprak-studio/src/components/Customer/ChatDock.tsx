import { useEffect, useState } from 'react'
import { Headset, MessageCircle, Sparkles } from 'lucide-react'
import { ChatPanel } from '@/components/Customer/ChatPanel'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useAssistantChat } from '@/hooks/useAssistantChat'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { API_ENABLED } from '@/lib/api'
import { chatService } from '@/services/chat.service'
import { useChatDock } from '@/store/chatDock.store'
import { useCustomerStore } from '@/store/customer.store'
import { useProjectStore } from '@/store/project.store'
import { toFa } from '@/utils/format'
import { cn } from '@/lib/utils'

/** How many unread replies are waiting, checked now and then while the panel is closed. */
export function useUnreadChat(): number {
  const open = useChatDock((s) => s.open)
  const token = useCustomerStore((s) => s.token)
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    if (!API_ENABLED || open) return
    let alive = true
    const check = () => {
      if (document.hidden) return
      chatService.load().then((s) => alive && setUnread(s.conversation?.unreadCustomer ?? 0)).catch(() => undefined)
    }
    check()
    const id = setInterval(check, 30_000)
    return () => { alive = false; clearInterval(id) }
  }, [open, token])
  return unread
}

function DockPanel() {
  const results = useProjectStore((s) => s.results)
  const versions = useProjectStore((s) => s.versionCount)
  const latest = [...results].sort((a, b) => a.versionNumber - b.versionNumber).at(-1)
  const chat = useAssistantChat({ productId: latest?.productId, fabricId: latest?.fabricId, versions })
  const seed = useChatDock((s) => s.seed)
  const clearSeed = useChatDock((s) => s.clearSeed)
  const { setDraft } = chat

  useEffect(() => {
    if (!seed) return
    setDraft(seed)
    clearSeed()
  }, [seed, setDraft, clearSeed])

  return (
    <ChatPanel
      messages={chat.messages}
      typing={chat.typing}
      draft={chat.draft}
      onDraftChange={chat.setDraft}
      onSend={chat.send}
      voice={chat.voice}
      className="h-full"
      status={chat.conversation?.status}
      assignedName={chat.conversation?.assignedName}
      ticketNo={chat.conversation?.ticketNo}
      quickReplies={API_ENABLED ? chat.config.quickReplies : undefined}
      assistantName={chat.config.assistantName}
      canRequestHuman={API_ENABLED && chat.config.offerHuman}
      onRequestHuman={chat.requestHuman}
      unread={chat.conversation?.unreadCustomer}
      onRead={chat.markRead}
    />
  )
}

/** The floating chat button (tablet and desktop; phones have it in the bottom bar) and the panel it opens. */
export function ChatDock() {
  const open = useChatDock((s) => s.open)
  const setOpen = useChatDock((s) => s.setOpen)
  const unread = useUnreadChat()
  const wide = useMediaQuery('(min-width: 768px)')

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={unread ? `گفتگو با دستیار، ${toFa(unread)} پیام تازه` : 'گفتگو با دستیار و کارشناس'}
        className={cn(
          'group fixed bottom-[calc(var(--action-bar-h,0px)+1.5rem)] end-6 z-40 hidden h-14 items-center gap-3 rounded-full bg-brand-green ps-5 pe-4 text-white shadow-lg transition-[transform,box-shadow] duration-200 hover:shadow-xl active:scale-95 md:flex',
          open && 'pointer-events-none opacity-0'
        )}
      >
        <span className="text-label font-bold">گفتگو با ما</span>
        <span className="relative flex size-8 items-center justify-center rounded-full bg-white/15">
          <MessageCircle className="size-[18px]" aria-hidden />
          {unread > 0 && <span className="absolute -end-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-warning px-1 text-[11px] font-bold text-text-primary">{toFa(unread)}</span>}
        </span>
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side={wide ? 'left' : 'bottom'}
          dir="rtl"
          lang="fa"
          className={cn('gap-0 p-0', wide ? 'w-full sm:max-w-md' : 'h-[88dvh] rounded-t-3xl')}
        >
          <SheetHeader className="gap-1 border-b border-border-soft p-5 pe-14">
            <SheetTitle className="flex items-center gap-2 text-h3"><Sparkles className="size-5 text-brand-green" aria-hidden /> گفتگو با یاپراک</SheetTitle>
            <SheetDescription className="flex items-center gap-2"><Headset className="size-4" aria-hidden /> دستیار هوشمند همیشه آنلاین است؛ هر وقت خواستید کارشناس را صدا کنید.</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 p-4">{open && <DockPanel />}</div>
        </SheetContent>
      </Sheet>
    </>
  )
}
