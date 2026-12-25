import { Fragment, useLayoutEffect, useMemo, useRef } from 'react'
import { createPortal, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { useCarStore } from '../store'
import { DOOR_STITCH, doorGeometries } from './doors'
import { Seats } from './Seats.jsx'
import { SteeringWheel } from './SteeringWheel'
import { mergeStatic, toInner } from './optimize'

// BYD saloni uchun haqiqiy geometriyali detallar: ekranlar, deflektor, selektor, stakan joyi, rul tugmalari,
// eshik tirsakliklari, tikuvlar. Joylashuv — model yuzasidan o'lchangan (metr). Materiallar: cabin.js

const boxes = new Map()
function box(w, h, d, r) {
  const k = [w, h, d, r].join()
  if (!boxes.has(k)) boxes.set(k, new RoundedBoxGeometry(w, h, d, 4, r))
  return boxes.get(k)
}
const plane = new THREE.PlaneGeometry()
const cyl = new THREE.CylinderGeometry(1, 1, 1, 48)
const well = new THREE.CylinderGeometry(1, 0.92, 1, 48, 1, true)
const ring = new THREE.TorusGeometry(1, 0.055, 12, 64)

// Asboblar paneli ekrani: pastga torayadigan shakl, UV — to'liq rasm
const clusterShape = (() => {
  const w = 0.272
  const h = 0.092
  const s = new THREE.Shape()
  s.moveTo(-w / 2 + 0.034, -h / 2).lineTo(w / 2 - 0.034, -h / 2)
  s.quadraticCurveTo(w / 2 - 0.02, -h / 2, w / 2 - 0.012, -h / 2 + 0.014).lineTo(w / 2, h / 2 - 0.012)
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - 0.012, h / 2).lineTo(-w / 2 + 0.012, h / 2)
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - 0.012).lineTo(-w / 2 + 0.012, -h / 2 + 0.014)
  s.quadraticCurveTo(-w / 2 + 0.02, -h / 2, -w / 2 + 0.034, -h / 2)
  const g = new THREE.ShapeGeometry(s, 12)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5)
  return g
})()

const B = ({ s, p, m, r = 0.002, ...rest }) => <mesh geometry={box(...s, r)} position={p} material={m} receiveShadow {...rest} />
const tilt = (ny, nz) => -Math.atan2(ny, nz) // yuzaning qiyaligi: normal (0, ny, nz)

// To'rtburchak ramka (o'rtasi ochiq)
function frameGeometry(w, h, t, depth, r) {
  const rr = (P, W, H, R) => {
    const p = new P()
    p.moveTo(-W / 2 + R, -H / 2)
    p.lineTo(W / 2 - R, -H / 2).quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + R)
    p.lineTo(W / 2, H / 2 - R).quadraticCurveTo(W / 2, H / 2, W / 2 - R, H / 2)
    p.lineTo(-W / 2 + R, H / 2).quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - R)
    p.lineTo(-W / 2, -H / 2 + R).quadraticCurveTo(-W / 2, -H / 2, -W / 2 + R, -H / 2)
    return p
  }
  const s = rr(THREE.Shape, w, h, r)
  s.holes.push(rr(THREE.Path, w - 2 * t, h - 2 * t, Math.max(0.0005, r - t)))
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.0008, bevelThickness: 0.0008, bevelSegments: 2, curveSegments: 8 })
}

// Markaziy deflektor: xrom ramka, ikki bo'lma, har birida ikkita parrak
function CenterVent({ m }) {
  const outer = useMemo(() => frameGeometry(0.216, 0.094, 0.0045, 0.012, 0.012), [])
  const slat = useMemo(() => frameGeometry(0.084, 0.019, 0.0018, 0.012, 0.003), [])
  return (
    <group position={[0, 0.878, -0.499]} rotation-x={tilt(0.68, 0.74)}>
      <B s={[0.212, 0.09, 0.004]} p={[0, 0, 0.002]} m={m.matte} />
      <mesh geometry={outer} position-z={0.003} material={m.metal} />
      <B s={[0.011, 0.084, 0.012]} p={[0, 0, 0.008]} m={m.gloss} />
      {[-1, 1].map((k) => (
        <group key={k} position-x={k * 0.054}>
          {[-0.021, 0.021].map((y) => (
            <group key={y} position={[0, y, 0.004]} rotation-x={-0.35}>
              <mesh geometry={slat} material={m.metal} />
              <B s={[0.081, 0.0025, 0.014]} p={[0, 0, 0.006]} m={m.gloss} r={0.001} />
            </group>
          ))}
          <B s={[0.014, 0.008, 0.01]} p={[0, 0, 0.012]} m={m.metal} />
        </group>
      ))}
    </group>
  )
}

