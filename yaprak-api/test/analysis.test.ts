import { describe, expect, it } from 'vitest'
import { describeScene, parseScene } from '../src/generation/analysis'
import { buildPrompt, DEFAULT_TEMPLATE } from '../src/generation/prompts'

const RAW = '```json\n{"room":"living room, white walls, oak floor","light":"soft window light from the left","existingSeating":[{"kind":"sofa","position":"right","widthPctOfImage":46}],"bestSpot":{"position":"right","wallWidthCm":380,"basis":"door 90x205 cm"},"camera":"eye level, slightly from the left"}\n```'

describe('room measurement', () => {
  it('reads the model reply even inside code fences and with sloppy values', () => {
    const scene = parseScene(RAW)!
    expect(scene.existingSeating).toEqual([{ kind: 'sofa', position: 'right', widthPctOfImage: 46 }])
    expect(scene.bestSpot).toMatchObject({ position: 'right', wallWidthCm: 380 })
    expect(parseScene('no json here')).toBeNull()
    expect(parseScene('{"bestSpot":{"wallWidthCm":"wide"},"existingSeating":"none"}')!.bestSpot.wallWidthCm).toBe(0)
  })

  it('turns the real sofa size and the measured wall into a scale plan, and asks for the old sofa to be removed', () => {
    const text = describeScene(parseScene(RAW)!, { name: 'Toya', dimensions: { width: 285, depth: 167, height: 85 } })
    expect(text).toContain('REMOVED completely')
    expect(text).toContain('a sofa on the right (about 46% of the image width)')
    expect(text).toContain('the real sofa is 285 cm wide, 167 cm deep and 85 cm tall')
    expect(text).toContain('about 75% of that wall')
    expect(text).toContain('41% of an interior door')
  })

  it('keeps the true size but suggests no other place when the customer tapped the spot, and follows their answer about the old sofa', () => {
    const text = describeScene(parseScene(RAW)!, { name: 'Toya', dimensions: { width: 285, depth: 167, height: 85 } }, 'none', { spotChosen: true })
    expect(text).toContain('SCALE PLAN: the real sofa is 285 cm wide')
    expect(text).not.toContain('Best spot')
    expect(text).not.toContain('REMOVED')
  })

  it('never shrinks a sofa that is wider than the free wall', () => {
    const scene = parseScene(RAW)!
    scene.bestSpot.wallWidthCm = 200
    expect(describeScene(scene, { name: 'Liam', dimensions: { width: 412, depth: 0, height: 0 } })).toContain('never shrink it')
  })

  it('says so when the room has no sofa, and still builds a prompt that tells the model to remove sofas', () => {
    const none = describeScene({ room: 'bedroom', light: '', existingSeating: [], bestSpot: { position: '', wallWidthCm: 0, basis: '' }, camera: '' })
    expect(none).toContain('no sofa in the photo yet')
    const prompt = buildPrompt({
      product: { id: 'p', name: 'Toya', sku: 'X', category: 'sofa', seats: '', images: [], aiNotes: '' } as never,
      fabric: { id: 'f', name: 'Olive', hex: '#6B7A3A', properties: { durability: 3, lightness: 3, warmth: 3 }, images: [] } as never,
      productImageCount: 0, fabricImageCount: 0, roomAnalysis: describeScene(parseScene(RAW)!),
    }, `${DEFAULT_TEMPLATE}\n\n{{room_analysis}}`)
    expect(prompt.text).toContain('remove every sofa')
    expect(prompt.text).toContain('Existing seating that must be REMOVED')
  })

  it('parses wall angles and perspective safely and includes them even when spotChosen is true', () => {
    const withPersp = parseScene(JSON.stringify({
      room: 'living room',
      light: 'daylight',
      existingSeating: [],
      bestSpot: { position: 'back', wallWidthCm: 350, basis: 'window' },
      camera: 'standing',
      perspective: {
        horizonPct: 43,
        cameraHeightCm: 140,
        fovDeg: 52,
        mainWallAngleDeg: -14,
        floorTopPct: 51,
        walls: [
          { side: 'back', description: 'angled slightly away to the right' },
          { side: 'invalid', description: 'ignored' },
        ],
      },
    }))!
    expect(withPersp.perspective).toEqual({
      horizonPct: 43,
      cameraHeightCm: 140,
      fovDeg: 52,
      mainWallAngleDeg: -14,
      floorTopPct: 51,
      walls: [{ side: 'back', description: 'angled slightly away to the right' }],
    })

    const out = describeScene(withPersp, { name: 'Toya', dimensions: { width: 285, depth: 167, height: 85 } }, 'sofas', { spotChosen: true })
    expect(out).toContain('Perspective & walls:')
    expect(out).toContain('horizon at ~43%')
    expect(out).toContain('back wall: angled slightly away to the right')
    expect(out).not.toContain('Best spot')
  })
})
