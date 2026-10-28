import { Component, Suspense, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import type { ReactNode, Ref } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import { ContactShadows, Grid, Line, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import type { Fabric, Product } from '@/types/models'
import { MASK_COLORS } from '@/services/studio.service'
import type { StageTone, StudioCamera, StudioItem } from '@/services/studio.service'
import { footprint, proxyBlocks, sizeOf, turnToCamera } from './geometry'
import type { Part } from './geometry'

export interface PlacedItem extends StudioItem {
  product: Product
  fabric?: Fabric
}

export interface Region { x0: number; y0: number; x1: number; y1: number }

export interface CaptureResult {
  canvas: HTMLCanvasElement
  /** Per item, in the order given: its box in the picture (0-1), its turn to the camera and its distance. */
  measures: { itemId: string; region: Region; turn: number; distance: number }[]
}

export interface StudioCanvasHandle {
  /**
   * Draws the scene at an exact pixel size, off screen: "guide-proxy" = grey volumes, "guide-mask" = flat colours,
   * "base" = the empty stage without any piece. A room photo, when given, is painted underneath.
   */
  capture(opts: { mode: 'guide-proxy' | 'guide-mask' | 'base'; width: number; height: number; photo?: HTMLImageElement | null }): CaptureResult
}

interface Props {
  camera: StudioCamera
  items: PlacedItem[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  onChange: (id: string, patch: Partial<StudioItem>) => void
  /** Draws the empty studio around the pieces; absent on a room photo (the canvas is then transparent). */
  stage?: StageTone
  grid: boolean
  handle: Ref<StudioCanvasHandle>
}

const STAGE_COLOR: Record<StageTone, string> = { light: '#EEEAE3', warm: '#E5D8C4', stone: '#D4D2CC' }
const WOOD = '#6B5440'
const BODY = '#D9D3C7'
const SELECT = '#6B7650'
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const rad = (d: number) => (d * Math.PI) / 180

function colorOf(part: Part, fabric?: Fabric) {
  if (part === 'upholstery') return fabric?.hex ?? '#CFC8BB'
  return part === 'wood' ? WOOD : BODY
}

/** Follows the camera settings: the lens stands at (0, height, 0), turned by yaw, tilted by pitch. */
function Rig({ camera }: { camera: StudioCamera }) {
  const cam = useThree((s) => s.camera) as THREE.PerspectiveCamera
  useEffect(() => {
    cam.fov = camera.fov
    cam.near = 0.05
    cam.far = 200
    cam.position.set(0, camera.height, 0)
    cam.rotation.set(rad(camera.pitch), rad(camera.yaw), 0, 'YXZ')
    cam.updateProjectionMatrix()
  }, [cam, camera.fov, camera.height, camera.pitch, camera.yaw])
  return null
}

function Stage({ tone }: { tone: StageTone }) {
  const color = STAGE_COLOR[tone]
  return (
    <group userData={{ stage: true }}>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -6]} receiveShadow>
        <planeGeometry args={[40, 30]} />
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
      <mesh position={[0, 5, -9]}>
        <planeGeometry args={[40, 10]} />
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
    </group>
  )
}

/** The stand-in volume made from the product's size. */
function Blocks({ product, fabric }: { product: Product; fabric?: Fabric }) {
  const blocks = useMemo(() => proxyBlocks(product), [product])
  return (
    <>
      {blocks.map((b, i) => (
        <mesh key={i} position={b.pos} userData={{ part: b.part }} castShadow>
          <boxGeometry args={b.size} />
          <meshStandardMaterial color={colorOf(b.part, fabric)} roughness={0.85} />
        </mesh>
      ))}
    </>
  )
}

/** The uploaded model, stretched to the product's real width, depth and height, standing on the floor. */
function Model({ url, product }: { url: string; product: Product }) {
  const { scene } = useGLTF(url)
  const obj = useMemo(() => {
    const c = scene.clone(true)
    const box = new THREE.Box3().setFromObject(c)
    const size = box.getSize(new THREE.Vector3())
    const { w, d, h } = sizeOf(product)
    const s = new THREE.Vector3(size.x ? w / size.x : 1, size.y ? h / size.y : 1, size.z ? d / size.z : 1)
    // dimensions missing: keep the model's own proportions at the typical width
    if (sizeOf(product).typical) s.set(s.x, s.x, s.x)
    c.scale.copy(s)
    const center = box.getCenter(new THREE.Vector3())
    c.position.set(-center.x * s.x, -box.min.y * s.y, -center.z * s.z)
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) { o.userData.part = 'model'; o.castShadow = true }
    })
    return c
  }, [scene, product])
  return <primitive object={obj} />
}

