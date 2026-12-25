import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { Mirror } from '../scene/Mirror'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { grain, rng, stains, texture } from '../scene/NightStreet'
import { live, useRace } from './race'
import { LANE_W } from './tracks'

// ─────────────────────────────────────────────────────────────────────────────
//  "Tungi trassa": ikki polosali yo'lak. Start chizig'i z = 0, mashinalar −Z ga yuradi, marra z = −length.
//  Umumiy qismlar (darvoza, svetofor, tomoshabin, ufq…) shu yerdan eksport qilinadi — Street.jsx ham ishlatadi.
//  Hammasi kodda yasaladi. Ko'cha chiroqlari haqiqiy "light" emas: yorug'ligi vertex ranglariga yozib qo'yilgan
//  (glow()), mashinadagi aks esa Environment'ni burish bilan yugurtiriladi (RaceLights).
// ─────────────────────────────────────────────────────────────────────────────

const LANE = LANE_W / 2 // yo'lak o'rtasi: o'yinchi +LANE (o'ngda), raqib −LANE
const HALF = 6.5 // yo'lning yarim eni
export const FROM = 140 // orqada
export const TO = -1720 // marradan keyin to'xtash uchun joy
export const LEN = FROM - TO
const MID = (FROM + TO) / 2
export const STEP = 40 // chiroqlar orasi (RaceLights ham shunga bog'liq)
const LAMP_Y = 8.6
const LAMP_X = 5.4
export const LAMPS = Array.from({ length: Math.floor(LEN / STEP) }, (_, i) => FROM - 20 - i * STEP)

// Trassaning og'ir qismlari (geometriya, tekstura, material) bir marta yasaladi va poyga ekrani yopilguncha saqlanadi:
// karta yoki masofa qayta almashtirilganda kutilmaydi
const kept = new Map()
export function keep(key, make) {
  if (!kept.has(key)) kept.set(key, make())
  return kept.get(key)
}
export function freeTracks() {
  for (const set of kept.values()) Object.values(set).forEach((x) => x.dispose?.())
  kept.clear()
}
// Mayda donadorlik: bitta bo'lakka chizilib, yo'l bo'ylab takrorlanadi (butun teksturaga chizish sekin)
export function asphalt(g, S, tile, n) {
  const c = document.createElement('canvas')
  c.width = c.height = tile
  grain(c.getContext('2d'), tile, tile, n, 11, 0.24, 2)
  g.fillStyle = g.createPattern(c, 'repeat')
  g.fillRect(0, 0, S, S)
}

export const basic = (o) => new THREE.MeshBasicMaterial(o)
const _o = new THREE.Object3D()
const _c = new THREE.Color()

// (x, y, z) nuqtaga ko'cha chiroqlaridan tushadigan yorug'lik
function glow(x, y, z) {
  const k = Math.round((FROM - 20 - z) / STEP)
  let s = 0
  for (let i = k - 1; i <= k + 1; i++) {
    const lz = FROM - 20 - i * STEP
    for (const lx of [-LAMP_X, LAMP_X]) {
      const d2 = (x - lx) ** 2 + (LAMP_Y - y) ** 2 + (z - lz) ** 2
      s += 1 / (1 + d2 / 42) ** 1.6
    }
  }
  return s
}

// Vertex rangi = rang × (fon + chiroq)
export function bake(geo, color, amb = 0.16, gain = 3.4, at = glow) {
  const p = geo.attributes.position
  const n = geo.attributes.normal
  const out = new Float32Array(p.count * 3)
  _c.set(color)
  for (let i = 0; i < p.count; i++) {
    // yuqoriga va yo'lga qaragan yuzalar yorug'roq
    const face = 0.5 + 0.35 * Math.max(0, n.getY(i)) + 0.3 * Math.max(0, -n.getX(i) * Math.sign(p.getX(i)))
    const g = at(p.getX(i), p.getY(i), p.getZ(i)) * gain * (n.getY(i) > 0.99 ? 1 : face)
    out[i * 3] = _c.r * (amb * 0.85 + g)
    out[i * 3 + 1] = _c.g * (amb * 0.92 + g * 0.93)
    out[i * 3 + 2] = _c.b * (amb * 1.25 + g * 0.8)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3))
  return geo
}
export const flat = (g) => (g.index ? g.toNonIndexed() : g)
export const box = (w, h, d, x, y, z, seg = 1) => new THREE.BoxGeometry(w, h, d, 1, 1, seg).translate(x, y, z)

