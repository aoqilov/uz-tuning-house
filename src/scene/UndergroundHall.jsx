import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { Mirror } from './Mirror'

// ─────────────────────────────────────────────────────────────────────────────
//  "Underground" zali: 2000-yillar poyga o'yinlaridagi garaj kayfiyati.
//  Dumaloq podium, katakli plitka pol, yoritilgan ustunlar, qovurg'ali temir shift,
//  panjara, shina uyumlari va javonlari, qizil plakatlar. Hammasi kodda yasaladi.
//
//  Zal to'rt tomondan bir xil: bitta tomon (SIDE) yasalib, 4 marta 90° ga burib qo'yiladi.
//  Bir xil buyumlar InstancedMesh'da — butun zal ~15 ta draw call.
//  Kamera radiusi (MOODS.underground.hall.maxDist) ustunlargacha bo'lgan masofadan kichik bo'lishi shart.
// ─────────────────────────────────────────────────────────────────────────────

const H = 5.4 // shift balandligi (podium yuzasidan)
const FLOOR = -0.24 // pol podium yuzasidan past; mashina doim y = 0 da turadi
const WALL = 16 // markazdan devorgacha
const PODIUM_R = 3.75
const PILLAR = { x: 5.2, z: 9.4, r: 0.62 }
// Zal "Mashina tanlash" kamerasiga to'g'ri qaragan (VIEWS.select: x = 4.3, z = −6.7)
const YAW = Math.atan2(-4.3, 6.7)

function rng(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function texture(w, h, draw, repeat) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(...repeat)
  }
  return t
}

const grain = (g, w, h, n, seed, alpha = 0.06) => {
  const r = rng(seed)
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() > 0.5 ? `rgba(255,255,255,${alpha * r()})` : `rgba(0,0,0,${alpha * 1.6 * r()})`
    const s = 1 + r() * 3
    g.fillRect(r() * w, r() * h, s, s)
  }
}

// Pol: yirik och/to'q kataklar, orasida g'ishtrang yo'l
const floorTexture = () =>
  texture(1024, 1024, (g, S) => {
    const n = 8
    const c = S / n
    const r = rng(7)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const red = i === 3 || j === 3
        const big = ((i >> 1) + (j >> 1)) % 2
        const v = r() * 14
        g.fillStyle = red ? `rgb(${112 + v},${62 + v / 2},${54 + v / 2})` : big ? `rgb(${168 + v},${170 + v},${170 + v})` : `rgb(${66 + v},${70 + v},${74 + v})`
        g.fillRect(i * c, j * c, c, c)
        g.strokeStyle = 'rgba(15,17,20,0.7)'
        g.lineWidth = 3
        g.strokeRect(i * c, j * c, c, c)
      }
    grain(g, S, S, 9000, 11, 0.1)
  }, [6, 6])

// Shift: qovurg'ali temir + har bir bo'lakda ko'ndalang to'sin
const ceilingTexture = () =>
  texture(512, 512, (g, S) => {
    const n = 16
    const w = S / n
    for (let i = 0; i < n; i++) {
      const gr = g.createLinearGradient(i * w, 0, (i + 1) * w, 0)
      gr.addColorStop(0, '#2b3136')
      gr.addColorStop(0.35, '#8d979d')
      gr.addColorStop(0.6, '#727c82')
      gr.addColorStop(1, '#23282c')
      g.fillStyle = gr
      g.fillRect(i * w, 0, w + 1, S)
    }
    g.fillStyle = 'rgba(12,15,18,0.75)'
    g.fillRect(0, 0, S, 26)
    grain(g, S, S, 1500, 3)
  }, [8, 8])

// Ustun: beton; chiroqdan tushgan yorug'lik tepada (rasmga "bake" qilingan)
const pillarTexture = () =>
  texture(256, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h)
    gr.addColorStop(0, '#8fa3ab')
    gr.addColorStop(0.16, '#e4f0f2')
    gr.addColorStop(0.45, '#93a5ab')
    gr.addColorStop(1, '#3a4448')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    g.fillStyle = 'rgba(20,26,30,0.5)'
    for (const y of [0.33, 0.66]) g.fillRect(0, h * y, w, 3)
    grain(g, w, h, 2500, 5, 0.08)
  })

