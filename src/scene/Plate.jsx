import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { lightsOn, useCarStore } from '../store'
import { PLATE_FONT_LOAD, PLATE_MM, PLATE_PX, drawPlate, plateOf } from '../plate'

const [W, H] = PLATE_MM.map((v) => v / 1000) // metr
const FRAME = 0.006 // ramka nomerdan har tomonga shuncha chiqib turadi
const FRAME_DEPTH = 0.011 // ramka orqa yuzasi nomer yuzasidan shuncha ichkarida (config z — nomer yuzasi)

function roundedRect(w, h, r) {
  const s = new THREE.Shape()
  const x = w / 2 - r
  const y = h / 2 - r
  s.moveTo(-x, -h / 2)
  s.lineTo(x, -h / 2)
  s.absarc(x, -y, r, -Math.PI / 2, 0)
  s.lineTo(w / 2, y)
  s.absarc(x, y, r, 0, Math.PI / 2)
  s.lineTo(-x, h / 2)
  s.absarc(-x, y, r, Math.PI / 2, Math.PI)
  s.lineTo(-w / 2, -y)
  s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5)
  return s
}

function makeGeometries() {
  // nomer yuzasi: burchaklari yumaloq, UV butun tekstura bo'yicha (0..1)
  const face = new THREE.ShapeGeometry(roundedRect(W, H, 0.006), 6)
  const pos = face.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[2 * i] = pos.getX(i) / W + 0.5
    uv[2 * i + 1] = pos.getY(i) / H + 0.5
  }
  face.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  face.translate(0, 0, 0.001)

  // alyumin plastina qalinligi
  const sheet = new THREE.ExtrudeGeometry(roundedRect(W, H, 0.006), { depth: 0.0014, bevelEnabled: false, curveSegments: 6 })
  sheet.translate(0, 0, -0.0006)

  // qora plastik ramka (bo'rtiq qirrali)
  const bevel = 0.0015
  const depth = FRAME_DEPTH - 0.0005 - bevel * 2
  const frame = new THREE.ExtrudeGeometry(roundedRect(W + FRAME * 2, H + FRAME * 2, 0.008), {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6,
  })
  frame.translate(0, 0, -depth - bevel - 0.0005)
  return { face, sheet, frame }
}

// Bitta nomer: config { y, z, tilt (°, tepasi mashina tomonga), mount (kronshteyn uzunligi, m) }
function Plate({ spec, face, geo, mats }) {
  const front = spec.z < 0
  return (
    <group position={[0, spec.y, spec.z]} rotation-y={front ? Math.PI : 0}>
      <group rotation-x={THREE.MathUtils.degToRad(-(spec.tilt ?? 0))}>
        <mesh geometry={geo.face} material={face} receiveShadow />
        <mesh geometry={geo.sheet} material={mats.sheet} castShadow />
        <mesh geometry={geo.frame} material={mats.frame} castShadow receiveShadow />
        {spec.mount > 0 && (
          <mesh position-z={-FRAME_DEPTH - spec.mount / 2} material={mats.frame} castShadow>
            <boxGeometry args={[0.16, 0.05, spec.mount]} />
          </mesh>
        )}
      </group>
    </group>
  )
}

// Old va orqa nomer. Tekstura bitta (canvas), raqam o'zgarsa qayta chiziladi.
export function LicensePlates({ cfg }) {
  const useStore = useCarStore()
  const on = useStore((s) => s.build.plate)
  const plateType = useStore((s) => s.build.plateType)
  const plateRegion = useStore((s) => s.build.plateRegion)
  const plateText = useStore((s) => s.build.plateText)
  const maxAniso = useThree((s) => s.gl.capabilities.getMaxAnisotropy())

  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    ;[c.width, c.height] = PLATE_PX
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  tex.anisotropy = maxAniso

  const geo = useMemo(makeGeometries, [])
  const mats = useMemo(() => {
    // nur qaytaruvchi plyonka: biroz yaltiroq; orqa nomer faralar yoqilganda yoritiladi (emissive)
    const face = (lit) =>
      new THREE.MeshPhysicalMaterial({
        map: tex, roughness: 0.42, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.25,
        ...(lit && { emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0 }),
      })
    return {
      front: face(false),
      rear: face(true),
      sheet: new THREE.MeshStandardMaterial({ color: '#b9bcc0', metalness: 0.9, roughness: 0.35 }),
      frame: new THREE.MeshStandardMaterial({ color: '#0c0c0d', metalness: 0.1, roughness: 0.55 }),
    }
  }, [tex])

  useEffect(() => {
    const plate = plateOf({ plateType, plateRegion, plateText })
    let alive = true
    const redraw = () => {
      if (!alive) return
      drawPlate(tex.image, plate)
      tex.needsUpdate = true
    }
    redraw()
    document.fonts?.load(PLATE_FONT_LOAD).then(redraw, () => {}) // shrift yuklangach — qayta chizish
    return () => {
      alive = false
    }
  }, [tex, plateType, plateRegion, plateText])

  useEffect(
    () => () => {
      tex.dispose()
      Object.values(geo).forEach((g) => g.dispose())
      Object.values(mats).forEach((m) => m.dispose())
    },
    [tex, geo, mats],
  )

  // Orqa nomer chirog'i
  const rear = mats.rear
  useFrame((_, dt) => {
    rear.emissiveIntensity = THREE.MathUtils.damp(rear.emissiveIntensity, lightsOn(useStore.getState()) ? 0.22 : 0, 6, dt)
  })

  if (!cfg) return null
  return (
    <group visible={on}>
      {cfg.front && <Plate spec={cfg.front} face={mats.front} geo={geo} mats={mats} />}
      {cfg.rear && <Plate spec={cfg.rear} face={mats.rear} geo={geo} mats={mats} />}
    </group>
  )
}