/* ── Teksturalar ── */

// Yo'l: 1 tekstura = 13 × 13 m. Chiziqlar va yo'laklarda rezina izi
const roadTexture = () =>
  texture(1024, 1024, (g, S) => {
    const m = S / (HALF * 2)
    const X = (x) => (x + HALF) * m
    g.fillStyle = '#74757c'
    g.fillRect(0, 0, S, S)
    grain(g, S, S, 70000, 11, 0.24, 2)
    stains(g, S, 14, 12, '16,16,22', 0.4)
    for (const lane of [-LANE, LANE])
      for (const dx of [-0.8, 0.8]) {
        const gr = g.createLinearGradient(X(lane + dx - 0.36), 0, X(lane + dx + 0.36), 0)
        gr.addColorStop(0, 'rgba(10,10,14,0)')
        gr.addColorStop(0.5, 'rgba(10,10,14,0.42)')
        gr.addColorStop(1, 'rgba(10,10,14,0)')
        g.fillStyle = gr
        g.fillRect(X(lane + dx - 0.36), 0, 0.72 * m, S)
      }
    g.fillStyle = '#f4f4f0'
    for (const x of [-4.7, 4.7]) g.fillRect(X(x - 0.07), 0, 0.14 * m, S)
    g.fillStyle = '#f0c93a'
    for (let i = 0; i < 2; i++) g.fillRect(X(-0.07), (i * S) / 2, 0.14 * m, S * 0.26)
  }, true)

export const facadeTexture = () =>
  texture(1024, 1024, (g, S) => {
    const r = rng(21)
    g.fillStyle = '#2b3042'
    g.fillRect(0, 0, S, S)
    grain(g, S, S, 9000, 22, 0.12)
    const n = 16
    const c = S / n
    for (let y = 0; y < n; y++) {
      g.fillStyle = '#1d2130'
      g.fillRect(0, y * c, S, 5) // qavat orasidagi tasma
      for (let x = 0; x < n; x++) {
        const lit = r() < 0.3
        const [px, py, w, h] = [x * c + 13, y * c + 17, c - 26, c - 32]
        g.fillStyle = '#3c4257'
        g.fillRect(px - 3, py - 3, w + 6, h + 6)
        g.fillStyle = '#10131d'
        g.fillRect(px, py, w, h)
        if (lit) {
          g.globalAlpha = 0.3 + r() * 0.5
          g.fillStyle = r() < 0.8 ? `rgb(255,${185 + r() * 45},${105 + r() * 70})` : '#bfe0ff'
          g.fillRect(px, py, w, h)
          g.fillStyle = 'rgba(20,14,10,0.55)' // parda
          if (r() < 0.6) g.fillRect(px, py, w * (0.2 + r() * 0.25), h)
          if (r() < 0.4) g.fillRect(px, py, w, h * (0.2 + r() * 0.3))
          g.globalAlpha = 1
        }
        g.fillStyle = '#3c4257'
        g.fillRect(px + w / 2 - 1, py, 2.5, h)
        g.fillRect(px, py + h * 0.32, w, 2)
        if ((x * 7 + 3) % 5 === 0) {
          g.fillStyle = '#343a4e' // balkon
          g.fillRect(px - 9, py + h * 0.55, w + 18, h * 0.62)
        }
      }
    }
  }, true)

