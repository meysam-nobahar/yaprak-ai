/**
 * Builds the fabric catalog from a folder of photos.
 *
 *   node scripts/import-fabrics.mjs "C:/Users/hp/laramob_images_clean"
 *
 * Every sub-folder is one fabric. The folder name is the fabric code (8541). The file names carry the rest:
 *   8541_مدلین_806_1.jpg      → name "مدلین", shade "806"
 *   8780_کالیته_ساده_آبشاری_ونکوور_1.jpg → name "کالیته ساده آبشاری", shade "ونکوور"
 * The first .jpg of each folder is the flat, front-on photo of the cloth: the only one kept (it shows weave, pattern and scale, which is what the image model copies; the draped and twisted shots and the .png product renders add nothing for that);
 * the .png files are product renders and are not used.
 * The first .png of each folder (the cloth on a pouf) becomes render.webp: it is shown next to the texture in the customer's catalog.
 * Output: resized textures, a 320 px thumb.jpg for the grid and the render in ../yaprak-studio/public/images/fabrics/<code>/ and fabrics.json for the API and the offline demo.
 */
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const SRC = process.argv[2]
if (!SRC) {
  console.error('Usage: node scripts/import-fabrics.mjs <folder with one sub-folder per fabric>')
  process.exit(1)
}
const here = path.dirname(fileURLToPath(import.meta.url))
const OUT_IMG = path.resolve(here, '../../yaprak-studio/public/images/fabrics')
const OUT_API = path.resolve(here, '../src/db/fabrics.json')
const OUT_WEB = path.resolve(here, '../../yaprak-studio/src/data/fabrics.json')

/** Latin slug of each collection (the id), kept stable so re-importing does not change ids. */
const SLUG = { اوتاوا: 'ottawa', مدلین: 'madeline', استیون: 'steven', اطلس: 'atlas', تریشا: 'tricia', زلدا: 'zelda', ساکورا: 'sakura', فرانسیس: 'francis', دنیس: 'denis', 'کالیته ساده آبشاری': 'calite-abshari' }
const toFa = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])

/** Splits "8541_مدلین_806_1" into its parts. */
function parse(file) {
  const parts = path.parse(file).name.split('_')
  const code = parts.shift()
  const index = Number(parts.pop())
  const shade = parts.at(-1)
  const numericShade = /^\d+$/.test(shade ?? '')
  const name = (numericShade ? parts.slice(0, -1) : parts.slice(0, -1)).join(' ')
  return { code, index, name, shade: shade ?? '', numericShade }
}

const hex = (r, g, b) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/** Average colour of the middle of the photo, and 1..5 lightness / warmth scores read from it. */
async function colour(file) {
  const { data } = await sharp(file).resize(64, 64, { fit: 'cover' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let r = 0
  let g = 0
  let b = 0
  const n = data.length / 3
  for (let i = 0; i < data.length; i += 3) {
    r += data[i]
    g += data[i + 1]
    b += data[i + 2]
  }
  r /= n
  g /= n
  b /= n
  const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  const lightness = Math.min(5, Math.max(1, Math.round(1 + luma * 4.4)))
  const warmth = Math.min(5, Math.max(1, Math.round(3 + ((r - b) / 255) * 6)))
  return { hex: hex(r, g, b), lightness, warmth }
}

const folders = (await readdir(SRC, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort((a, b) => Number(a) - Number(b))
await rm(OUT_IMG, { recursive: true, force: true })

const fabrics = []
const collections = new Map()
const problems = []

for (const code of folders) {
  const files = (await readdir(path.join(SRC, code))).filter((f) => /\.jpe?g$/i.test(f))
  if (files.length === 0) {
    problems.push(`${code}: no texture photo (.jpg)`)
    continue
  }
  const parsed = files.map((f) => ({ f, ...parse(f) })).sort((a, b) => a.index - b.index)
  const first = parsed[0]
  if (first.code !== code) problems.push(`${code}: file prefix ${first.code} differs from the folder name`)
  const collectionName = first.name
  const slug = SLUG[collectionName]
  if (!slug) {
    problems.push(`${code}: unknown collection name "${collectionName}"`)
    continue
  }
  const shade = first.numericShade ? toFa(first.shade) : first.shade
  const displayName = `${collectionName} ${shade}`.trim()

  const textures = []
  await mkdir(path.join(OUT_IMG, code), { recursive: true })
  for (const [i, p] of parsed.slice(0, 1).entries()) {
    const out = path.join(OUT_IMG, code, `${i + 1}.jpg`)
    await sharp(path.join(SRC, code, p.f)).rotate().resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toFile(out)
    textures.push(`/images/fabrics/${code}/${i + 1}.jpg`)
  }
  await sharp(path.join(OUT_IMG, code, '1.jpg')).resize(320, 320, { fit: 'cover' }).jpeg({ quality: 78, mozjpeg: true }).toFile(path.join(OUT_IMG, code, 'thumb.jpg'))
  const gallery = []
  const renderSrc = (await readdir(path.join(SRC, code))).filter((f) => /.png$/i.test(f)).sort((a, b) => parse(a).index - parse(b).index)[0]
  if (renderSrc) {
    await sharp(path.join(SRC, code, renderSrc)).resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(OUT_IMG, code, 'render.webp'))
    gallery.push(`/images/fabrics/${code}/render.webp`)
  }
  const c = await colour(path.join(OUT_IMG, code, '1.jpg'))

  const id = `col-${slug}`
  if (!collections.has(id)) collections.set(id, { id, name: collectionName, description: `رنگ‌ها و بافت‌های ${collectionName}.`, cover: textures[0] })
  fabrics.push({ id: `fab-${code}`, name: displayName, code, hex: c.hex, collectionId: id, textures, ...(gallery.length ? { gallery } : {}), properties: { durability: 4, lightness: c.lightness, warmth: c.warmth } })
}

const body = JSON.stringify({ collections: [...collections.values()], fabrics }, null, 2) + '\n'
await writeFile(OUT_API, body)
await writeFile(OUT_WEB, body)
console.log(`${fabrics.length} fabrics in ${collections.size} collections`)
for (const p of problems) console.log('PROBLEM', p)
