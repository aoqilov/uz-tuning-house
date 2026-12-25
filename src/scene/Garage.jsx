import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { MOODS } from '../data'
import { useStore } from '../store'
import { CityMall, MallLights } from './CityMall'
import { HomeGarage, RoomLights } from './HomeGarage'
import { Mirror } from './Mirror'
import { NightStreet, StreetLights } from './NightStreet'
import { HallLights, UndergroundHall } from './UndergroundHall'

const TAU = Math.PI * 2
const _o = new THREE.Object3D()
const _c = new THREE.Color()

// Mashinadagi aks (reflection) shu "virtual" yorug'liklardan keladi — HDRI fayl kerak emas
function Lights({ m }) {
  const hex = useMemo(() => m.ceiling === 'hex' && new THREE.Color(m.stripColor).multiplyScalar(m.hexEnv), [m])
  return (
    <Environment resolution={512} key={m.label}>
      <color attach="background" args={['#000000']} />
      {m.room ? (
        <RoomLights room={m.room} />
      ) : m.mall ? (
        <MallLights />
      ) : m.street ? (
        <StreetLights />
      ) : m.hall ? (
        <HallLights />
      ) : (
        <>
          {hex ? (
            <HexGrid color={hex} />
          ) : (
            [-9, -6, -3, 0, 3, 6, 9].map((z) => (
              <Lightformer key={z} intensity={m.strip} color={m.stripColor} rotation-x={Math.PI / 2} position={[0, 5, z]} scale={[10, 1, 1]} />
            ))
          )}
          <Lightformer intensity={m.side} color={m.sideA} rotation-y={Math.PI / 2} position={[-50, 2, 0]} scale={[100, 2, 1]} />
          <Lightformer intensity={m.side} color={m.sideB} rotation-y={-Math.PI / 2} position={[50, 2, 0]} scale={[100, 2, 1]} />
          <Lightformer form="ring" color={m.key} intensity={m.keyI} scale={2} position={[10, 5, 10]} onUpdate={(self) => self.lookAt(0, 0, 0)} />
        </>
      )}
    </Environment>
  )
}

// ── Olti burchakli shift chiroqlari (detailing studiyalaridagi kabi) ──────────────────────────
// Bir xil to'r sahnada ko'rinadi va Environment ichida ham chiziladi — kuzovda "asalari uyasi" aksi tushadi.
const HEX = { s: 0.62, X: 3.4, Z: 4.6, y: 4.1, w: 0.05, t: 0.03 }

// Kesmani to'rtburchak ichiga qirqish (Liang–Barsky)
function clip([x0, z0], [x1, z1], X, Z) {
  const dx = x1 - x0
  const dz = z1 - z0
  let t0 = 0
  let t1 = 1
  for (const [p, q] of [[-dx, x0 + X], [dx, X - x0], [-dz, z0 + Z], [dz, Z - z0]]) {
    if (p === 0) {
      if (q < 0) return null
      continue
    }
    const r = q / p
    if (p < 0) {
      if (r > t1) return null
      if (r > t0) t0 = r
    } else {
      if (r < t0) return null
      if (r < t1) t1 = r
    }
  }
  if (t1 - t0 < 1e-3) return null
  return [[x0 + t0 * dx, z0 + t0 * dz], [x0 + t1 * dx, z0 + t1 * dz]]
}

function hexSegments() {
  const { s, X, Z } = HEX
  const dx = 1.5 * s
  const dz = Math.sqrt(3) * s
  const seen = new Set()
  const out = []
  const ni = Math.ceil(X / dx) + 1
  const nj = Math.ceil(Z / dz) + 1
  for (let i = -ni; i <= ni; i++) {
    for (let j = -nj; j <= nj; j++) {
      const cx = i * dx
      const cz = j * dz + (i & 1 ? dz / 2 : 0)
      for (let k = 0; k < 6; k++) {
        const a0 = (k * Math.PI) / 3
        const a1 = ((k + 1) * Math.PI) / 3
        const p = [cx + s * Math.cos(a0), cz + s * Math.sin(a0)]
        const q = [cx + s * Math.cos(a1), cz + s * Math.sin(a1)]
        // qo'shni kataklar umumiy qirrani ikki marta bermasin
        const key = `${Math.round((p[0] + q[0]) * 500)},${Math.round((p[1] + q[1]) * 500)}`
        if (seen.has(key)) continue
        seen.add(key)
        const c = clip(p, q, X, Z)
        if (c) out.push(c)
      }
    }
  }
  // tashqi ramka
  out.push([[-X, -Z], [X, -Z]], [[X, -Z], [X, Z]], [[X, Z], [-X, Z]], [[-X, Z], [-X, -Z]])
  return out
}

