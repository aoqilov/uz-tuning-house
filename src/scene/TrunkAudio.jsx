import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { audioOf } from '../data'
import { audio } from '../sound'
import { activeCar, useCarStore } from '../store'

// ─────────────────────────────────────────────────────────────────────────────
//  BYD yukxonasidagi audio: sabvuferlar, kuchaytirgichlar, LED. Hammasi kodda yasaladi.
//  Yukxona: pol y = 0.70, x ±0.66, z 1.30 (o'rindiq orqasi) … 2.2 (eshik). Dinamiklar orqaga (+Z) qaragan.
//  Musiqa yoqilgan bo'lsa bas diffuzorlari "uradi".
// ─────────────────────────────────────────────────────────────────────────────

const FLOOR = 0.7
const lathe = (pts) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), 56).rotateX(Math.PI / 2)
// radiusi 1 ga keltirilgan dinamik: halqa, rezina, konus, qopqoq
const RING = lathe([[0.86, 0], [0.86, 0.02], [0.87, 0.07], [0.92, 0.1], [0.98, 0.09], [1, 0.05], [1, -0.22]])
const RUBBER = lathe([[0.7, 0.02], [0.72, 0.06], [0.78, 0.09], [0.84, 0.06], [0.87, 0.02]])
const CONE = lathe([[0.2, -0.2], [0.24, -0.19], [0.7, 0.02], [0.71, 0.02]])
const CAP = lathe([[0.0001, -0.08], [0.1, -0.09], [0.2, -0.13], [0.26, -0.19]])
const HOLE = new THREE.CircleGeometry(0.87, 40).translate(0, 0, -0.24)
const BOLT = new THREE.CylinderGeometry(0.022, 0.022, 0.03, 6).rotateX(Math.PI / 2)

function createMaterials() {
  const m = (o) => new THREE.MeshStandardMaterial(o)
  return {
    felt: m({ color: '#24262a', roughness: 0.95 }),
    gloss: new THREE.MeshPhysicalMaterial({ color: '#08090a', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03 }),
    chrome: m({ color: '#e6eaee', metalness: 1, roughness: 0.14, side: THREE.DoubleSide }),
    rubber: m({ color: '#111214', roughness: 0.7, side: THREE.DoubleSide }),
    cone: m({ color: '#6b7178', roughness: 0.42, metalness: 0.45, side: THREE.DoubleSide }),
    alu: m({ color: '#a9afb5', metalness: 1, roughness: 0.34 }),
    wire: m({ color: '#b3121f', roughness: 0.4 }),
    plexi: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.04, transparent: true, opacity: 0.12, depthWrite: false }),
    led: m({ color: '#101114', emissive: '#1f6bff', emissiveIntensity: 3 }),
  }
}

const boxes = new Map()
function Box({ s, p, m, r = 0.006, ...rest }) {
  const k = [...s, r].join()
  if (!boxes.has(k)) boxes.set(k, new RoundedBoxGeometry(...s, 3, Math.min(r, Math.min(...s) / 2.01)))
  return <mesh geometry={boxes.get(k)} position={p} material={m} castShadow={!m.transparent} receiveShadow {...rest} />
}

function Speaker({ p, r, M, ledRing = false, ...rest }) {
  const cone = useRef()
  useFrame(({ clock }) => {
    if (!cone.current) return
    const beat = (clock.elapsedTime * 1.55) % 1 // ~93 zarb/min
    cone.current.position.z = audio.music ? 0.05 * Math.exp(-beat * 7) * Math.cos(beat * 26) : 0
  })
  return (
    // 0.22 — konus chuqurligi: dinamik quti yuzasidan chiqib turadi
    <group position={[p[0], p[1], p[2] + r * 0.22]} scale={r} {...rest}>
      <mesh geometry={HOLE} material={M.gloss} position-z={0.03} />
      <mesh geometry={RING} material={M.chrome} castShadow />
      <mesh geometry={RUBBER} material={M.rubber} receiveShadow />
      <group ref={cone}>
        <mesh geometry={CONE} material={M.cone} receiveShadow />
        <mesh geometry={CAP} material={M.chrome} />
      </group>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} geometry={BOLT} material={M.gloss} position={[Math.cos(i * 0.785 + 0.39) * 0.935, Math.sin(i * 0.785 + 0.39) * 0.935, 0.095]} />
      ))}
      {ledRing && <mesh material={M.led} position-z={0.03}><torusGeometry args={[1.05, 0.022, 10, 72]} /></mesh>}
    </group>
  )
}

// Kuchaytirgich: qovurg'ali alyuminiy korpus, ikki yonida kabellar
function Amp({ p, w = 0.36, d = 0.2, M, ...rest }) {
  const n = Math.round(w / 0.022)
  return (
    <group position={p} {...rest}>
      <Box s={[w, 0.036, d]} p={[0, 0.018, 0]} m={M.gloss} />
      {Array.from({ length: n }, (_, i) => {
        const x = -w / 2 + ((i + 0.5) * w) / n
        return Math.abs(x) < 0.05 ? null : <Box key={i} s={[0.006, 0.02, d * 0.96]} p={[x, 0.046, 0]} m={M.alu} r={0.002} />
      })}
      <Box s={[0.09, 0.022, d * 0.96]} p={[0, 0.045, 0]} m={M.gloss} r={0.004} />
      <Box s={[0.06, 0.003, 0.008]} p={[0, 0.057, 0]} m={M.led} r={0.001} />
      {[-0.6, -0.2, 0.2, 0.6].map((k) => <Box key={k} s={[0.012, 0.012, 0.05]} p={[k * w * 0.5, 0.02, d / 2 + 0.018]} m={k < 0 ? M.wire : M.gloss} r={0.005} />)}
    </group>
  )
}

