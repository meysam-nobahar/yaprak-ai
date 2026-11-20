import { useProjectStore } from '@/store/project.store'
import { sceneOf } from '@/lib/scene'
import { toFa } from '@/utils/format'
import type { Fabric, Product } from '@/types/models'
import type { SavedProject } from '@/types/journey'

/** A project's name says what is in the room, never a placeholder such as «پروژهٔ جدید». */
export function projectTitle(productName?: string, fabricName?: string, pieces = 1): string {
  if (!productName) return 'اتاق بدون مبل'
  const more = pieces > 1 ? ` و ${toFa(pieces - 1)} مبل دیگر` : ''
  return `${productName}${fabricName ? ` با پارچهٔ ${fabricName}` : ''}${more}`
}

/**
 * The room as it stands now, ready to keep: the latest picture (or the room photo before any picture), its sofa and
 * cloth, and how many versions it took. A photo only this browser can open (a blob address) is not kept.
 */
export function currentProject(catalog: { products?: Product[] | null; fabrics?: Fabric[] | null }): SavedProject {
  const s = useProjectStore.getState()
  const latest = [...s.results].sort((a, b) => b.versionNumber - a.versionNumber)[0]
  const pieces = latest ? sceneOf(latest) : []
  const productId = pieces[0]?.productId ?? latest?.productId ?? s.productId
  const fabricId = pieces[0]?.fabricId ?? latest?.fabricId ?? s.fabricId
  const product = catalog.products?.find((p) => p.id === productId)
  const fabric = catalog.fabrics?.find((f) => f.id === fabricId)
  const productName = product?.name ?? pieces[0]?.productName ?? latest?.productName
  const fabricName = fabric?.name ?? pieces[0]?.fabricName ?? latest?.fabricName
  const roomUrl = s.photo?.uploadUrl ?? (s.photo && !s.photo.url.startsWith('blob:') ? s.photo.url : '')
  return {
    id: s.projectId,
    title: projectTitle(productName, fabricName, Math.max(1, pieces.length)),
    imageUrl: latest?.imageUrl ?? roomUrl,
    productName,
    fabricName,
    fabricHex: fabric?.hex ?? latest?.fabricHex,
    pieces: Math.max(pieces.length, productName ? 1 : 0),
    versions: s.results.length,
    resumePath: latest ? '/result' : '/studio',
    savedAt: new Date().toISOString(),
  }
}