function HexGrid({ color }) {
  const segs = useMemo(hexSegments, [])
  const ref = useRef()
  useLayoutEffect(() => {
    segs.forEach(([[x0, z0], [x1, z1]], i) => {
      _o.position.set((x0 + x1) / 2, HEX.y, (z0 + z1) / 2)
      _o.rotation.set(0, -Math.atan2(z1 - z0, x1 - x0), 0)
      _o.scale.set(Math.hypot(x1 - x0, z1 - z0) + HEX.w * 0.6, HEX.t, HEX.w)
      _o.updateMatrix()
      ref.current.setMatrixAt(i, _o.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  }, [segs])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, segs.length]} frustumCulled={false}>
      <boxGeometry />
      <meshBasicMaterial color={color} toneMapped={false} fog={false} />
    </instancedMesh>
  )
}

// ── Neon logo ─────────────────────────────────────────────────────────────────────────────
// Asosiy kamera ko'rinishining "orqasi"da — mashina ortida, tomdan biroz yuqorida turadi
const SIGN = { angle: Math.atan2(5.8, 5), dist: 12.5, y: 3.55, w: 6.4 }

const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()

// Neon "naycha": keng xira nur + yorqin o'zak
function tube(g, draw, col) {
  g.save()
  g.strokeStyle = col
  g.shadowColor = col
  g.lineWidth = 18
  g.shadowBlur = 70
  g.globalAlpha = 0.5
  draw()
  g.lineWidth = 10
  g.shadowBlur = 24
  g.globalAlpha = 0.9
  draw()
  g.shadowBlur = 0
  g.globalAlpha = 1
  g.lineWidth = 4
  g.strokeStyle = mix(col, '#ffffff', 0.65)
  draw()
  g.restore()
}