// Yon to'siqdagi bannerlar: 1 tekstura = 48 × 1.1 m
const bannerTexture = () =>
  texture(4096, 96, (g, w, h) => {
    const list = [['UZ TUNING HOUSE', '#11151a', '#d3ef8a'], ['1000 M DRAG', '#b9d532', '#11151a'], ['TOSHKENT TUNI', '#14213f', '#ffffff'], ['NITRO', '#c4212f', '#ffffff'], ['UZ TUNING HOUSE', '#e9edf0', '#11151a'], ['TEZKOR', '#e28a1c', '#11151a']]
    const s = w / list.length
    list.forEach(([t, bg, fg], i) => {
      g.fillStyle = bg
      g.fillRect(i * s, 0, s, h)
      g.fillStyle = fg
      g.font = 'italic 900 62px "Arial Black", Arial, sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(t, (i + 0.5) * s, h / 2 + 3)
    })
  }, true)

// Masofa raqamlari: 4 × 3 katak, 100 … 900
export const numbersTexture = () =>
  texture(1024, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    g.fillStyle = '#fff'
    g.font = '900 104px "Arial Black", Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (let i = 0; i < 9; i++) g.fillText(String((i + 1) * 100), ((i % 4) + 0.5) * (w / 4), (Math.floor(i / 4) + 0.52) * (h / 3))
  })
export const cell = (geo, i) => {
  const uv = geo.attributes.uv
  for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % 4) + uv.getX(k)) / 4, 1 - (Math.floor(i / 4) + 1 - uv.getY(k)) / 3)
  return geo
}

export const gateTexture = (text, sub, col) =>
  texture(2048, 192, (g, w, h) => {
    g.fillStyle = '#06080b'
    g.fillRect(0, 0, w, h)
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    g.shadowColor = col
    g.shadowBlur = 22
    g.fillStyle = col
    g.font = 'italic 900 132px "Arial Black", Arial, sans-serif'
    g.fillText(text, w / 2, h / 2 + 6)
    g.shadowBlur = 0
    g.fillStyle = '#e9edf0'
    g.font = 'italic 900 44px "Arial Black", Arial, sans-serif'
    for (const x of [w * 0.15, w * 0.85]) g.fillText(sub, x, h / 2 + 4)
    // LED nuqtalari
    g.fillStyle = 'rgba(0,0,0,0.35)'
    for (let x = 0; x < w; x += 6) g.fillRect(x, 0, 2, h)
    for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2)
  })

export const checker = (nx, ny) =>
  texture(nx * 32, ny * 32, (g) => {
    for (let x = 0; x < nx; x++)
      for (let y = 0; y < ny; y++) {
        g.fillStyle = (x + y) % 2 ? '#f2f2ee' : '#0c0c0f'
        g.fillRect(x * 32, y * 32, 32, 32)
      }
  })

