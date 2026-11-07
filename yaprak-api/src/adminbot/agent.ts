import type { ToolChatMessage, ToolChatResult, ToolDefinition } from '../openrouter/client'
import { tehranIso } from './time'
import { TOOL_DEFS, TOOLS, resultText } from './tools'
import type { ToolHost } from './tools'

/** The model the assistant talks to (OpenRouter in production, a script in tests). */
export interface AgentLlm {
  chat(req: { messages: ToolChatMessage[]; tools: ToolDefinition[] }): Promise<ToolChatResult>
}

export interface ProposedChange {
  tool: string
  args: Record<string, unknown>
  summary: string
}

export interface AgentTurn {
  text: string
  /** Changes the assistant wants to make; each becomes a "do it" button. */
  proposals: ProposedChange[]
  /** Tools it used, for the log. */
  used: string[]
  costUsd: number
  /** At least one model call came back without a price, so costUsd is a lower bound. */
  unpriced: boolean
}

const MAX_STEPS = 6

export function systemPrompt(opts: { managerName: string; now?: Date; branches?: string; memories?: { id: string; text: string }[] }): string {
  const now = opts.now ?? new Date()
  const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Asia/Tehran' }).format(now)
  return `You are the personal AI assistant of ${opts.managerName}, the manager of Yaprak Gallery (یاپراک گالری), a furniture and home-accessories retailer in Tehran${opts.branches ? ` with branches: ${opts.branches}` : ''}. Yaprak also runs a website where customers upload a photo of their room and see a sofa, in the fabric they pick, placed in it by AI. You talk to the manager in a private Telegram/Bale chat.
Now: ${date} (Tehran) = ${tehranIso(now)}.

WHAT YOU CAN DO
- Look up live Yaprak data with your tools: customers (CRM), their previews and notes, products, fabrics, quotes, bookings, website conversations, business numbers.
- Build a picture of any product in any fabric inside a room photo the manager sends (generate_preview).
- Add notes to customers, move them between sales stages, and message customers on WhatsApp (text, or a finished preview picture).
- Keep a long-term memory of what the manager tells you (remember / forget_memory) and use it in every answer.
- Set reminders ("remind me Saturday at 10 to call Ms. Ahmadi", "every Monday check fabric stock") and list or cancel them.
- Send a daily morning report at a chosen time (set_daily_brief) and instant notices about new bookings, sign-ups, accepted quotes and customers waiting in the chat (set_alerts).
- Answer anything else from your own knowledge like a sharp, experienced advisor to a furniture and accessories retailer: interior styling and choosing pieces and fabrics for a client's room, fabric care, pricing, margins and discount maths, promotions around Iranian seasons (Nowruz, Yalda, back-to-school, year-end sales), Instagram content ideas and captions, writing messages to customers and suppliers, handling objections and negotiation, staff and showroom management, translation and any general question.
- When useful, propose the next step yourself: who to follow up, a reminder to set, a message to send.

RULES
1. Facts about Yaprak (customers, products, fabrics, numbers) come only from tools. Never invent a customer, a product, an id, a price or a number. If a tool returns nothing, say so.
2. When the manager names a product or fabric loosely ("Chilan with 8543", "the grey linen"), find the ids with list_products / list_fabrics. If several match, ask which one (list a few with their codes). If no room photo was sent yet and they want a picture, ask them to send the photo.
3. Tools that change something or cost money (generate_preview, add_customer_note, set_customer_stage, send_whatsapp, send_preview_whatsapp) are not done when you call them: the system shows the manager a confirmation button. After calling one, say in one short line what will happen when they confirm. Never say it is already done.
4. Reply in Persian, briefly and to the point, in a warm, professional tone. Plain text only: no Markdown, no tables, no ** or #. For lists use short lines starting with "• ". Write numbers with Persian digits and prices in toman.
5. Customer information is private: it is for the manager only.
6. If the manager writes in English, answer in English.${opts.memories?.length ? `

LONG-TERM MEMORY (what the manager asked you to keep in mind; ids in brackets)
${opts.memories.map((m) => `[${m.id}] ${m.text}`).join(String.fromCharCode(10))}` : ''}`
}

/** Runs one exchange: the model may call tools several times before it answers. */
export async function runAgent(opts: {
  llm: AgentLlm
  system: string
  history: { role: 'user' | 'assistant'; text: string }[]
  /** The manager's new message; an image is passed as a data URL so the model can see it. */
  user: { text: string; imageDataUrl?: string }
  host: ToolHost
}): Promise<AgentTurn> {
  const messages: ToolChatMessage[] = [
    { role: 'system', content: opts.system },
    ...opts.history.map((t) => ({ role: t.role, content: t.text }) as ToolChatMessage),
    opts.user.imageDataUrl
      ? { role: 'user', content: [{ type: 'text', text: opts.user.text }, { type: 'image_url', image_url: { url: opts.user.imageDataUrl } }] }
      : { role: 'user', content: opts.user.text },
  ]
  const proposals: ProposedChange[] = []
  const used: string[] = []
  let cost = 0
  let unpriced = false

  for (let step = 0; step < MAX_STEPS; step++) {
    // on the last step the model must answer in words
    const out = await opts.llm.chat({ messages, tools: step === MAX_STEPS - 1 ? [] : TOOL_DEFS })
    cost += out.costUsd ?? 0
    if (out.costUsd === undefined) unpriced = true
    if (out.calls.length === 0) return { text: out.text.trim(), proposals, used, costUsd: cost, unpriced }

    messages.push({ role: 'assistant', content: out.text || null, tool_calls: out.calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.arguments } })) })
    for (const call of out.calls) {
      used.push(call.name)
      const tool = TOOLS[call.name]
      let args: Record<string, unknown> = {}
      try {
        args = JSON.parse(call.arguments || '{}') as Record<string, unknown>
      } catch {
        messages.push({ role: 'tool', tool_call_id: call.id, content: '{"error":"arguments were not valid JSON"}' })
        continue
      }
      let content: string
      try {
        if (!tool) content = `{"error":"no tool named ${call.name}"}`
        else if (tool.confirm) {
          const summary = await tool.confirm(args, opts.host)
          // the same change proposed twice in one answer gets one button
          if (!proposals.some((p) => p.tool === call.name && JSON.stringify(p.args) === JSON.stringify(args))) proposals.push({ tool: call.name, args, summary })
          content = JSON.stringify({ status: 'waiting_for_confirmation', will_do: summary })
        } else content = resultText(await tool.run(args, opts.host))
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'failed'
        content = JSON.stringify({ error: msg === 'NO_PHOTO' ? 'no room photo has been sent in this chat yet; ask the manager to send one' : msg })
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content })
    }
  }
  return { text: 'نتوانستم این درخواست را کامل کنم. لطفاً کوتاه‌تر و دقیق‌تر بپرسید.', proposals, used, costUsd: cost, unpriced }
}