function signTexture(m) {
  const W = 2048
  const H = 512
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  // qora fon — material "qo'shuvchi" (additive): qora joy hech narsa qo'shmaydi
  g.fillStyle = '#000'
  g.fillRect(0, 0, W, H)
  g.font = '800 236px "Segoe UI", "Helvetica Neue", Roboto, Arial, sans-serif'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  const parts = [['DRAG', m.key], ['SPEED42', m.accent]]
  const widths = parts.map(([t]) => g.measureText(t).width)
  const gap = 22 // naychalar bir-biriga tegmasin
  const total = widths[0] + gap + widths[1]
  const x0 = (W - total) / 2
  let x = x0
  parts.forEach(([t, col], i) => {
    const px = x
    tube(g, () => g.strokeText(t, px, H * 0.42), col)
    x += widths[i] + gap
  })
  const uy = H * 0.8
  tube(g, () => {
    g.beginPath()
    g.moveTo(x0 + widths[0] + gap + 8, uy)
    g.lineTo(x0 + total, uy)
    g.stroke()
  }, m.accent)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

// Yoqilish ketma-ketligi (soniya, yorqinlik) — muhit almashganda logo "lip-lip" qilib yonadi
const IGNITE = [[0, 0], [0.25, 0.9], [0.32, 0.05], [0.46, 0.8], [0.52, 0.15], [0.6, 1]]

function NeonSign({ m }) {
  const tex = useMemo(() => signTexture(m), [m])
  const mat = useRef()
  const t0 = useRef(null)
  useLayoutEffect(() => () => tex.dispose(), [tex])

  useFrame(({ clock }) => {
    if (t0.current === null) t0.current = clock.elapsedTime
    const t = clock.elapsedTime - t0.current
    let k = 1
    for (const [at, v] of IGNITE) if (t >= at) k = v
    mat.current.color.setScalar(2.2 * k)
  })

  const x = Math.cos(SIGN.angle) * SIGN.dist
  const z = Math.sin(SIGN.angle) * SIGN.dist
  return (
    <mesh position={[x, SIGN.y, z]} rotation-y={Math.atan2(-x, -z)}>
      <planeGeometry args={[SIGN.w, SIGN.w / 4]} />
      <meshBasicMaterial
        ref={mat}
        map={tex}
        color="#000"
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
        fog={false}
      />
    </mesh>
  )
}

// ── Pol belgilari ──────────────────────────────────────────────────────────────────────
// Platforma atrofida qiya chiziqli chegara (har qanday burchakdan ko'rinadi), orqa tomonda
// kirish yo'lagi, strelkalar va "UZ-01" raqami.
const MARKS = 24 // tekstura qamragan maydon, m
const BAND = [3.74, 4.14] // chegara halqasi radiuslari, m

function marksTexture() {
  const S = 2048
  const k = S / MARKS
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  // dunyo koordinatasida chizamiz: canvas x = dunyo X, canvas y = dunyo Z (pol −90° burilgan)
  g.translate(S / 2, S / 2)
  g.scale(k, k)
  g.fillStyle = g.strokeStyle = '#fff'
  const [r0, r1] = BAND

  // chegara: ikki ingichka aylana va orasida qiya chiziqlar
  g.lineWidth = 0.035
  for (const r of [r0, r1]) {
    g.beginPath()
    g.arc(0, 0, r, 0, TAU)
    g.stroke()
  }
  const n = 84
  const step = TAU / n
  for (let i = 0; i < n; i++) {
    const a = i * step
    const w = step * 0.45
    const skew = step * 0.55
    g.beginPath()
    g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
    g.lineTo(Math.cos(a + w) * r0, Math.sin(a + w) * r0)
    g.lineTo(Math.cos(a + w + skew) * r1, Math.sin(a + w + skew) * r1)
    g.lineTo(Math.cos(a + skew) * r1, Math.sin(a + skew) * r1)
    g.closePath()
    g.fill()
  }

  // kirish yo'lagi (mashina orqasi, +Z) — chegaradan boshlanadi
  const lx = 1.25
  const z0 = Math.sqrt(r1 * r1 - lx * lx) + 0.08
  g.lineWidth = 0.08
  for (const x of [-lx, lx]) {
    g.beginPath()
    g.moveTo(x, z0)
    g.lineTo(x, 12)
    g.stroke()
  }
  // platformaga qaragan strelkalar
  g.lineWidth = 0.13
  g.lineJoin = 'miter'
  for (const z of [7.1, 8.4, 9.7]) {
    g.beginPath()
    g.moveTo(-0.62, z + 0.5)
    g.lineTo(0, z)
    g.lineTo(0.62, z + 0.5)
    g.stroke()
  }

  // "UZ-01" — asosiy kamera (old-chap tomonda) to'g'ri o'qishi uchun 180° burilgan
  // (matn piksel o'lchamida chiziladi — kasr o'lchamli shriftga hamma brauzer ham ishonchli emas)
  g.save()
  g.setTransform(1, 0, 0, 1, S / 2, S / 2 + 5.45 * k)
  g.rotate(Math.PI)
  g.font = `800 ${Math.round(0.62 * k)}px "Segoe UI", "Helvetica Neue", Roboto, Arial, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('UZ-01', 0, 0)
  g.restore()

  const tex = new THREE.CanvasTexture(c)
  tex.anisotropy = 8
  return tex
}

function FloorMarks() {
  const tex = useMemo(marksTexture, [])
  useLayoutEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.002} renderOrder={1}>
      <planeGeometry args={[MARKS, MARKS]} />
      <meshStandardMaterial
        alphaMap={tex}
        color="#c3cbd9"
        transparent
        opacity={0.55}
        roughness={0.55}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  )
}

// ── Fondagi vertikal neon panellar — polda aks etib, garaj kayfiyatini beradi ─────────────────
// Bitta InstancedMesh (bitta draw call). `pulse` — har bir panel o'z fazasida sekin "nafas oladi".
function Backdrop({ bars, pulse, skipAngle }) {
  const ref = useRef()
  const items = useMemo(() => {
    const out = []
    const r = 15
    for (let i = 0; i < bars.count; i++) {
      const a = (i / bars.count) * TAU + 0.2
      // logo orqasidagi panelni olib tashlaymiz — yozuv toza ko'rinsin
      if (skipAngle != null && Math.abs(Math.atan2(Math.sin(a - skipAngle), Math.cos(a - skipAngle))) < 0.25) continue
      out.push({
        pos: [Math.cos(a) * r, bars.h / 2, Math.sin(a) * r],
        rotY: -a - Math.PI / 2,
        color: new THREE.Color(i % 2 ? bars.alt : bars.color).multiplyScalar(bars.i),
      })
    }
    return out
  }, [bars, skipAngle])

  useLayoutEffect(() => {
    const mesh = ref.current
    items.forEach((b, i) => {
      _o.position.set(...b.pos)
      _o.rotation.set(0, b.rotY, 0)
      _o.scale.set(bars.w, bars.h, 1)
      _o.updateMatrix()
      mesh.setMatrixAt(i, _o.matrix)
      mesh.setColorAt(i, b.color)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [items, bars])

  useFrame(({ clock }) => {
    if (!pulse) return
    const mesh = ref.current
    const t = clock.elapsedTime
    items.forEach((b, i) => mesh.setColorAt(i, _c.copy(b.color).multiplyScalar(0.84 + 0.16 * Math.sin(t * 0.9 + i * 0.75))))
    mesh.instanceColor.needsUpdate = true
  })

  return (
    <instancedMesh key={items.length} ref={ref} args={[undefined, undefined, items.length]} frustumCulled={false}>
      <planeGeometry />
      <meshBasicMaterial side={THREE.DoubleSide} fog={false} toneMapped={false} />
    </instancedMesh>
  )
}

function Floor({ m }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={-0.001} receiveShadow>
      <planeGeometry args={[90, 90]} />
      <Mirror
        blur={[400, 120]}
        resolution={1024}
        mixBlur={1}
        mixStrength={m.reflect}
        roughness={1}
        depthScale={1.2}
        minDepthThreshold={0.4}
        maxDepthThreshold={1.4}
        color={m.floor}
        metalness={0.6}
      />
    </mesh>
  )
}

// Aylanuvchi platforma belgisi (mashina bilan birga aylanadi). Kesiklar — bitta InstancedMesh.
const DASHES = 48

export function TurntableRing() {
  const m = MOODS[useStore((s) => s.mood)]
  const bright = useMemo(() => new THREE.Color(m.accent).multiplyScalar(2.2), [m.accent])
  const dim = useMemo(() => new THREE.Color(m.accent).multiplyScalar(0.6), [m.accent])
  const dash = useMemo(() => new THREE.RingGeometry(3.4, 3.52, 4, 1, 0, 0.06), [])
  const ref = useRef()

  useLayoutEffect(() => () => dash.dispose(), [dash])
  useLayoutEffect(() => {
    if (!ref.current) return
    for (let i = 0; i < DASHES; i++) {
      _o.position.set(0, 0, 0)
      _o.rotation.set(0, 0, (i / DASHES) * TAU)
      _o.scale.set(1, 1, 1)
      _o.updateMatrix()
      ref.current.setMatrixAt(i, _o.matrix)
    }
    ref.current.instanceMatrix.needsUpdate = true
  }, [m.ring])

  if (m.ring === false) return null
  return (
    <group rotation-x={-Math.PI / 2} position-y={0.003}>
      <mesh>
        <ringGeometry args={[3.25, 3.3, 160]} />
        <meshBasicMaterial color={bright} />
      </mesh>
      <instancedMesh ref={ref} args={[dash, undefined, DASHES]} frustumCulled={false}>
        <meshBasicMaterial color={dim} />
      </instancedMesh>
    </group>
  )
}

export function Garage() {
  const m = MOODS[useStore((s) => s.mood)]
  const hex = useMemo(() => m.ceiling === 'hex' && new THREE.Color(m.stripColor).multiplyScalar(m.hex), [m])
  const [near, far] = m.fog ?? [11, 34]
  return (
    <>
      <color attach="background" args={[m.bg]} />
      <fog attach="fog" args={[m.bg, near, far]} />
      <Lights m={m} />
      {m.room ? (
        <HomeGarage room={m.room} />
      ) : m.mall ? (
        <CityMall m={m} />
      ) : m.street ? (
        <NightStreet m={m} />
      ) : m.hall ? (
        <UndergroundHall m={m} />
      ) : (
        <>
          <Floor m={m} />
          {m.bars && <Backdrop bars={m.bars} pulse={m.pulse} skipAngle={m.logo ? SIGN.angle : null} />}
          {hex && <HexGrid color={hex} />}
          {m.logo && <NeonSign key={m.label} m={m} />}
          {m.marks && <FloorMarks />}
        </>
      )}
    </>
  )
}