// Ufqdagi shahar (aylana): televizion minora, ko'p qavatli binolar. Fon rangi — SKY
export const SKY = '#0b1022'
export const skylineTexture = () =>
  texture(4096, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h)
    gr.addColorStop(0, SKY)
    gr.addColorStop(0.55, '#1a2140')
    gr.addColorStop(0.86, '#4a4468')
    gr.addColorStop(1, '#5c4f6c')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    const r = rng(77)
    g.fillStyle = '#fff'
    for (let i = 0; i < 260; i++) {
      g.globalAlpha = 0.15 + r() * 0.5
      g.fillRect(r() * w, r() * h * 0.5, 1.6, 1.6)
    }
    g.globalAlpha = 1
    for (const [n, col, top, bw, lit] of [[110, '#2a3154', 0.72, 52, 0.22], [90, '#161b30', 0.8, 64, 0.34]])
      for (let i = 0; i < n; i++) {
        const x = (i / n) * w + (r() - 0.5) * 30
        const W = bw * (0.5 + r() * 0.7)
        const T = h * (top + (r() - 0.35) * 0.16)
        g.fillStyle = col
        g.fillRect(x, T, W, h - T)
        for (let y = T + 5; y < h; y += 7)
          for (let xx = x + 3; xx < x + W - 4; xx += 6)
            if (r() < lit) {
              g.fillStyle = r() < 0.8 ? `rgba(255,${200 + r() * 40},140,${0.3 + r() * 0.6})` : 'rgba(170,215,255,0.7)'
              g.fillRect(xx, y, 2.6, 3.2)
            }
      }
    // Toshkent teleminorasi: uch oyoq, ikki "savat", uzun nayza. Yo'l oxirida (tekstura o'rtasi) sal chapda
    for (const x of [w * 0.487, w * 0.987]) {
      const base = h
      g.strokeStyle = '#8fb4ff'
      g.shadowColor = '#5b8cff'
      g.shadowBlur = 12
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(x - 26, base)
      g.lineTo(x - 4, h * 0.47)
      g.moveTo(x + 26, base)
      g.lineTo(x + 4, h * 0.47)
      g.stroke()
      g.lineWidth = 1.2
      for (let y = h * 0.52; y < base; y += 16) {
        const k = ((y - h * 0.47) / (base - h * 0.47)) * 22 + 4
        g.strokeRect(x - k, y, k * 2, 0.5)
      }
      g.fillStyle = '#c9dcff'
      g.fillRect(x - 3, h * 0.2, 6, h * 0.8)
      g.fillRect(x - 13, h * 0.56, 26, 12)
      g.fillRect(x - 9, h * 0.44, 18, 9)
      g.fillStyle = '#ff4a4a'
      g.shadowColor = '#ff2a2a'
      g.fillRect(x - 1.2, h * 0.08, 2.4, h * 0.13)
      g.shadowBlur = 0
    }
  }, true)

/* ── Geometriya ── */

// Barg to'pi: notekis shar (umumiy cho'qqilar bir xil suriladi — yoriq bo'lmaydi)
export function leaves(R, r, detail = 2) {
  const g = new THREE.IcosahedronGeometry(R, detail)
  const p = g.attributes.position
  const [a, b, c] = [r() * 6, r() * 6, r() * 6]
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i) / R, p.getY(i) / R, p.getZ(i) / R]
    const k = 1 + 0.16 * Math.sin(x * 5 + a) * Math.sin(y * 6 + b) + 0.13 * Math.sin(z * 8 + c + y * 5)
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 1.1, p.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
}