const DECK = 0.797
const CUPS = [[-0.042, -0.122], [0.042, -0.122]]
const CUP_R = 0.036

function Console({ m }) {
  // stakan joyli metall plastina — ikkita teshik bilan
  const plate = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-0.1, -0.064).lineTo(0.1, -0.064).lineTo(0.1, 0.064).lineTo(-0.1, 0.064).closePath()
    for (const [x] of CUPS) {
      const h = new THREE.Path()
      h.absarc(x, 0, CUP_R, 0, Math.PI * 2, true)
      s.holes.push(h)
    }
    return new THREE.ShapeGeometry(s, 48)
  }, [])
  return (
    <group>
      {/* telefon maydonchasi */}
      <B s={[0.2, 0.004, 0.17]} p={[0, DECK - 0.003, -0.385]} m={m.matte} />
      {Array.from({ length: 22 }, (_, i) => (
        <B key={i} s={[0.16, 0.0012, 0.0022]} p={[0, DECK - 0.0005, -0.433 + i * 0.0058]} m={m.hub} r={0.0005} />
      ))}
      {/* boshqaruv paneli */}
      <B s={[0.2, 0.008, 0.122]} p={[0, DECK - 0.002, -0.245]} m={m.satin} />
      <mesh geometry={plane} material={m.console} position={[0, DECK + 0.0026, -0.245]} rotation-x={-Math.PI / 2} scale={[0.174, 0.115, 1]} />
      {[-0.066, -0.037, 0.037, 0.066].map((x) => (
        <mesh key={x} geometry={cyl} material={m.metal} position={[x, DECK + 0.002, -0.207]} rotation-z={Math.PI / 2} scale={[0.006, 0.018, 0.006]} />
      ))}
      {/* kristall selektor */}
      <B s={[0.034, 0.008, 0.044]} p={[0, DECK + 0.006, -0.262]} m={m.metal} />
      <B s={[0.03, 0.046, 0.036]} p={[0, DECK + 0.033, -0.262]} m={m.crystal} r={0.006} renderOrder={4} />
      <mesh position={[0, DECK + 0.032, -0.262]} material={m.crystalCore} scale={[0.009, 0.018, 0.011]}>
        <octahedronGeometry args={[1, 1]} />
      </mesh>
      {/* stakan joylari */}
      <mesh geometry={plate} material={m.satin} position={[0, DECK, -0.122]} rotation-x={-Math.PI / 2} />
      {CUPS.map(([x, z]) => (
        <group key={x} position={[x, DECK, z]}>
          <mesh geometry={ring} material={m.gloss} rotation-x={Math.PI / 2} scale={CUP_R} />
          <mesh geometry={well} position-y={-0.03} scale={[CUP_R, 0.06, CUP_R]}>
            <meshStandardMaterial color="#17191b" roughness={0.6} side={THREE.BackSide} />
          </mesh>
          <mesh geometry={cyl} material={m.matte} position-y={-0.06} scale={[CUP_R, 0.002, CUP_R]} />
        </group>
      ))}
    </group>
  )
}

// Yuzdan ortiq mayda qism (qovurg'a, tugma, ramka) o'nlab emas, material soniga teng chizishda chiqadi
function Merged({ children }) {
  const ref = useRef()
  useLayoutEffect(() => {
    const undo = mergeStatic(ref.current)
    toInner(ref.current)
    return undo
  }, [])
  return <group ref={ref}>{children}</group>
}

