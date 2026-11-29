/**
 * Lightweight 3D floor-plane perspective math for customer room photos.
 *
 * World coordinates follow Three.js conventions (metres):
 * - Floor plane is Y = 0.
 * - Camera stands at (0, camH, 0), looking toward -Z, pitched down according to the image's horizon line.
 * - +X is to the right, -Z goes deeper into the room.
 * - Turn angle follows SpotLayer (0° = facing away into -Z, 90° = right +X, 180° = facing camera +Z, 270° = left -X).
 */

export interface WallObservation {
  side: 'back' | 'left' | 'right'
  description: string
}

export interface RoomPerspective {
  /** Vertical position of the eye-level horizon line as % from top of the image (10..80). */
  horizonPct: number
  /** Estimated lens height above the floor in cm (60..250). */
  cameraHeightCm: number
  /** Estimated vertical field of view in degrees (25..80). */
  fovDeg: number
  /** Top-down angle of the main rear wall relative to camera (-45..45 deg; + = closer on the right, deeper on the left). */
  mainWallAngleDeg: number
  /** Highest visible floor/wall baseboard line in the centre as % from top (15..85). */
  floorTopPct?: number
  /** Visible walls and how their baseboards recede in perspective. */
  walls?: WallObservation[]
}

export const DEFAULT_PERSPECTIVE: RoomPerspective = {
  horizonPct: 42,
  cameraHeightCm: 135,
  fovDeg: 48,
  mainWallAngleDeg: 0,
}

export interface FloorPoint {
  /** Horizontal offset on the floor in metres (+ right, - left). */
  xM: number
  /** Depth coordinate in metres (negative = in front of camera). */
  zM: number
  /** Horizontal ground distance from the camera in metres. */
  distanceM: number
}

export interface ProjectedFootprint {
  /** 4 corners in image-normalised coordinates [0..1]: backLeft, backRight, frontRight, frontLeft. */
  corners: { x: number; y: number }[]
  /** Midpoint of the front edge (where the seat faces). */
  frontCenter: { x: number; y: number }
  /** Midpoint of the back edge (where the backrest sits). */
  backCenter: { x: number; y: number }
  /** Estimated distance of the piece's centre from the camera in metres. */
  distanceM: number
}

const rad = (deg: number) => (deg * Math.PI) / 180
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

function cameraParams(aspect: number, p?: Partial<RoomPerspective>) {
  const horizonY = clamp((p?.horizonPct ?? DEFAULT_PERSPECTIVE.horizonPct) / 100, 0.1, 0.8)
  const camH = clamp((p?.cameraHeightCm ?? DEFAULT_PERSPECTIVE.cameraHeightCm) / 100, 0.6, 2.5)
  const vFov = rad(clamp(p?.fovDeg ?? DEFAULT_PERSPECTIVE.fovDeg, 25, 80))
  const fy = 0.5 / Math.tan(vFov / 2)
  // horizon line (world dir.y = 0) projects to horizonY on the image
  const pitch = -Math.atan((0.5 - horizonY) / fy)
  return { aspect: Math.max(0.3, aspect), horizonY, camH, fy, pitch, cosP: Math.cos(pitch), sinP: Math.sin(pitch) }
}

/** Projects a normalised image spot (x, y in 0..1) onto the Y=0 floor plane, clamped to a realistic room depth. */
export function projectSpotToFloor(spot: { x: number; y: number }, aspect: number, perspective?: Partial<RoomPerspective>): FloorPoint {
  const c = cameraParams(aspect, perspective)
  // keep the ray below the horizon line so it always hits the floor at a realistic room depth
  const safeY = clamp(spot.y, c.horizonY + 0.06, 0.99)
  const dx = ((spot.x - 0.5) / c.fy) * c.aspect
  const dy = (0.5 - safeY) / c.fy
  const dz = -1

  // camera space -> world space via Rx(pitch)
  const wy = dy * c.cosP - dz * c.sinP
  const wz = dy * c.sinP + dz * c.cosP
  const t = wy < -0.02 ? -c.camH / wy : 10
  let xM = t * dx
  let zM = t * wz

  const rawDist = Math.hypot(xM, zM)
  const maxDist = 9.5
  const minDist = 1.0
  if (rawDist > maxDist) {
    const k = maxDist / rawDist
    xM *= k
    zM *= k
  } else if (rawDist < minDist && rawDist > 1e-4) {
    const k = minDist / rawDist
    xM *= k
    zM *= k
  }

  return { xM, zM, distanceM: Math.hypot(xM, zM) }
}