function buildWorld(length) {
  const stands = [[6, 84], [70 - length, 110]] // tribunalar [boshi, uzunligi]: startda va marrada
  const r = rng(5)
  // yo'l
  const road = new THREE.PlaneGeometry(HALF * 2, LEN, 13, Math.round(LEN / 2.5)).rotateX(-Math.PI / 2).translate(0, 0, MID)
  const uv = road.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, -road.attributes.position.getZ(i) / (HALF * 2))
  bake(road, '#ffffff', 0.42, 7.5)
  road.rotateX(Math.PI / 2) // MeshReflectorMaterial normalni +Z deb oladi

  const seg = Math.round(LEN / 5)
  const plain = []
  const add = (g, col, amb, gain) => plain.push(bake(flat(g), col, amb, gain))
  // yon yer, yo'lka
  for (const s of [-1, 1]) {
    add(new THREE.PlaneGeometry(70, LEN, 6, seg / 2).rotateX(-Math.PI / 2).translate(s * (HALF + 35.8), -0.03, MID), '#3b4048', 0.2, 2.6)
    // beton to'siq
    const shape = new THREE.Shape([[0, 0], [0.62, 0], [0.42, 0.28], [0.36, 0.9], [0.26, 0.9], [0.2, 0.28]].map(([x, y]) => new THREE.Vector2(x - 0.31, y)))
    add(new THREE.ExtrudeGeometry(shape, { depth: LEN, steps: seg, bevelEnabled: false }).translate(s * (HALF + 0.35), 0, TO), '#a9abb2', 0.2, 3)
  }
  // chiroq ustunlari
  for (const z of LAMPS)
    for (const s of [-1, 1]) {
      add(box(0.16, LAMP_Y + 0.2, 0.16, s * 7.5, (LAMP_Y + 0.2) / 2, z), '#5a606c', 0.35, 1.2)
      add(box(2.3, 0.1, 0.12, s * 6.4, LAMP_Y + 0.2, z), '#5a606c', 0.35, 1.2)
    }
  // darvozalar: start va marra
  for (const z of [-4, -length]) {
    for (const s of [-1, 1]) add(box(0.5, 6.6, 0.5, s * 7.5, 3.3, z), '#3a414c', 0.5, 2)
    add(box(15.5, 0.24, 0.7, 0, 7.05, z), '#3a414c', 0.5, 2)
    add(box(15.5, 0.24, 0.7, 0, 5.45, z), '#3a414c', 0.5, 2)
  }
  const crowd = []
  for (const [z0, len] of stands)
    for (const s of [-1, 1])
      for (let row = 0; row < 6; row++) {
        const x = s * (9.6 + row * 1.05)
        const y = 0.7 + row * 0.55
        add(box(1.05, y, len, x, y / 2, z0 - len / 2, 12), row % 2 ? '#4d5564' : '#424a58', 0.4, 2.4)
        for (let z = z0 - 0.6; z > z0 - len; z -= 0.62) if (r() < 0.72) crowd.push([x + (r() - 0.5) * 0.3, y, z + (r() - 0.5) * 0.25, 0.85 + r() * 0.3, r()])
      }

  // daraxtlar: yo'l bo'yidagi qator
  for (let z = FROM; z > TO; z -= 11)
    for (const s of [-1, 1]) {
      if (stands.some(([z0, len]) => z < z0 + 8 && z > z0 - len - 10)) continue // tribuna o'rni
      const x = s * (11.5 + r() * 2.4)
      const h = 4.5 + r() * 3.5
      const zz = z + (r() - 0.5) * 5
      add(new THREE.CylinderGeometry(0.1, 0.16, h * 0.5, 5).translate(x, h * 0.25, zz), '#4a3b30', 0.25, 2)
      for (let k = 0; k < 4; k++) add(leaves(0.8 + r() * 0.6, r).translate(x + (r() - 0.5) * 1.5, h * (0.5 + k * 0.14), zz + (r() - 0.5) * 1.5), ['#26342a', '#2d3b2b', '#243029', '#33412d'][k], 0.2, 1.7)
    }

  // binolar
  const houses = []
  for (const s of [-1, 1])
    for (let z = FROM; z > TO; ) {
      const w = 14 + r() * 20
      const d = 12 + r() * 12
      const h = r() < 0.18 ? 38 + r() * 34 : 11 + r() * 20
      const x = s * (30 + d / 2 + r() * 10)
      const g = box(d, h, w, x, h / 2, z - w / 2).toNonIndexed()
      const [u0, v0] = [Math.floor(r() * 16) / 16, Math.floor(r() * 16) / 16]
      const p = g.attributes.position
      const n = g.attributes.normal
      for (let i = 0; i < p.count; i++) {
        const side = Math.abs(n.getX(i)) > 0.5
        if (Math.abs(n.getY(i)) > 0.5) g.attributes.uv.setXY(i, 0.005, 0.005)
        else g.attributes.uv.setXY(i, u0 + Math.round((side ? w : d) / 3) * 0.0625 * g.attributes.uv.getX(i), v0 + (Math.round(h / 3.2) * 0.0625 * p.getY(i)) / h)
      }
      const tint = _c.setHSL(r() < 0.5 ? 0.62 : 0.08, 0.25, 0.42 + r() * 0.3)
      const col = new Float32Array(p.count * 3)
      for (let i = 0; i < p.count; i++) tint.toArray(col, i * 3)
      g.setAttribute('color', new THREE.BufferAttribute(col, 3))
      houses.push(g)
      z -= w + 3 + r() * 12
    }

  // yon bannerlar
  const banners = []
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(LEN, 1.1, seg, 1).rotateY(-s * Math.PI / 2).translate(s * (HALF + 0.42), 1.5, MID)
    for (let i = 0; i < g.attributes.uv.count; i++) g.attributes.uv.setX(i, (g.attributes.uv.getX(i) * LEN) / 48)
    banners.push(bake(g, '#ffffff', 0.3, 3))
  }

  // masofa raqamlari: yo'lda va yon tomonda
  const nums = []
  const boards = []
  for (let i = 0; i < 9 && (i + 1) * 100 < length; i++) {
    const z = -(i + 1) * 100
    for (const s of [-1, 1]) {
      nums.push(cell(new THREE.PlaneGeometry(2.3, 3.4).rotateX(-Math.PI / 2).translate(s * LANE, 0.004, z), i))
      boards.push(cell(new THREE.PlaneGeometry(2.6, 1.7).translate(s * 8.4, 3.6, z + 0.09), i))
      add(box(2.7, 1.3, 0.12, s * 8.4, 3.6, z), '#0d1016', 1, 0)
      add(box(0.12, 3.6, 0.12, s * 8.4, 1.8, z), '#5a606c', 0.4, 2)
    }
  }

  const all = { plain, houses, banners, nums, boards }
  const geo = Object.fromEntries(Object.entries(all).map(([k, list]) => [k, mergeGeometries(list)]))
  Object.values(all).flat().forEach((g) => g.dispose())
  return { ...geo, road, crowd }
}

