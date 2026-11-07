/**
 * Live trial of the step-by-step pictures through the real job pipeline (the same code the customer app calls):
 *
 *   node --env-file=../.env --import tsx scripts/step-trial.ts <out-dir> [steps.json] [--dry] [--res=1K|2K]
 *
 * Steps run in order, each on the picture of the step before it (the first is a place on the room photo). Every step's
 * prompt, image order and picture are saved under <out-dir>, with summary.json. --dry saves the prompts only and makes
 * no picture (free). Costs real money otherwise: one picture per step, one attempt each. Reads OPENROUTER_API_KEY.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { loadConfig } from '../src/config'
import { createDb } from '../src/db/store'
import { ProviderError } from '../src/generation/providers/types'
import type { ProviderRequest } from '../src/generation/providers/types'
import { buildApp } from '../src/server'
import { DynamicImageProvider } from '../src/settings'
import { createLocalStorage } from '../src/storage'

interface Step { action: 'place' | 'add' | 'fabric' | 'remove' | 'edit'; productId?: string; fabricId?: string; piece?: number; mirror?: boolean; keepExisting?: boolean; instruction?: string; spot?: { x: number; y: number } }

const DEFAULT: { room: string; steps: Step[] } = {
  room: 'room-studio.jpg',
  steps: [
    { action: 'place', productId: 'prd-kia-l', fabricId: 'fab-7855' },
    { action: 'add', productId: 'prd-elf', fabricId: 'fab-8541' },
  ],
}

const args = process.argv.slice(2)
const dry = args.includes('--dry')
const res = args.find((a) => a.startsWith('--res='))?.slice(6) ?? '1K'
const [outArg, stepsArg] = args.filter((a) => !a.startsWith('--'))
if (!outArg || !process.env.OPENROUTER_API_KEY) {
  console.error('Usage: scripts/step-trial.ts <out-dir> [steps.json] [--dry] [--res=1K|2K]  (needs OPENROUTER_API_KEY)')
  process.exit(1)
}
const out = path.resolve(outArg)
await mkdir(out, { recursive: true })
const plan: typeof DEFAULT = stepsArg ? JSON.parse(await readFile(stepsArg, 'utf8')) : DEFAULT

const config = loadConfig({
  ...process.env,
  NODE_ENV: 'development', DATA_DIR: out, ADMIN_EMAIL: 'trial@yaprak.test', ADMIN_PASSWORD: 'trial-password-123', JWT_SECRET: 't'.repeat(40),
  FREE_GENERATIONS: '1000', REQUIRE_COMPLETE_CATALOG: 'false', GENERATION_MAX_ATTEMPTS: '1', GENERATION_CONCURRENCY: '1',
} as NodeJS.ProcessEnv)
const db = await createDb()
const { app, jobs } = await buildApp({ config, db, storage: createLocalStorage(out) })

// what each step sent; with --dry nothing reaches the model
const sent: ProviderRequest[] = []
const generate = DynamicImageProvider.prototype.generate
DynamicImageProvider.prototype.generate = function (req) {
  sent.push(req)
  return dry ? Promise.reject(new ProviderError('INVALID_REQUEST', 'dry run')) : generate.call(this, req)
}

const token = (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: config.ADMIN_EMAIL, password: config.ADMIN_PASSWORD } })).json().token as string
await app.inject({ method: 'PUT', url: '/api/admin/settings', headers: { authorization: `Bearer ${token}` }, payload: { openrouter: { resolution: res } } })

const CLIENT = { 'x-client-id': 'client-step-trial' }
const room = await readFile(path.join(config.assetsDir, 'images', plan.room))
const boundary = '----trial' + Math.random().toString(16).slice(2)
const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="room.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), room, Buffer.from(`\r\n--${boundary}--\r\n`)])
const roomPhotoId = (await app.inject({ method: 'POST', url: '/api/uploads', payload: body, headers: { ...CLIENT, 'content-type': `multipart/form-data; boundary=${boundary}` } })).json().id as string
await writeFile(path.join(out, 'room.jpg'), room)

const summary: object[] = []
let parent: { id: string; productId: string; fabricId?: string } | undefined
for (const [i, s] of plan.steps.entries()) {
  const n = i + 1
  const payload = { roomPhotoId, productId: s.productId ?? parent?.productId, fabricId: s.fabricId ?? (s.action === 'place' ? undefined : parent?.fabricId), action: s.action, parentJobId: parent?.id, piece: s.piece, mirror: s.mirror, keepExisting: s.keepExisting, instruction: s.instruction, spot: s.spot }
  const before = sent.length
  const r = await app.inject({ method: 'POST', url: '/api/generations', headers: CLIENT, payload })
  if (r.statusCode !== 202) {
    console.log(`${n}. ${s.action}: refused ${r.body}`)
    summary.push({ step: n, action: s.action, refused: r.json() })
    break
  }
  await jobs.idle()
  const job = db.generations.get(r.json().id)!
  const req = sent[before]
  if (req) await writeFile(path.join(out, `${n}-${s.action}-prompt.txt`), `${req.images.map((im, k) => `${k + 1}: ${im.role}`).join('\n')}\n\n${req.prompt}`)
  if (job.result) await writeFile(path.join(out, `${n}-${s.action}.jpg`), await readFile(path.join(out, 'files', job.result.imageUrl.replace(/^\/files\//, ''))))
  const line = { step: n, action: s.action, status: dry ? 'dry' : job.status, seconds: job.result ? Math.round(job.result.durationMs / 1000) : null, costUsd: job.result?.costUsd ?? null, model: job.result?.model ?? null, pieces: job.scene?.pieces.map((p) => p.product.name), error: dry ? null : job.error }
  summary.push(line)
  console.log(`${n}. ${s.action}: ${line.status}${job.result ? ` in ${line.seconds}s, $${job.result.costUsd ?? '?'}` : ''} · ${line.pieces?.join(' + ')}${job.error && !dry ? ` · ${job.error.code}: ${job.error.detail ?? job.error.message}` : ''}`)
  if (!job.result) {
    if (!dry) break
    // a dry run has no picture to build on: the next step is checked against a stand-in
    db.generations.upsert({ ...job, status: 'succeeded', result: { imageUrl: job.roomPhotoUrl, width: 1, height: 1, model: 'dry', promptVersion: '', durationMs: 0 } })
  }
  parent = { id: job.id, productId: job.scene?.pieces[0]?.product.id ?? s.productId!, fabricId: job.scene?.pieces[0]?.fabric?.id }
}
await writeFile(path.join(out, 'summary.json'), JSON.stringify(summary, null, 2))
await app.close()
