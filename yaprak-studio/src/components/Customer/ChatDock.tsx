import { useEffect, useState } from 'react'
import { Headset, Sparkles } from 'lucide-react'
import { ChatPanel } from '@/components/Customer/ChatPanel'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useAssistantChat } from '@/hooks/useAssistantChat'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { API_ENABLED } from '@/lib/api'
import { chatService } from '@/services/chat.service'
import { useChatDock } from '@/store/chatDock.store'
import { useCustomerStore } from '@/store/customer.store'
import { useProjectStore } from '@/store/project.store'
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

/** The chat panel; it is opened from the header button or the phone bottom bar. */
export function ChatDock() {
  const open = useChatDock((s) => s.open)
  const setOpen = useChatDock((s) => s.setOpen)
  const wide = useMediaQuery('(min-width: 768px)')

  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side={wide ? 'left' : 'bottom'}
          dir="rtl"
          lang="fa"
          className={cn('gap-0 p-0', wide ? 'w-full sm:max-w-md' : 'h-[88dvh] rounded-t-3xl')}
        >
          <SheetHeader className="gap-1 border-b border-border-soft p-5 pe-14">
            <SheetTitle className="flex items-center gap-3 text-h3"><span className="bg-brand-gradient flex size-9 items-center justify-center rounded-full text-white"><Sparkles className="size-[18px]" aria-hidden /></span> گفتگو با یاپراک</SheetTitle>
            <SheetDescription className="flex items-center gap-2"><Headset className="size-4" aria-hidden /> دستیار هوشمند همیشه آنلاین است؛ هر وقت خواستید کارشناس را صدا کنید.</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 p-4">{open && <DockPanel />}</div>
        </SheetContent>
      </Sheet>
    </>
  )
}