/* ── Qismlar ── */

export function Instances({ items, geometry, material, children }) {
  const ref = useRef()
  useLayoutEffect(() => {
    items.forEach(({ pos, scale = [1, 1, 1], color }, i) => {
      _o.position.set(...pos)
      _o.rotation.set(0, 0, 0)
      _o.scale.set(...scale)
      _o.updateMatrix()
      ref.current.setMatrixAt(i, _o.matrix)
      if (color) ref.current.setColorAt(i, _c.set(color))
    })
    ref.current.instanceMatrix.needsUpdate = true
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true
  }, [items])
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} frustumCulled={false}>{children}</instancedMesh>
}

// Start chirog'i ("archa"): uch sariq — 3, 2, 1; yashil — ketdik
const TREE = [0, 1, 2, 3].flatMap((row) => [-1, 1].map((s) => [row, s]))
export function StartTree() {
  const ref = useRef()
  const on = useRace((s) => s.phase === 'count' || s.phase === 'run') // tanlash ekranida kamerani to'smasin
  useLayoutEffect(() => {
    TREE.forEach(([row, s], i) => {
      _o.position.set(s * 0.17, 2.1 - row * 0.36, 0.09)
      _o.rotation.set(0, 0, 0)
      _o.scale.set(1, 1, 0.5)
      _o.updateMatrix()
      ref.current.setMatrixAt(i, _o.matrix)
      ref.current.setColorAt(i, _c.set('#111'))
    })
    ref.current.instanceMatrix.needsUpdate = true
  }, [])
  useFrame(() => {
    const t = live.t
    TREE.forEach(([row], i) => {
      const lit = row === 3 ? t >= 0 : t < 0 && t >= row - 3
      _c.set(row === 3 ? '#1dff5a' : '#ffb01c').multiplyScalar(lit ? 5 : 0.07)
      ref.current.setColorAt(i, _c)
    })
    ref.current.instanceColor.needsUpdate = true
  })
  return (
    <group position={[0, 0, -7]} visible={on}>
      <mesh position={[0, 1.2, 0]}>
        <boxGeometry args={[0.1, 2.4, 0.1]} />
        <meshBasicMaterial color="#2a2f38" />
      </mesh>
      <mesh position={[0, 1.56, 0]}>
        <boxGeometry args={[0.66, 1.6, 0.12]} />
        <meshBasicMaterial color="#0a0c10" />
      </mesh>
      <instancedMesh ref={ref} args={[undefined, undefined, TREE.length]} frustumCulled={false}>
        <sphereGeometry args={[0.13, 20, 14]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  )
}

// Ufq kamera bilan birga yuradi — doim bir xil uzoqlikda
export function Horizon({ map }) {
  const ref = useRef()
  useFrame(({ camera }) => ref.current.position.set(0, 76, camera.position.z))
  return (
    <mesh ref={ref} renderOrder={-2} frustumCulled={false}>
      <cylinderGeometry args={[640, 640, 170, 64, 1, true]} />
      <meshBasicMaterial map={map} side={THREE.BackSide} fog={false} depthWrite={false} />
    </mesh>
  )
}

// light — kunduzi kiyimlar yorug'roq
export function Crowd({ list, light = 1 }) {
  const geo = useMemo(() => mergeGeometries([box(0.4, 0.62, 0.3, 0, 0.42, 0), new THREE.SphereGeometry(0.13, 6, 5).translate(0, 0.88, 0)].map(flat)), [])
  const items = useMemo(() => {
    const cols = ['#7d2a34', '#2c4a86', '#8c8f98', '#23262e', '#8f7a35', '#2f6b4c', '#6b3f7d', '#b9bcc4']
    return list.map(([x, y, z, h, k]) => ({ pos: [x, y, z], scale: [1, h, 1], color: _c.set(cols[Math.floor(k * cols.length)]).multiplyScalar((0.16 + ((k * 7) % 1) * 0.3) * light).getHex() }))
  }, [list, light])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <Instances items={items} geometry={geo}>
      <meshBasicMaterial />
    </Instances>
  )
}