class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

interface DragState { mode: 'move' | 'turn'; dx: number; dz: number }

function Piece({ item, index, selected, onSelect, onChange }: { item: PlacedItem; index: number; selected: boolean; onSelect: Props['onSelect']; onChange: Props['onChange'] }) {
  const drag = useRef<DragState | null>(null)
  const hit = useMemo(() => new THREE.Vector3(), [])
  const { w, d } = footprint(item.product)
  const blocks = <Blocks product={item.product} fabric={item.fabric} />
  const outline = useMemo(() => {
    const x = w / 2 + 0.06
    const z = d / 2 + 0.06
    return [[-x, 0.01, -z], [x, 0.01, -z], [x, 0.01, z], [-x, 0.01, z], [-x, 0.01, -z]] as [number, number, number][]
  }, [w, d])

  const start = (mode: DragState['mode']) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    onSelect(item.id)
    if (!e.ray.intersectPlane(floorPlane, hit)) return
    drag.current = { mode, dx: hit.x - item.x, dz: hit.z - item.z }
    ;(e.target as unknown as Element).setPointerCapture(e.pointerId)
  }
  const move = (e: ThreeEvent<PointerEvent>) => {
    const s = drag.current
    if (!s || !e.ray.intersectPlane(floorPlane, hit)) return
    e.stopPropagation()
    if (s.mode === 'move') {
      onChange(item.id, { x: +(hit.x - s.dx).toFixed(3), z: Math.min(-0.3, +(hit.z - s.dz).toFixed(3)) })
    } else {
      let deg = (Math.atan2(hit.x - item.x, hit.z - item.z) * 180) / Math.PI
      if (e.shiftKey) deg = Math.round(deg / 15) * 15
      onChange(item.id, { rotation: Math.round(deg) })
    }
  }
  const end = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return
    drag.current = null
    ;(e.target as unknown as Element).releasePointerCapture(e.pointerId)
  }

  return (
    <group position={[item.x, 0, item.z]} rotation-y={rad(item.rotation)} userData={{ piece: item.id, index }}>
      <group scale-x={item.mirror ? -1 : 1} userData={{ content: true }} onPointerDown={start('move')} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        {item.product.model3d ? (
          <ModelBoundary fallback={blocks}>
            <Suspense fallback={blocks}><Model url={item.product.model3d.url} product={item.product} /></Suspense>
          </ModelBoundary>
        ) : blocks}
      </group>
      {selected && (
        <group userData={{ helper: true }}>
          <Line points={outline} color={SELECT} lineWidth={2} dashed dashSize={0.12} gapSize={0.06} />
          {/* the turn handle sits in front of the piece; drag it around (Shift snaps to 15°) */}
          <Line points={[[0, 0.01, d / 2 + 0.06], [0, 0.01, d / 2 + 0.4]]} color={SELECT} lineWidth={2} />
          <mesh position={[0, 0.05, d / 2 + 0.48]} onPointerDown={start('turn')} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
            <sphereGeometry args={[0.09, 24, 16]} />
            <meshBasicMaterial color={SELECT} />
          </mesh>
        </group>
      )}
    </group>
  )
}