const wallTexture = () =>
  texture(1024, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h)
    gr.addColorStop(0, '#4b555a')
    gr.addColorStop(1, '#1d2225')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    g.fillStyle = 'rgba(8,10,12,0.55)'
    for (let x = 0; x < w; x += 128) g.fillRect(x, 0, 5, h)
    g.fillStyle = '#4a2b29'
    g.fillRect(0, h * 0.72, w, h * 0.09)
    grain(g, w, h, 3000, 9)
  }, [2, 1])

const podiumTexture = () =>
  texture(1024, 1024, (g, S) => {
    g.fillStyle = '#7d8385'
    g.fillRect(0, 0, S, S)
    grain(g, S, S, 26000, 21, 0.16)
    g.strokeStyle = 'rgba(25,28,30,0.55)'
    g.lineWidth = 5
    g.beginPath()
    g.arc(S / 2, S / 2, S * 0.455, 0, Math.PI * 2)
    g.stroke()
  })

// Qizil plakat: shina belgisi va yozuv
const posterTexture = () =>
  texture(512, 320, (g, w, h) => {
    g.fillStyle = '#a3201c'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#e9dfd8'
    g.lineWidth = 8
    g.strokeRect(14, 14, w - 28, h - 28)
    g.lineWidth = 26
    g.beginPath()
    g.arc(130, h / 2, 68, 0, Math.PI * 2)
    g.stroke()
    g.lineWidth = 9
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2
      g.beginPath()
      g.moveTo(130, h / 2)
      g.lineTo(130 + Math.cos(a) * 56, h / 2 + Math.sin(a) * 56)
      g.stroke()
    }
    g.fillStyle = '#f4ece6'
    g.font = 'italic 800 66px "Segoe UI", Arial, sans-serif'
    g.textBaseline = 'middle'
    g.fillText('SHINA', 228, h / 2 - 32)
    g.font = 'italic 700 36px "Segoe UI", Arial, sans-serif'
    g.fillText('DRAGSPEED42', 230, h / 2 + 36, 254)
  })

// Chiroq nuri: yuqorida yorqin, pastga so'nadi
const beamTexture = () =>
  texture(64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h)
    gr.addColorStop(0, 'rgba(255,255,255,0.75)')
    gr.addColorStop(0.35, 'rgba(255,255,255,0.18)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
  })

// ── Joylashuv: bitta tomon (z — markazdan tashqariga). [pos, rot, scale] ─────
const RACK = { x: 4.0, z: 11.2, w: 2.4 }