export function Track({ length }) {
  const { crowd, ...geo } = keep(`tungi-${length}`, () => buildWorld(length))
  const tex = keep('tungi-tex', () => {
    const sky = skylineTexture()
    sky.wrapS = THREE.RepeatWrapping
    return {
      road: roadTexture(), facade: facadeTexture(), banner: bannerTexture(), nums: numbersTexture(), sky,
      start: gateTexture('START', 'UZ TUNING HOUSE', '#d3ef8a'), check: checker(26, 4),
    }
  })
  const { finish } = keep(`marra-${length}`, () => ({ finish: gateTexture('MARRA', `${Math.round(length)} METR`, '#ff5a4a') }))
  const mat = keep('tungi-mat', () => ({
    plain: basic({ vertexColors: true }),
    houses: basic({ map: tex.facade, vertexColors: true }),
    banners: basic({ map: tex.banner, vertexColors: true, side: THREE.DoubleSide }),
    nums: basic({ map: tex.nums, transparent: true, opacity: 0.75, depthWrite: false }),
    boards: basic({ map: tex.nums, color: new THREE.Color('#d3ef8a').multiplyScalar(1.6), transparent: true, depthWrite: false, toneMapped: false }),
  }))

  const heads = useMemo(() => LAMPS.flatMap((z) => [-1, 1].map((s) => ({ pos: [s * LAMP_X, LAMP_Y + 0.1, z] }))), [])
  // to'siq ustidagi qaytargichlar: tezlik shulardan seziladi
  const cats = useMemo(() => {
    const out = []
    for (let z = FROM; z > TO; z -= 8) for (const s of [-1, 1]) out.push({ pos: [s * (HALF + 0.32), 0.96, z], color: s < 0 ? '#ff7a1c' : '#ff3030' })
    return out
  }, [])

  return (
    <group>
      <mesh geometry={geo.road} rotation-x={-Math.PI / 2} receiveShadow frustumCulled={false}>
        <Mirror
          map={tex.road} vertexColors resolution={512} blur={[220, 60]} mixBlur={0.9} mixStrength={5} mirror={0.7}
          roughness={0.82} metalness={0} color="#8e9098" envMapIntensity={0.15}
        />
      </mesh>
      {Object.keys(mat).map((k) => <mesh key={k} geometry={geo[k]} material={mat[k]} frustumCulled={false} renderOrder={mat[k].transparent ? 1 : 0} />)}
      <Horizon map={tex.sky} />
      <Crowd list={crowd} />
      <Instances items={heads}>
        <boxGeometry args={[0.9, 0.09, 0.34]} />
        <meshBasicMaterial color={[5, 4.5, 3.6]} toneMapped={false} />
      </Instances>
      <Instances items={cats}>
        <boxGeometry args={[0.1, 0.08, 0.16]} />
        <meshBasicMaterial color={[2.2, 2.2, 2.2]} toneMapped={false} />
      </Instances>
      {[[-3.6, tex.start], [0.4 - length, finish]].map(([z, map]) => (
        <group key={z} position={[0, 6.25, z]}>
          <mesh>
            <planeGeometry args={[14.4, 1.35]} />
            <meshBasicMaterial map={map} color={[1.5, 1.5, 1.5]} toneMapped={false} />
          </mesh>
          <mesh position-z={-0.8} rotation-y={Math.PI}>
            <planeGeometry args={[14.4, 1.35]} />
            <meshBasicMaterial map={map} color={[1.5, 1.5, 1.5]} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* start chizig'i va marra kataklari */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, -0.15]} renderOrder={1}>
        <planeGeometry args={[9.4, 0.3]} />
        <meshBasicMaterial color="#e9ece6" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, -length - 1]} renderOrder={1}>
        <planeGeometry args={[13, 2]} />
        <meshBasicMaterial map={tex.check} />
      </mesh>
      <StartTree />
    </group>
  )
}

/* ── Mashinadagi aks ── */

// Tepadagi chiroqlar qatori X o'qi atrofida teng burchakda turadi. Mashina yurganda muhit bir chiroq oralig'icha
// buriladi va boshiga qaytadi — nur chiziqlari kuzov ustidan uzluksiz oqadi.
const ARC = Math.PI / 9
export function RaceLights() {
  useFrame(({ scene }) => {
    const x = live.view[0].x
    scene.environmentRotation.set(((x / STEP) % 1) * ARC, 0, 0)
  })
  return (
    <Environment resolution={256}>
      <color attach="background" args={['#0a0d18']} />
      {[-3, -2, -1, 0, 1, 2, 3, 4].map((i) =>
        [-1, 1].map((s) => {
          const a = (i - 0.5) * ARC
          return (
            <Lightformer key={`${i}${s}`} intensity={9} color={s < 0 ? '#ffe2b8' : '#e6ecff'} position={[s * 3.4, Math.cos(a) * 7, -Math.sin(a) * 7]} scale={[1.6, 0.7, 1]} onUpdate={(o) => o.lookAt(0, 0, 0)} />
          )
        }),
      )}
      {/* yonlarda shahar nuri, tepada osmon */}
      <Lightformer intensity={0.5} color="#6d7bb0" rotation-x={Math.PI / 2} position={[0, 14, 0]} scale={[60, 60, 1]} />
      <Lightformer intensity={0.7} color="#c99a6a" position={[-14, 1.6, 0]} rotation-y={Math.PI / 2} scale={[60, 2.4, 1]} />
      <Lightformer intensity={0.7} color="#7f9ae0" position={[14, 1.6, 0]} rotation-y={-Math.PI / 2} scale={[60, 2.4, 1]} />
    </Environment>
  )
}
