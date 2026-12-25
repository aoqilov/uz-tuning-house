import { Suspense, useEffect, useLayoutEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { matOf } from '../data'
import { STEER_PADDLES, STEER_RINGS, STEER_SHAPES, STEER_TOP_MATS, steerOpt, steerUrl } from '../steering'
import { activeCar, useCarStore } from '../store'
import { setSurface, surfaceLayer } from './surfaces'
import { toInner } from './optimize'

// BYD ruli. Geometriya — public/models/byd-steering.glb (tools/blender/make_byd_steering.py),
// mesh nomi — rol: steer_grip, steer_top, steer_trim... Materiallar shu yerda, UV — metrda.

const std = (o) => new THREE.MeshStandardMaterial({ envMapIntensity: 0.9, ...o })

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.flipY = false // glTF UV'si
  t.anisotropy = 8
  return t
}

// Tugma belgilari: chap yarmi — chap panel (kruiz), o'ng yarmi — o'ng panel (telefon, musiqa).
const iconsTexture = () =>
  canvasTex(1024, 512, (g) => {
    g.strokeStyle = g.fillStyle = '#fff'
    g.lineWidth = 5
    g.lineCap = g.lineJoin = 'round'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const X = [130, 378] // ustunlar
    const Y = [98, 254, 414] // qatorlar
    const at = (side, col, row, fn) => {
      g.save()
      g.translate(side * 512 + (row === 1 ? [92, 420][col] : X[col]), Y[row])
      g.beginPath()
      fn()
      g.stroke()
      g.restore()
    }
    const line = (...p) => p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    const text = (s, size, y = 0) => {
      g.font = `600 ${size}px "Segoe UI", Arial, sans-serif`
      g.fillText(s, 0, y)
    }
    // chap: tezlik cheklovchi, masofa, kruiz, +/−, yo'lak, avtoturargoh
    at(0, 0, 0, () => { g.arc(0, 6, 26, Math.PI * 0.85, Math.PI * 2.15); line([0, 6], [14, -10]) })
    at(0, 1, 0, () => { g.roundRect(-34, -8, 24, 20, 5); line([2, 14], [34, 14]); line([6, 2], [30, 2]); line([10, -10], [26, -10]) })
    at(0, 0, 1, () => { g.arc(0, 0, 24, 0, 7); g.moveTo(8, 0); g.arc(0, 0, 8, 0, 7); line([-24, 0], [-8, 0]); line([8, 0], [24, 0]) })
    at(0, 1, 1, () => { line([-12, -24], [12, -24]); line([0, -36], [0, -12]); line([-12, 24], [12, 24]) })
    at(0, 0, 2, () => { line([-26, 24], [-12, -24]); line([26, 24], [12, -24]); line([0, 20], [0, 8]); line([0, -6], [0, -18]) })
    at(0, 1, 2, () => { g.roundRect(-24, -24, 48, 48, 10); text('P', 34, 2) })
    // o'ng: telefon, mikrofon, oldingi/keyingi, menyu, rejim
    at(1, 0, 0, () => { g.moveTo(-22, -20); g.quadraticCurveTo(-20, 18, 20, 22); line([20, 22], [26, 8], [12, 0], [4, 7]); g.quadraticCurveTo(-6, 0, -8, -6); g.lineTo(0, -14); g.lineTo(-8, -28); g.lineTo(-22, -20) })
    at(1, 1, 0, () => { g.roundRect(-9, -28, 18, 34, 9); g.moveTo(-18, -4); g.arc(0, -4, 18, Math.PI, 0, true); line([0, 14], [0, 26]) })
    at(1, 0, 1, () => line([12, -20], [-14, 0], [12, 20], [12, -20]))
    at(1, 1, 1, () => line([-12, -20], [14, 0], [-12, 20], [-12, -20]))
    at(1, 0, 2, () => { for (const y of [-16, 0, 16]) line([-22, y], [22, y]) })
    at(1, 1, 2, () => text('MODE', 34))
  })

const decalTexture = () =>
  canvasTex(512, 256, (g, w) => {
    g.fillStyle = '#fff'
    g.textAlign = 'center'
    g.font = '600 74px "Segoe UI", Arial, sans-serif'
    g.fillText('AIRBAG', w / 2, 100)
  })