const SIDE = (() => {
  const s = { pillar: [], collar: [], lamp: [], beam: [], tire: [], bar: [], poster: [], beamBar: [] }
  const r = rng(42)
  for (const k of [-1, 1]) {
    const x = k * PILLAR.x
    s.pillar.push([[x, (H + FLOOR) / 2, PILLAR.z], [0, 0, 0], [PILLAR.r, H - FLOOR, PILLAR.r]])
    s.collar.push([[x, FLOOR + 0.2, PILLAR.z], [0, 0, 0], [PILLAR.r + 0.1, 0.4, PILLAR.r + 0.1]])
    s.collar.push([[x, H - 0.12, PILLAR.z], [0, 0, 0], [PILLAR.r + 0.14, 0.24, PILLAR.r + 0.14]])
    // ustunning markazga qaragan tomonidagi chiroq
    s.lamp.push([[x, H - 0.75, PILLAR.z - PILLAR.r - 0.16], [0, 0, 0], [0.5, 0.1, 0.2]])
    s.beam.push([[x, H - 1.95, PILLAR.z - PILLAR.r - 0.2], [0, 0, 0], [1, 2.3, 1]])
    s.poster.push([[k * 2.9, 2.85, 12.4], [0, Math.PI, 0], [1.75, 1.1, 1]])
    // plakat osilgan simlar
    for (const d of [-0.7, 0.7]) s.bar.push([[k * 2.9 + d, (3.4 + H) / 2, 12.42], [0, 0, 0], [0.02, H - 3.4, 0.02]])
  }
  // chap: shina uyumlari
  for (const [x, z, n] of [[-3.6, 11.1, 5], [-4.4, 11.5, 6], [-2.8, 11.5, 3]])
    for (let i = 0; i < n; i++)
      s.tire.push([[x + (r() - 0.5) * 0.07, FLOOR + 0.12 + i * 0.235, z + (r() - 0.5) * 0.07], [Math.PI / 2, 0, r() * 6], [1, 1, 1]])
  // o'ng: ikki qavatli shina javoni
  for (const dx of [-RACK.w / 2, RACK.w / 2])
    for (const dz of [-0.28, 0.28]) s.bar.push([[RACK.x + dx, FLOOR + 1.05, RACK.z + dz], [0, 0, 0], [0.05, 2.1, 0.05]])
  for (const y of [0.3, 1.25]) {
    for (const dz of [-0.2, 0.2]) s.bar.push([[RACK.x, FLOOR + y, RACK.z + dz], [0, 0, 0], [RACK.w, 0.05, 0.05]])
    for (let i = 0; i < 6; i++) s.tire.push([[RACK.x - 0.98 + i * 0.39, FLOOR + y + 0.33, RACK.z], [0, Math.PI / 2 + 0.35, 0], [1, 1, 1]])
  }
  // panjara
  const rz = 13
  for (const y of [0.5, 0.8, 1.1]) s.bar.push([[0, FLOOR + y, rz], [0, 0, 0], [rz * 2, 0.045, 0.045]])
  for (let x = -12; x <= 12; x += 2) s.bar.push([[x, FLOOR + 0.55, rz], [0, 0, 0], [0.06, 1.1, 0.06]])
  // shift ostidagi to'sinlar
  for (const z of [4.7, 9.4, 14]) s.beamBar.push([[0, H - 0.16, z], [0, 0, 0], [WALL * 2, 0.32, 0.2]])
  return s
})()

const _side = new THREE.Matrix4()
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()

// Ro'yxatdagi buyumni to'rt tomonga ham qo'yadi
function FourSides({ items, geometry, material, order = 0 }) {
  const ref = useRef()
  const n = items.length * 4
  useLayoutEffect(() => {
    for (let k = 0; k < 4; k++) {
      _side.makeRotationY((k * Math.PI) / 2)
      items.forEach(([p, r, s], i) => {
        _m.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), _s.set(...s)).premultiply(_side)
        ref.current.setMatrixAt(k * items.length + i, _m)
      })
    }
    ref.current.instanceMatrix.needsUpdate = true
  }, [items])
  return <instancedMesh ref={ref} args={[geometry, material, n]} frustumCulled={false} renderOrder={order} />
}

function makeAssets() {
  const tex = {
    floor: floorTexture(), ceiling: ceilingTexture(), pillar: pillarTexture(), wall: wallTexture(),
    podium: podiumTexture(), poster: posterTexture(), beam: beamTexture(),
  }
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o })
  // "bake" — yorug'lik teksturaning o'zida: emissive orqali qo'shimcha chiroqsiz ko'rinadi
  const baked = (map, k, o) => std({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: k, ...o })
  const mat = {
    pillar: baked(tex.pillar, 0.75),
    ceiling: baked(tex.ceiling, 0.55, { roughness: 0.6 }),
    wall: baked(tex.wall, 0.6),
    poster: baked(tex.poster, 0.45),
    podium: std({ map: tex.podium, roughness: 0.5 }),
    podiumSide: std({ color: '#565c5f', roughness: 0.45, metalness: 0.3 }),
    rim: std({ color: '#aeb6b8', roughness: 0.3, metalness: 0.7 }),
    collar: std({ color: '#39434a', roughness: 0.55, metalness: 0.4 }),
    steel: std({ color: '#4c5358', roughness: 0.45, metalness: 0.7 }),
    rubber: std({ color: '#26282a', roughness: 0.8 }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color('#eefaff').multiplyScalar(3), toneMapped: false }),
    beam: new THREE.MeshBasicMaterial({
      map: tex.beam, color: '#cfe9f2', transparent: true, opacity: 0.4, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    }),
  }
  const geo = {
    box: new THREE.BoxGeometry(),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 32),
    plane: new THREE.PlaneGeometry(),
    tire: new THREE.TorusGeometry(0.235, 0.11, 12, 28),
    beam: new THREE.CylinderGeometry(0.16, 0.75, 1, 24, 1, true),
  }
  const dispose = () => [tex, mat, geo].forEach((set) => Object.values(set).forEach((x) => x.dispose()))
  return { tex, mat, geo, dispose }
}

