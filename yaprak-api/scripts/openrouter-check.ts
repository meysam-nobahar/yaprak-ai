/**
 * Live check of the OpenRouter connection, from your own machine:
 *
 *   npm run openrouter:check                       key, credit, the curated models and what each accepts (free, no picture made)
 *   npm run openrouter:check -- --generate room.jpg sofa.jpg [model-id]
 *                                                   makes ONE real picture (costs a few cents) and saves it next to this file
 *
 * Reads OPENROUTER_API_KEY from .env (npm run loads it) or the environment.
 */
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { loadConfig } from '../src/config'
import { OpenRouterClient } from '../src/openrouter/client'
import { IMAGE_MODELS, DEFAULT_IMAGE_MODEL } from '../src/openrouter/catalog'
import { OpenRouterError } from '../src/openrouter/errors'
import { OpenRouterImageProvider } from '../src/openrouter/image-provider'
import sharp from 'sharp'

const config = loadConfig()
const key = config.OPENROUTER_API_KEY
if (!key) {
  console.error('OPENROUTER_API_KEY is not set (put it in yaprak-api/.env).')
  process.exit(1)
}
const client = new OpenRouterClient({ apiKey: key, baseUrl: config.OPENROUTER_BASE_URL, title: 'YAPRAK AI Studio (check)' })

try {
  const info = await client.keyInfo()
  console.log(`Key OK${info.label ? ` (${info.label})` : ''}. Used: $${info.usage.toFixed(2)}. Left: ${info.remaining === null ? 'no limit' : `$${info.remaining.toFixed(2)}`}.${info.isFreeTier ? ' FREE TIER: image models need credits.' : ''}`)
} catch (e) {
  console.error('Key check failed:', e instanceof OpenRouterError ? `${e.kind}: ${e.message}` : e)
  process.exit(1)
}

const caps = await client.imageModels()
console.log(`\nImage models OpenRouter lists: ${caps.size}\n`)
for (const m of IMAGE_MODELS) {
  const c = caps.get(m.id)
  console.log(`${c ? 'ok     ' : 'MISSING'} ${m.id.padEnd(36)} refs ${String(c?.maxReferences ?? '?').padEnd(3)} res [${c?.resolutions.join(' ') ?? ''}] ratios ${c?.aspectRatios.length ?? 0}${c?.qualities.length ? ` quality [${c.qualities.join(' ')}]` : ''}`)
}

const at = process.argv.indexOf('--generate')
if (at > 0) {
  const [roomPath, sofaPath, model = config.OPENROUTER_IMAGE_MODEL ?? DEFAULT_IMAGE_MODEL] = process.argv.slice(at + 1)
  if (!roomPath || !sofaPath) {
    console.error('\nUsage: --generate room.jpg sofa.jpg [model-id]')
    process.exit(1)
  }
  const room = await readFile(roomPath)
  const sofa = await readFile(sofaPath)
  const meta = await sharp(room).metadata()
  const provider = new OpenRouterImageProvider({ client, model, quality: 'auto', resolution: 'auto' })
  console.log(`\nGenerating with ${model} …`)
  const t = Date.now()
  try {
    const out = await provider.generate({
      prompt: 'Image 1 is a customer room photo. Image 2 shows a sofa. Edit image 1: place that exact sofa in the room, keep everything else unchanged, same camera and framing, photorealistic.',
      images: [{ role: 'room', mime: 'image/jpeg', data: room }, { role: 'product', mime: 'image/jpeg', data: sofa }],
      size: { width: meta.width ?? 1024, height: meta.height ?? 768 },
      timeoutMs: 180_000,
    })
    const file = path.resolve(`openrouter-check-${model.replace(/\W+/g, '-')}.png`)
    await writeFile(file, out.image)
    console.log(`Done in ${Math.round((Date.now() - t) / 1000)} s -> ${file}`)
  } catch (e) {
    console.error('Generation failed:', e instanceof Error ? e.message : e)
    process.exit(1)
  }
}
