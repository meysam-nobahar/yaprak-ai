import { describe, expect, it } from 'vitest'
import { nextScene, sceneOf, stepLabel } from '@/lib/scene'
import type { GenerationRequest, GenerationResult, ScenePiece } from '@/types/journey'

const room = { url: '/r.jpg', label: 'اتاق', isSample: true }
const base: ScenePiece[] = [
  { productId: 'kia', productName: 'کیا', fabricId: 'f1', fabricName: 'اوتاوا' },
  { productId: 'elf', productName: 'الف', fabricId: 'f2', fabricName: 'مدلین' },
]
const req = (over: Partial<GenerationRequest>): GenerationRequest => ({ productId: 'kia', fabricId: 'f1', notes: '', roomPhoto: room, baseScene: base, ...over })

describe('scene steps', () => {
  it('reads a version from before steps as its one piece', () => {
    const old: GenerationResult = { versionNumber: 1, imageUrl: '/x.jpg', processingSeconds: 1, productId: 'kia', fabricId: 'f1', notes: '', productName: 'کیا' }
    expect(sceneOf(old)).toEqual([{ productId: 'kia', productName: 'کیا', fabricId: 'f1', fabricName: undefined, fabricHex: undefined }])
  })

  it('places, adds, re-covers and removes the way the server does', () => {
    expect(nextScene(req({ action: 'place' })).map((p) => p.productId)).toEqual(['kia'])
    expect(nextScene(req({ action: 'add', productId: 'pouf', fabricId: 'f3' })).map((p) => p.productId)).toEqual(['kia', 'elf', 'pouf'])
    const recovered = nextScene(req({ action: 'fabric', piece: 1, productId: 'elf', fabricId: 'f9' }))
    expect(recovered[1]).toMatchObject({ productId: 'elf', fabricId: 'f9', fabricName: undefined })
    expect(recovered[0].fabricId).toBe('f1')
    expect(nextScene(req({ action: 'remove', piece: 0 })).map((p) => p.productId)).toEqual(['elf'])
    expect(nextScene(req({ action: 'edit', instruction: 'فرش رو بردار' }))).toEqual(base)
  })

  it('names each version by what it did', () => {
    const r = (action: GenerationResult['action']): GenerationResult => ({ versionNumber: 2, imageUrl: '/x.jpg', processingSeconds: 1, productId: 'elf', fabricId: 'f2', notes: '', action })
    const names = { product: 'الف', fabric: 'مدلین' }
    expect(stepLabel(r('place'), names)).toBe('الف · مدلین')
    expect(stepLabel(r('add'), names)).toBe('افزودن الف')
    expect(stepLabel(r('fabric'), names)).toBe('پارچهٔ الف: مدلین')
    expect(stepLabel(r('remove'), names)).toBe('برداشتن الف')
    expect(stepLabel(r('edit'), names)).toBe('تغییر دلخواه')
  })
})