export function UndergroundHall({ m }) {
  const { tex, mat, geo, dispose } = useMemo(makeAssets, [])
  useEffect(() => dispose, [dispose])
  const size = WALL * 2

  return (
    <group rotation-y={YAW}>
      <mesh rotation-x={-Math.PI / 2} position-y={FLOOR} receiveShadow>
        <planeGeometry args={[size, size]} />
        <Mirror
          map={tex.floor}
          blur={[300, 80]}
          resolution={1024}
          mixBlur={0.9}
          mixStrength={m.reflect}
          mirror={0.35}
          roughness={0.75}
          metalness={0.1}
          color={m.floor}
        />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position-y={H} material={mat.ceiling}>
        <planeGeometry args={[size, size]} />
      </mesh>
      {[0, 1, 2, 3].map((k) => (
        <group key={k} rotation-y={(k * Math.PI) / 2}>
          <mesh position={[0, (H + FLOOR) / 2, WALL]} rotation-y={Math.PI} material={mat.wall}>
            <planeGeometry args={[size, H - FLOOR]} />
          </mesh>
        </group>
      ))}

      {/* Podium: usti y = 0 da, mashina shu yerda turadi */}
      <mesh position-y={FLOOR / 2 - 0.004} material={mat.podiumSide}>
        <cylinderGeometry args={[PODIUM_R, PODIUM_R + 0.1, -FLOOR, 96, 1, true]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.004} material={mat.podium} receiveShadow>
        <circleGeometry args={[PODIUM_R, 96]} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position-y={-0.02} material={mat.rim}>
        <torusGeometry args={[PODIUM_R, 0.022, 8, 128]} />
      </mesh>

      <FourSides items={SIDE.pillar} geometry={geo.cyl} material={mat.pillar} />
      <FourSides items={SIDE.collar} geometry={geo.cyl} material={mat.collar} />
      <FourSides items={SIDE.lamp} geometry={geo.box} material={mat.lamp} />
      <FourSides items={SIDE.poster} geometry={geo.plane} material={mat.poster} />
      <FourSides items={SIDE.tire} geometry={geo.tire} material={mat.rubber} />
      <FourSides items={SIDE.bar} geometry={geo.box} material={mat.steel} />
      <FourSides items={SIDE.beamBar} geometry={geo.box} material={mat.collar} />
      <FourSides items={SIDE.beam} geometry={geo.beam} material={mat.beam} order={2} />
    </group>
  )
}

// Kuzovdagi aks (Environment) uchun zal yorug'liklari: shift lampalari, ustunlar, devorlar
export function HallLights() {
  return (
    <group rotation-y={YAW}>
      {[-6, -2, 2, 6].map((z) => (
        <Lightformer key={z} intensity={5} color="#f6f8f8" rotation-x={Math.PI / 2} position={[0, H, z]} scale={[9, 0.7, 1]} />
      ))}
      <Lightformer intensity={0.9} color="#b4bcbf" rotation-x={Math.PI / 2} position={[0, H + 0.2, 0]} scale={[32, 32, 1]} />
      <Lightformer intensity={0.22} color="#a8a19b" rotation-x={-Math.PI / 2} position={[0, -1, 0]} scale={[32, 32, 1]} />
      {[0, 1, 2, 3].map((k) => (
        <group key={k} rotation-y={(k * Math.PI) / 2}>
          <Lightformer intensity={0.6} color="#a3a9ab" rotation-y={Math.PI} position={[0, 2.5, WALL]} scale={[32, 6, 1]} />
          {[-PILLAR.x, PILLAR.x].map((x) => (
            <Lightformer key={x} intensity={2.2} color="#dcecf2" rotation-y={Math.PI} position={[x, 3.4, PILLAR.z]} scale={[1.2, 2.6, 1]} />
          ))}
        </group>
      ))}
    </group>
  )
}