/** Gives the page a way to draw the scene at the photo's own size. */
function CaptureBridge({ handle, items, stage }: { handle: Ref<StudioCanvasHandle>; items: PlacedItem[]; stage?: StageTone }) {
  const { gl, scene, camera } = useThree()
  useImperativeHandle(handle, () => ({
    capture({ mode, width, height, photo }) {
      const cam = camera as THREE.PerspectiveCamera
      const size = gl.getSize(new THREE.Vector2())
      const ratio = gl.getPixelRatio()
      const aspect = cam.aspect

      // swap to the guide's look, hide handles, grid and shadows
      const restore: (() => void)[] = []
      const grey = new THREE.MeshStandardMaterial({ color: '#9C9C98', roughness: 0.9 })
      const flats: THREE.Material[] = []
      scene.traverse((o) => {
        if (o.userData.helper && o.visible) { o.visible = false; restore.push(() => { o.visible = true }) }
      })
      for (const group of scene.children.filter((c) => c.userData.piece)) {
        if (mode === 'base') { group.visible = false; restore.push(() => { group.visible = true }); continue }
        const flat = new THREE.MeshBasicMaterial({ color: MASK_COLORS[(group.userData.index as number) % MASK_COLORS.length] })
        flats.push(flat)
        group.traverse((o) => {
          const mesh = o as THREE.Mesh
          if (!mesh.isMesh || !mesh.userData.part) return
          const before = mesh.material
          mesh.material = mode === 'guide-mask' ? flat : grey
          restore.push(() => { mesh.material = before })
        })
      }

      gl.setPixelRatio(1)
      gl.setSize(width, height, false)
      cam.aspect = width / height
      cam.updateProjectionMatrix()
      gl.render(scene, cam)

      const out = document.createElement('canvas')
      out.width = width
      out.height = height
      const ctx = out.getContext('2d')!
      if (photo) ctx.drawImage(photo, 0, 0, width, height)
      else if (!stage) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, height) }
      ctx.drawImage(gl.domElement, 0, 0, width, height)

      // where each piece lands in this exact frame
      const measures = items.map((it) => {
        const group = scene.children.find((c) => c.userData.piece === it.id)
        const content = group?.children.find((c) => c.userData.content)
        const box = content ? new THREE.Box3().setFromObject(content) : new THREE.Box3()
        let x0 = 1, y0 = 1, x1 = 0, y1 = 0
        if (!box.isEmpty()) {
          for (const cx of [box.min.x, box.max.x]) for (const cy of [box.min.y, box.max.y]) for (const cz of [box.min.z, box.max.z]) {
            const p = new THREE.Vector3(cx, cy, cz).project(cam)
            const u = (p.x + 1) / 2
            const v = (1 - p.y) / 2
            x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v)
          }
        }
        const clamp = (n: number) => Math.min(1, Math.max(0, +n.toFixed(4)))
        return { itemId: it.id, region: { x0: clamp(x0), y0: clamp(y0), x1: clamp(x1), y1: clamp(y1) }, turn: Math.round(turnToCamera(it)), distance: +Math.hypot(it.x, it.z).toFixed(2) }
      })

      restore.forEach((r) => r())
      grey.dispose()
      flats.forEach((m) => m.dispose())
      gl.setPixelRatio(ratio)
      gl.setSize(size.x, size.y, false)
      cam.aspect = aspect
      cam.updateProjectionMatrix()
      gl.render(scene, cam)
      return { canvas: out, measures }
    },
  }), [gl, scene, camera, items, stage])
  return null
}

/** The 3D view: pieces stand on the floor plane and are dragged across it; the camera matches the photo. */
export function StudioCanvas({ camera, items, selectedId, onSelect, onChange, stage, grid, handle }: Props) {
  return (
    <Canvas
      gl={{ alpha: true, antialias: true, preserveDrawingBuffer: false }}
      dpr={[1, 2]}
      camera={{ fov: camera.fov, position: [0, camera.height, 0] }}
      onPointerMissed={() => onSelect(null)}
      className="touch-none"
    >
      <Rig camera={camera} />
      <hemisphereLight args={['#ffffff', '#b9b2a6', 0.9]} />
      <directionalLight position={[3, 6, 4]} intensity={1.6} />
      <directionalLight position={[-4, 3, 2]} intensity={0.4} />
      {stage && <Stage tone={stage} />}
      {grid && (
        <group userData={{ helper: true }}>
          <Grid position={[0, 0.01, 0]} infiniteGrid cellSize={1} cellThickness={1} cellColor="#A2AA83" sectionSize={5} sectionThickness={1.4} sectionColor="#6B7650" fadeDistance={30} fadeStrength={1.5} followCamera={false} />
        </group>
      )}
      <group userData={{ helper: true }}>
        <ContactShadows position={[0, 0.003, -5]} scale={24} blur={2.4} opacity={0.45} far={2} resolution={1024} frames={Infinity} />
      </group>
      {items.map((it, i) => (
        <Piece key={it.id} item={it} index={i} selected={it.id === selectedId} onSelect={onSelect} onChange={onChange} />
      ))}
      <CaptureBridge handle={handle} items={items} stage={stage} />
    </Canvas>
  )
}
