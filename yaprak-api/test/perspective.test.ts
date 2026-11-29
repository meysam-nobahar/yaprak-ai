import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { perspectiveSummary, projectSofaFootprint, projectSpotToFloor } from '../src/generation/perspective'
import { markSpot } from '../src/lib/image'

describe('floor-plane perspective projection', () => {
  it('places spots higher on the floor (nearer the horizon) deeper into the room', () => {
    const near = projectSpotToFloor({ x: 0.5, y: 0.85 }, 4 / 3)
    const far = projectSpotToFloor({ x: 0.5, y: 0.58 }, 4 / 3)
    expect(far.distanceM).toBeGreaterThan(near.distanceM)
    expect(near.zM).toBeLessThan(0)
    expect(far.zM).toBeLessThan(near.zM)
  })

  it('clamps spots above the horizon safely instead of producing infinite or negative depth', () => {
    const above = projectSpotToFloor({ x: 0.5, y: 0.1 }, 4 / 3, { horizonPct: 45 })
    expect(Number.isFinite(above.distanceM)).toBe(true)
    expect(above.distanceM).toBeGreaterThan(1)
    expect(above.distanceM).toBeLessThanOrEqual(9.6)
  })

  it('projects a smaller footprint in the image when the sofa is placed deeper into the room', () => {
    const dims = { width: 220, depth: 95 }
    const nearFp = projectSofaFootprint({ x: 0.5, y: 0.82, turn: 180 }, dims, 4 / 3)!
    const farFp = projectSofaFootprint({ x: 0.5, y: 0.58, turn: 180 }, dims, 4 / 3)!
    expect(nearFp).not.toBeNull()
    expect(farFp).not.toBeNull()
    const widthNear = Math.abs(nearFp.corners[3]!.x - nearFp.corners[2]!.x)
    const widthFar = Math.abs(farFp.corners[3]!.x - farFp.corners[2]!.x)
    expect(widthNear).toBeGreaterThan(widthFar)
    // foreshortening: front edge (closer to camera) spans wider on screen than back edge
    const backSpan = Math.abs(nearFp.corners[1]!.x - nearFp.corners[0]!.x)
    const frontSpan = Math.abs(nearFp.corners[2]!.x - nearFp.corners[3]!.x)
    expect(frontSpan).toBeGreaterThan(backSpan)
  })

  it('rotates the projected footprint according to mainWallAngleDeg when turn is omitted', () => {
    const straight = projectSofaFootprint({ x: 0.5, y: 0.7 }, { width: 220, depth: 95 }, 4 / 3, { mainWallAngleDeg: 0 })!
    const angled = projectSofaFootprint({ x: 0.5, y: 0.7 }, { width: 220, depth: 95 }, 4 / 3, { mainWallAngleDeg: 25 })!
    expect(Math.abs(straight.corners[0]!.y - straight.corners[1]!.y)).toBeLessThan(0.01)
    expect(Math.abs(angled.corners[0]!.y - angled.corners[1]!.y)).toBeGreaterThan(0.01)
  })

  it('renders a valid JPEG marker when dimensions and perspective are supplied', async () => {
    const base = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#ddd8ce' } }).jpeg().toBuffer()
    const marked = await markSpot(base, { x: 0.5, y: 0.7, turn: 135 }, 1024, {
      dimensions: { width: 240, depth: 100, height: 85 },
      perspective: { horizonPct: 44, cameraHeightCm: 130, fovDeg: 50, mainWallAngleDeg: -15 },
    })
    const meta = await sharp(marked).metadata()
    expect(meta.format).toBe('jpeg')
    expect(meta.width).toBe(800)
    expect(meta.height).toBe(600)
  })

  it('summarises wall tilt and observed walls clearly for the image prompt', () => {
    const text = perspectiveSummary({
      horizonPct: 44,
      cameraHeightCm: 130,
      fovDeg: 50,
      mainWallAngleDeg: 18,
      floorTopPct: 50,
      walls: [{ side: 'left', description: 'window wall receding to center' }],
    })
    expect(text).toContain('horizon at ~44%')
    expect(text).toContain('closer on the right')
    expect(text).toContain('left wall: window wall receding to center')
  })
})
