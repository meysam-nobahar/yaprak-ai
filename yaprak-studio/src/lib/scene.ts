import type { GenerationRequest, GenerationResult, ScenePiece } from '@/types/journey'

/** Most pieces one picture holds (the server refuses more). */
export const MAX_SCENE_PIECES = 6

/** The pieces in a version; one from before steps holds the one piece it was built with. */
export function sceneOf(r: GenerationResult): ScenePiece[] {
  if (r.scene?.length) return r.scene
  return [{ productId: r.productId, productName: r.productName, fabricId: r.fabricId || null, fabricName: r.fabricName, fabricHex: r.fabricHex }]
}

/** What a step leaves in the picture: the server says so; the offline mock works it out the same way. */
export function nextScene(request: GenerationRequest): ScenePiece[] {
  const before = request.baseScene ?? []
  const piece: ScenePiece = { productId: request.productId, fabricId: request.fabricId || null, mirror: request.mirror }
  const at = request.piece ?? -1
  switch (request.action ?? 'place') {
    case 'place': return [piece]
    case 'add': return [...before, piece]
    case 'fabric': return before.map((p, i) => (i === at ? { ...p, fabricId: request.fabricId, fabricName: undefined, fabricHex: undefined } : p))
    case 'remove': return before.filter((_p, i) => i !== at)
    default: return before
  }
}

/** A short name for a version in the list: what that step did. */
export function stepLabel(r: GenerationResult, names: { product: string; fabric: string }): string {
  switch (r.action) {
    case 'add': return `افزودن ${names.product}`
    case 'fabric': return `پارچهٔ ${names.product}: ${names.fabric}`
    case 'remove': return `برداشتن ${names.product}`
    case 'edit': return 'تغییر دلخواه'
    default: return `${names.product} · ${names.fabric}`
  }
}
