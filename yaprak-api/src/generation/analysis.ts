import type { EffectiveSettings } from '../settings'

const SYSTEM = `You examine a customer's interior photograph for a furniture-visualisation tool.
Reply in plain English with at most 5 short, factual sentences and no formatting. Cover, in this order:
1) room type and visible wall/floor materials; 2) direction and softness of the light (windows, lamps);
3) whether a sofa is already there and where; 4) the best free wall or spot for a sofa and roughly how wide it is
compared with doors or windows; 5) camera height and angle.
Only describe what is visible. Do not give opinions or advertising language.`

/**
 * Optional "vision pre-pass": a cheap multimodal model describes the room so the image prompt can be specific
 * about placement, light and scale. Any failure returns '' and the generation simply goes on without it.
 */
export async function analyzeRoom(room: Buffer, mime: string, settings: EffectiveSettings, fetchImpl: typeof fetch = fetch): Promise<string> {
  const { chat, analysis } = settings
  if (!analysis.enabled || !chat.apiKey) return ''
  try {
    const res = await fetchImpl(`${chat.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${chat.apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: analysis.model,
        max_tokens: 300,
        temperature: 0.2,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: [{ type: 'text', text: 'Describe this room photo.' }, { type: 'image_url', image_url: { url: `data:${mime};base64,${room.toString('base64')}` } }] },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) return ''
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    return (json.choices?.[0]?.message?.content ?? '').trim().slice(0, 800)
  } catch {
    return ''
  }
}