function createMaterials(m, aniso) {
  const skin = (o) => surfaceLayer(std(o), { thread: m.stitch.color, aniso })
  const icons = iconsTexture()
  const decal = decalTexture()
  // tashqi (logo) teksturasi PlaneGeometry uchun — glTF UV'sida teskari turadi
  const logo = m.logo.clone()
  for (const k of ['map', 'alphaMap']) {
    logo[k] = m.logo[k].clone()
    logo[k].flipY = false
    logo[k].needsUpdate = true
  }
  logo.polygonOffset = true
  logo.polygonOffsetFactor = -2
  const over = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }
  const lacquer = { clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1 }
  const carbon = surfaceLayer(new THREE.MeshPhysicalMaterial({ color: '#4a4e55', metalness: 0.2, ...lacquer }), { aniso })
  setSurface(carbon, 'carbon')
  const hub = skin({ color: '#1b1d20' })
  hub.roughness = 0.62
  const ring = std({ metalness: 1, roughness: 0.12, envMapIntensity: 1.2 })
  const paddle = std({ roughness: 0.32 })
  return {
    trims: {
      stock: new THREE.MeshPhysicalMaterial({ color: '#050506', roughness: 0.14, ...lacquer }),
      carbon,
      metal: std({ color: '#b9bec2', metalness: 1, roughness: 0.34 }),
      paint: new THREE.MeshPhysicalMaterial({ metalness: 0.2, roughness: 0.3, ...lacquer }),
    },
    by: {
      steer_grip: skin({ color: '#2f363f' }),
      steer_top: skin({ color: '#2f363f' }),
      steer_marker: skin({ color: '#d3101f' }),
      steer_stitch: std({ color: '#d9752c', roughness: 0.65 }),
      steer_hub: hub,
      steer_back: std({ color: '#0d0e10', roughness: 0.7 }),
      steer_insert: std({ color: '#34383c', roughness: 0.38, metalness: 0.5 }),
      steer_button: std({ color: '#15171a', roughness: 0.5 }),
      steer_roller: std({ color: '#2a2d31', roughness: 0.38, metalness: 0.4 }),
      steer_emblem: std({ color: '#050506', roughness: 0.12 }),
      steer_ring: ring,
      steer_paddle: paddle,
      steer_logo: logo,
      steer_icons: std({ color: '#dfe6ea', alphaMap: null, map: icons, emissive: '#ffffff', emissiveMap: icons, emissiveIntensity: 0.35, ...over }),
      steer_decal: std({ color: '#5b6268', map: decal, roughness: 0.7, ...over }),
    },
  }
}

const FLAT = new Set(['steer_logo', 'steer_icons', 'steer_decal'])

// Shakl almashganda yangi fayl yuklanguncha zavod ruli turadi (u mashina bilan birga yuklangan)
export function SteeringWheel({ m, cfg }) {
  const useStore = useCarStore()
  const shape = useStore((s) => s.build.steer.shape)
  const open = useStore((s) => s.shop.at(-1) === 'steering')
  const aniso = useThree((s) => s.gl.capabilities.getMaxAnisotropy())
  const mats = useMemo(() => createMaterials(m, aniso), [m, aniso])
  useEffect(() => {
    if (open) for (const id of Object.keys(STEER_SHAPES)) useGLTF.preload(steerUrl(cfg, id), '/draco/')
  }, [open, cfg])
  return (
    <Suspense fallback={<Wheel mats={mats} m={m} cfg={cfg} url={cfg.url} />}>
      <Wheel key={shape} mats={mats} m={m} cfg={cfg} url={steerUrl(cfg, shape)} />
    </Suspense>
  )
}

function Wheel({ mats, m, cfg, url }) {
  const useStore = useCarStore()
  const { scene } = useGLTF(url + useStore((st) => st.inst ?? ''), '/draco/')
  const car = useStore(activeCar)
  const meshes = useMemo(() => {
    const out = {}
    scene.traverse((o) => o.isMesh && (out[o.name] = o))
    return out
  }, [scene])
  const s = useStore((st) => st.build.steer)
  const gripMat = useStore((st) => matOf(st.build.salonMat, 'steering'))

  useLayoutEffect(() => {
    for (const [name, o] of Object.entries(meshes)) {
      if (mats.by[name]) o.material = mats.by[name]
      o.castShadow = !FLAT.has(name)
      o.receiveShadow = true
    }
  }, [meshes, mats])

  // Tanlangan "tovar"lar — darhol almashadi
  useEffect(() => {
    meshes.steer_trim.material = steerOpt(mats.trims, s.trim)
    mats.by.steer_ring.color.set(steerOpt(STEER_RINGS, s.ring).color)
    const p = steerOpt(STEER_PADDLES, s.paddle)
    meshes.steer_paddle.visible = !!p.color
    if (p.color) {
      mats.by.steer_paddle.color.set(p.color)
      mats.by.steer_paddle.metalness = p.metalness
    }
    if (meshes.steer_marker) meshes.steer_marker.visible = s.marker !== 'stock'
    if (s.marker !== 'stock') mats.by.steer_marker.color.set(s.marker)
    setSurface(mats.by.steer_grip, gripMat)
    setSurface(mats.by.steer_top, STEER_TOP_MATS.includes(s.topMat) ? s.topMat : gripMat)
  }, [s, gripMat, meshes, mats])

  // Ranglar silliq o'tadi
  const tmp = useMemo(() => new THREE.Color(), [])
  useFrame((_, dt) => {
    const b = useStore.getState().build
    const k = 1 - Math.exp(-dt * 6)
    const to = (mat, hex) => mat.color.lerp(tmp.set(hex), k)
    const grip = b.salon.steering === 'stock' ? car.zoneStock?.steering ?? '#2f363f' : b.salon.steering
    to(mats.by.steer_grip, grip)
    to(mats.by.steer_top, b.steer.top === 'stock' ? grip : b.steer.top)
    if (b.steer.stitch === 'stock') mats.by.steer_stitch.color.lerp(m.stitch.color, k)
    else to(mats.by.steer_stitch, b.steer.stitch)
    to(mats.trims.paint, b.paint === 'stock' ? car.defaultPaint : b.paint)
  })

  return (
    <group position={cfg.pos} rotation-x={THREE.MathUtils.degToRad(-cfg.tilt)}>
      <primitive object={scene} ref={toInner} />
    </group>
  )
}
