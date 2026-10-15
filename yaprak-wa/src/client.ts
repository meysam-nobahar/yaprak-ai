import { DeliverError } from './gateway'
import type { GatewayState, Outgoing, WaClient } from './gateway'

/**
 * The real WhatsApp client, built on open-wa (https://github.com/open-wa/wa-automate-nodejs). It drives a headless
 * Chromium that is signed in to WhatsApp Web with the shop's second phone number.
 * NOTE: written from open-wa's documented API and not run against a live number; the first scan and first message are the live check.
 */
export async function createOpenWaClient(opts: { sessionId: string; sessionDir: string; chromePath?: string }): Promise<WaClient> {
  let state: GatewayState = 'starting'
  let phone: string | undefined
  let qr: string | undefined

  const wa = await import('@open-wa/wa-automate').catch(() => {
    throw new Error('@open-wa/wa-automate نصب نیست؛ `npm install` را (بدون --omit=optional) اجرا کنید.')
  })

  wa.ev.on('qr.**', (code: string) => {
    state = 'qr'
    qr = code.startsWith('data:') ? code : `data:image/png;base64,${code}`
  })

  const client = await wa.create({
    sessionId: opts.sessionId,
    sessionDataPath: opts.sessionDir,
    multiDevice: true,
    headless: true,
    qrTimeout: 0,
    authTimeout: 0,
    disableSpins: true,
    logConsole: false,
    killProcessOnBrowserClose: true,
    popup: false,
    ...(opts.chromePath ? { executablePath: opts.chromePath } : {}),
    chromiumArgs: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  } as never)

  const markConnected = async () => {
    state = 'connected'
    qr = undefined
    try {
      phone = String(await client.getHostNumber())
    } catch {
      /* the number is only shown in the panel */
    }
  }
  await markConnected()
  client.onStateChanged((s: string) => {
    if (s === 'CONNECTED') void markConnected()
    else if (s === 'CONFLICT') void client.forceRefocus()
    else if (s === 'UNPAIRED' || s === 'UNLAUNCHED') state = 'disconnected'
  })

  return {
    state: () => state,
    phone: () => phone,
    qr: () => qr,
    async deliver(m: Outgoing, getFile) {
      const chatId = `${m.to}@c.us` as `${number}@c.us`
      const status = (await client.checkNumberStatus(chatId)) as { numberExists?: boolean; status?: number }
      if (!status || status.numberExists === false || status.status === 404) throw new DeliverError('این شماره در واتس‌اپ نیست.', true)
      if (m.kind === 'image' && m.fileUrl) {
        const file = await getFile(m.fileUrl)
        await client.sendImage(chatId, `data:image/jpeg;base64,${file.toString('base64')}`, m.filename ?? 'yaprak.jpg', m.text)
      } else {
        await client.sendText(chatId, m.text)
      }
    },
  }
}