// Old tomoni qiya quti: w × h, ustki chuqurligi d. Bolalari — old yuza koordinatasida (z tashqariga)
const LEAN = 0.16
function Cabinet({ w, h, d, x = 0, M, children, trim = true }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape().moveTo(0, 0).lineTo(d + h * Math.tan(LEAN), 0).lineTo(d, h).lineTo(0, h).closePath()
    return new THREE.ExtrudeGeometry(s, { depth: w - 0.012, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 3 }).rotateY(-Math.PI / 2).translate(w / 2 - 0.006, 0, 0)
  }, [w, h, d])
  const front = d + (h / 2) * Math.tan(LEAN) + 0.007
  return (
    <group position={[x, FLOOR + 0.006, 1.31]}>
      <mesh geometry={geo} material={M.felt} castShadow receiveShadow />
      <group position={[0, h / 2, front]} rotation-x={-LEAN}>
        {trim && <Box s={[w - 0.03, h - 0.03, 0.008]} p={[0, 0, 0.002]} m={M.gloss} r={0.004} />}
        <group position-z={0.007}>{children}</group>
      </group>
    </group>
  )
}

const Strip = ({ s, p, M }) => <Box s={s} p={p} m={M.led} r={0.002} castShadow={false} />

const KITS = {
  sub: ({ M }) => (
    <>
      <Cabinet w={0.56} h={0.4} d={0.3} x={-0.2} M={M}>
        <Speaker p={[0, 0, 0]} r={0.16} M={M} />
      </Cabinet>
      <Amp p={[0.36, FLOOR + 0.002, 1.62]} w={0.3} d={0.22} M={M} rotation-y={0} />
    </>
  ),
  duo: ({ M }) => (
    <>
      <Cabinet w={1.12} h={0.42} d={0.3} M={M}>
        <Speaker p={[-0.27, 0, 0]} r={0.165} M={M} />
        <Speaker p={[0.27, 0, 0]} r={0.165} M={M} />
        <Strip s={[0.012, 0.3, 0.006]} p={[0, 0, 0]} M={M} />
      </Cabinet>
      <Box s={[1.2, 0.03, 0.34]} p={[0, FLOOR + 0.015, 1.94]} m={M.felt} />
      <Amp p={[0, FLOOR + 0.03, 1.94]} w={0.5} d={0.22} M={M} />
      <Strip s={[1.1, 0.006, 0.008]} p={[0, FLOOR + 0.034, 2.09]} M={M} />
    </>
  ),
  show: ({ M }) => (
    <>
      <Cabinet w={1.28} h={0.5} d={0.27} M={M}>
        <Speaker p={[-0.335, 0, 0]} r={0.205} M={M} ledRing />
        <Speaker p={[0.335, 0, 0]} r={0.205} M={M} ledRing />
        <Speaker p={[0, 0.12, 0]} r={0.075} M={M} />
        <Speaker p={[0, -0.05, 0]} r={0.075} M={M} />
        <Speaker p={[0, -0.175, 0]} r={0.035} M={M} />
      </Cabinet>
      {/* pol: kuchaytirgichlar pleksi ostida, atrofida LED */}
      <Box s={[1.26, 0.02, 0.4]} p={[0, FLOOR + 0.012, 1.93]} m={M.gloss} />
      <Amp p={[-0.31, FLOOR + 0.022, 1.93]} w={0.46} d={0.24} M={M} />
      <Amp p={[0.31, FLOOR + 0.022, 1.93]} w={0.46} d={0.24} M={M} />
      <Box s={[0.06, 0.06, 0.2]} p={[0, FLOOR + 0.055, 1.93]} m={M.chrome} r={0.028} />
      <Box s={[1.26, 0.008, 0.4]} p={[0, FLOOR + 0.104, 1.93]} m={M.plexi} r={0.003} renderOrder={5} />
      {[1.735, 2.125].map((z) => <Strip key={z} s={[1.24, 0.01, 0.01]} p={[0, FLOOR + 0.1, z]} M={M} />)}
      {[-0.625, 0.625].map((x) => <Strip key={x} s={[0.01, 0.01, 0.39]} p={[x, FLOOR + 0.1, 1.93]} M={M} />)}
      {[-1, 1].map((k) => (
        <group key={k} position={[k * 0.655, 1.03, 1.9]} rotation-y={-k * Math.PI / 2}>
          <Box s={[0.34, 0.24, 0.02]} p={[0, 0, 0]} m={M.gloss} r={0.01} />
          <Speaker p={[0, 0, 0.011]} r={0.09} M={M} ledRing />
        </group>
      ))}
    </>
  ),
}

export function TrunkAudio() {
  const useStore = useCarStore()
  const car = useStore(activeCar)
  const id = useStore((s) => audioOf(s.build, car))
  const M = useMemo(createMaterials, [])
  const light = useRef()
  useFrame((_, dt) => {
    const b = useStore.getState().build
    M.led.emissive.lerp(light.current.color.set(b.audioColor), 1 - Math.exp(-dt * 6))
    // eshik ochiq bo'lsa yukxona chirog'i yonadi
    const open = useStore.getState().doors.tail
    light.current.color.copy(id === 'show' ? M.led.emissive : _w)
    light.current.intensity = THREE.MathUtils.damp(light.current.intensity, open ? (id === 'show' ? 1.1 : 0.7) : 0, 4, dt)
  })
  const Kit = KITS[id]
  return (
    <group>
      <pointLight ref={light} position={[0, 1.38, 1.95]} distance={1.8} decay={1.6} intensity={0} />
      {Kit && <Kit M={M} />}
    </group>
  )
}
const _w = new THREE.Color('#fff2e0')