// Tikuv: yo'l bo'ylab kichik iplar (bitta InstancedMesh)
const _o = new THREE.Object3D()
function Stitches({ paths, m, step = 0.0075 }) {
  const items = useMemo(() => {
    const out = []
    for (const pts of paths) {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
      const n = Math.floor(c.getLength() / step)
      for (let i = 0; i < n; i++) out.push([c.getPointAt((i + 0.5) / n), c.getTangentAt((i + 0.5) / n)])
    }
    return out
  }, [paths, step])
  const ref = useRef()
  useLayoutEffect(() => {
    items.forEach(([p, t], i) => {
      _o.position.copy(p)
      _o.quaternion.setFromUnitVectors(_o.up, t)
      _o.updateMatrix()
      ref.current.setMatrixAt(i, _o.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  }, [items])
  return (
    <instancedMesh ref={ref} args={[undefined, m, items.length]} frustumCulled={false}>
      <capsuleGeometry args={[0.0007, 0.0042, 3, 6]} />
    </instancedMesh>
  )
}

// Tirsaktayanch usti: o'rtada ikki qator tikuv (balandlik — o'lchangan profil)
const ARM = [[0.8235, -0.02], [0.8255, 0.02], [0.8275, 0.1], [0.8295, 0.18], [0.832, 0.255]]
const ARM_STITCH = [-0.014, 0.014].map((x) => ARM.map(([y, z]) => [x, y + 0.0006, z]))

// Eshik panellari (doors.js) — ochiladigan eshik guruhlari ichiga joylanadi (hinges.js)
function Doors({ m, doors }) {
  const geos = useMemo(doorGeometries, [])
  return doors.map(({ key, inner }) => (
    <Fragment key={key}>
      {createPortal(
        <group ref={toInner}>
          {Object.entries(geos[key]).map(([mat, g]) => (
            <mesh key={mat} geometry={g} material={m[mat]} receiveShadow />
          ))}
          <Stitches paths={DOOR_STITCH[key]} m={m.stitch} />
        </group>,
        inner,
      )}
    </Fragment>
  ))
}

const WHITE = new THREE.Color('#cfe2ff')

export function CabinDetail({ m, doors, steer }) {
  const useStore = useCarStore()
  const tmp = useMemo(() => new THREE.Color(), [])
  // nurli chiziqlar ambient yorug'lik rangida yonadi (o'chiq bo'lsa — oqish, xira)
  useFrame((_, dt) => {
    const b = useStore.getState().build
    const k = 1 - Math.exp(-dt * 5)
    m.bars.emissive.lerp(b.ambient ? tmp.set(b.ambientColor) : WHITE, k)
    m.bars.emissiveIntensity = THREE.MathUtils.lerp(m.bars.emissiveIntensity, b.ambient ? 2.4 : 0.8, k)
  })

  return (
    <group>
      <Merged>
        {/* markaziy ekran */}
        <group position={[0, 1.156, -0.5705]} rotation-x={tilt(0.48, 0.88)}>
          <B s={[0.326, 0.2, 0.016]} p={[0, 0, -0.004]} m={m.gloss} r={0.006} />
          <mesh geometry={plane} material={m.screen} position-z={0.0045} scale={[0.31, 0.1824, 1]} />
        </group>
        {/* asboblar paneli */}
        <group position={[-0.392, 1.094, -0.651]} rotation-x={tilt(0.38, 0.92)}>
          <mesh geometry={clusterShape} material={m.gloss} position-z={-0.002} scale={[1.04, 1.1, 1]} />
          <mesh geometry={clusterShape} material={m.cluster} />
        </group>
        {/* yo'lovchi oldidagi nurli panel */}
        <group position={[0.37, 1.108, -0.6335]} rotation={[tilt(0.44, 0.89), 0.11, 0, 'YXZ']}>
          <mesh geometry={plane} material={m.bars} scale={[0.36, 0.076, 1]} />
        </group>
        <CenterVent m={m} />
        <Console m={m} />
        <Seats m={m} />
        <Stitches paths={ARM_STITCH} m={m.stitch} />
      </Merged>
      {steer && <SteeringWheel m={m} cfg={steer} />}
      <Doors m={m} doors={doors} />
    </group>
  )
}