function projectWorldPoint(wx: number, wy: number, wz: number, c: ReturnType<typeof cameraParams>): { x: number; y: number } | null {
  const rx = wx
  const ry = wy - c.camH
  const rz = wz
  // world space -> camera space via Rx(-pitch)
  const cx = rx
  const cy = ry * c.cosP + rz * c.sinP
  const cz = -ry * c.sinP + rz * c.cosP
  if (cz >= -0.15) return null
  return {
    x: 0.5 + (cx / -cz) * (c.fy / c.aspect),
    y: 0.5 - (cy / -cz) * c.fy,
  }
}

/**
 * Projects a piece's real floor footprint (width x depth in cm) onto the photo around `spot`.
 * When `spot.turn` is omitted, aligns the piece parallel to the room's main rear wall facing the room.
 * Returns null if any corner falls behind the camera or if dimensions are unusable.
 */
export function projectSofaFootprint(
  spot: { x: number; y: number; turn?: number },
  dimensions: { width: number; depth: number },
  aspect: number,
  perspective?: Partial<RoomPerspective>
): ProjectedFootprint | null {
  if (!(dimensions.width > 10 && dimensions.depth > 10)) return null
  const c = cameraParams(aspect, perspective)
  const floor = projectSpotToFloor(spot, aspect, perspective)
  const wallAngle = perspective?.mainWallAngleDeg ?? DEFAULT_PERSPECTIVE.mainWallAngleDeg
  const turnDeg = spot.turn !== undefined ? spot.turn : 180 + wallAngle
  const t = rad(turnDeg)

  // F points in the direction the front/seat faces; R points across the piece's width
  const fx = Math.sin(t)
  const fz = -Math.cos(t)
  const rx = Math.cos(t)
  const rz = Math.sin(t)

  const hw = clamp(dimensions.width, 30, 600) / 200
  const hd = clamp(dimensions.depth, 30, 600) / 200

  const worldCorners: [number, number][] = [
    [floor.xM - hw * rx - hd * fx, floor.zM - hw * rz - hd * fz], // backLeft
    [floor.xM + hw * rx - hd * fx, floor.zM + hw * rz - hd * fz], // backRight
    [floor.xM + hw * rx + hd * fx, floor.zM + hw * rz + hd * fz], // frontRight
    [floor.xM - hw * rx + hd * fx, floor.zM - hw * rz + hd * fz], // frontLeft
  ]

  const corners: { x: number; y: number }[] = []
  for (const [wx, wz] of worldCorners) {
    const pt = projectWorldPoint(wx, 0, wz, c)
    if (!pt) return null
    corners.push(pt)
  }

  const frontCenter = { x: (corners[2]!.x + corners[3]!.x) / 2, y: (corners[2]!.y + corners[3]!.y) / 2 }
  const backCenter = { x: (corners[0]!.x + corners[1]!.x) / 2, y: (corners[0]!.y + corners[1]!.y) / 2 }

  return { corners, frontCenter, backCenter, distanceM: floor.distanceM }
}

/** Short English description of the room's perspective and visible walls for the image prompt. */
export function perspectiveSummary(p: RoomPerspective): string {
  const parts: string[] = [
    `horizon at ~${Math.round(p.horizonPct)}% from top`,
    `camera ~${Math.round(p.cameraHeightCm)} cm high`,
  ]
  const wallAngle = Math.round(p.mainWallAngleDeg)
  if (Math.abs(wallAngle) >= 4) {
    const tilt = wallAngle > 0 ? 'closer on the right and receding deeper to the left' : 'closer on the left and receding deeper to the right'
    parts.push(`main rear wall angled ~${Math.abs(wallAngle)}° (${tilt})`)
  } else {
    parts.push('main rear wall nearly parallel to the camera')
  }
  if (p.floorTopPct) parts.push(`rear baseboard near ${Math.round(p.floorTopPct)}% from top`)
  const wallNotes = (p.walls ?? [])
    .map((w) => `${w.side} wall: ${w.description}`)
    .join('; ')
  return `Perspective & walls: ${parts.join(', ')}.${wallNotes ? ` Walls observed: ${wallNotes}.` : ''} Align all furniture edges, legs and shadows strictly to these vanishing lines and wall baseboards.`
}
