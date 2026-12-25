import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { grain, rng, stains, texture } from '../scene/NightStreet'
import { HAZE, SUN, T_IN, T_OUT, TOP, lay, rise, roofed, skin, skyTexture, sunOf, sunny, turfTexture, under } from './day'
import { NOON } from './moods'
import { DAY_FACADES, buildPlaces } from './olympic'
import { AD_W, adsTexture, boardsTexture, rowUv } from './Street'
import plan from './yangi.json'
import {
  Crowd, FROM, LAMPS, LEN, StartTree, TO, Instances, asphalt, basic, box, cell, checker, flat, gateTexture, keep, numbersTexture,
} from './Track'
import { ADS, BOARDS, LANE_W, MAX_PLAYERS, laneX, walls } from './tracks'

// ─────────────────────────────────────────────────────────────────────────────
//  Trassa: Yangi O'zbekiston ko'chasi, kunduzi. Start z = 0, mashinalar markazga (g'arbga), −Z ga yuradi.
//  Yangi O'zbekiston bog'i (o'ngda) → Mustaqillik monumenti → tunnel → marra → Olimpiya shaharchasi (chapda) va Expo.
//  Joylar xaritadan: yangi.json (tools/magistral.mjs), binolar — olympic.js, quyosh va yer balandligi — day.js.
//
//  Kesim (chapdan o'ngga): gulzor | gazon | qarshi yo'l | to'siq | 4 ta poyga polosasi | gazon | xizmat yo'li | park.
//  Yo'l doim y = 0 da: tunnel oldida atrofdagi yer ko'tariladi (day.js → rise). Yorug'lik vertex rangiga yozilgan.
// ─────────────────────────────────────────────────────────────────────────────

export const HALF = 11.6 // poyga yo'lining yarim eni
const MID = (FROM + TO) / 2
const [LEFT, RIGHT] = [-27, 13.5] // tunnel va unga tushish joyidagi devorlar
const CANAL = [-347, -370] // Chirchiq tomonga ketgan kanal
const FENCE = -52 // panel devor shu yergacha, keyin park
const LAMP_Y = 11
const spot = (kind) => plan.joylar.find((q) => q.kind === kind).o
const seatsOf = (length) => [[2, 70, true], [60 - length, 90, length < 700]] // tribunalar [boshi, uzunligi, o'ngda ham bormi]
const ADS_AT = [[-150, -1], [-262, 1], [-440, 1], [-1150, 1], [-1240, -1]] // katta shchitlar [z, tomoni]

/* ── Teksturalar ── */

// Poyga yo'li: 1 tekstura = 23.2 × 23.2 m. Chetida uzluksiz (sariq yoki oq), orasida oq uzuq chiziqlar
export const roadTexture = (edge = '#f0b51e', base = '#8b8a86') =>
  texture(2048, 2048, (g, S) => {
    const m = S / (HALF * 2)
    const X = (x) => (x + HALF) * m
    g.fillStyle = base
    g.fillRect(0, 0, S, S)
    asphalt(g, S, 512, 12000)
    stains(g, S, 18, 12, '40,40,46', 0.2)
    for (let i = 0; i < MAX_PLAYERS; i++)
      for (const dx of [-0.8, 0.8]) {
        const x = laneX(i, MAX_PLAYERS) + dx
        const gr = g.createLinearGradient(X(x - 0.4), 0, X(x + 0.4), 0)
        gr.addColorStop(0, 'rgba(24,24,28,0)')
        gr.addColorStop(0.5, 'rgba(24,24,28,0.15)')
        gr.addColorStop(1, 'rgba(24,24,28,0)')
        g.fillStyle = gr
        g.fillRect(X(x - 0.4), 0, 0.8 * m, S)
      }
    g.fillStyle = edge
    for (const x of [-9.55, 9.55]) g.fillRect(X(x - 0.1), 0, 0.2 * m, S)
    g.fillStyle = '#f2f2ee'
    for (const x of [-1, 0, 1]) for (let i = 0; i < 2; i++) g.fillRect(X(x * LANE_W - 0.075), (i * S) / 2, 0.15 * m, S * 0.18)
  }, true)

// Gulzor qiyaligi: pastda maysa, tepada sariq, qizil va kumushrang gullar. 1 tekstura = 24 m
const flowersTexture = () =>
  texture(2048, 512, (g, w, h) => {
    const r = rng(23)
    g.fillStyle = '#5f9a33'
    g.fillRect(0, 0, w, h)
    const dab = (x, y, s, col) => {
      g.fillStyle = col
      for (const dx of [-w, 0, w]) g.fillRect(x + dx, y, s, s * 0.7)
    }
    for (let i = 0; i < 16000; i++) dab(r() * w, r() * h, 3 + r() * 5, ['#6fae3c', '#4f8429', '#83bd4b', '#3f6f22'][Math.floor(r() * 4)])
    // gul to'plari: bir xil rang bir joyda
    const beds = [['#f4c91d', '#ffe04a', '#e0a512'], ['#b5532a', '#8f3b22', '#c96a3a'], ['#8e9a86', '#6f7d6a', '#a7b19c'], ['#3d6b2c', '#2f5522', '#4d7f36']]
    for (let i = 0; i < 90; i++) {
      const x = r() * w
      const top = r() < 0.5
      const y = h * (top ? 0.03 + r() * 0.14 : 0.2 + r() * 0.36)
      const set = beds[top ? 0 : 1 + Math.floor(r() * 3)]
      const [rx, ry] = [60 + r() * 130, 14 + r() * 30]
      for (let k = 0; k < 420; k++) {
        const [a, q] = [r() * 6.283, Math.sqrt(r())]
        dab(x + Math.cos(a) * q * rx, y + Math.sin(a) * q * ry, 3 + r() * 6, set[Math.floor(r() * 3)])
      }
    }
  }, true)

// Panel devor (o'ngda): oq g'isht ustun, bej panellar, jigarrang tik yo'llar. 1 tekstura = 16 m
const fenceTexture = () =>
  texture(1024, 192, (g, w, h) => {
    g.fillStyle = '#cfc9bd'
    g.fillRect(0, 0, w, h)
    g.fillStyle = 'rgba(110,104,94,0.4)'
    for (let y = 48; y < h; y += 48) g.fillRect(0, y, w, 2)
    for (let i = 0; i < 6; i++) {
      const x = 150 + i * 145
      const gr = g.createLinearGradient(x, 0, x + 38, 0)
      gr.addColorStop(0, '#a4713a')
      gr.addColorStop(0.5, '#c08a4c')
      gr.addColorStop(1, '#8a5c2c')
      g.fillStyle = gr
      g.fillRect(x, 16, 38, h - 34)
    }
    g.fillStyle = '#eceef0'
    g.fillRect(0, 0, 96, h)
    g.fillRect(0, 0, w, 14)
    const r = rng(33)
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(110,122,140,${0.12 + r() * 0.3})`
      g.fillRect(r() * 90, r() * h, 9, 4)
    }
    g.fillStyle = '#8d8a84'
    g.fillRect(0, h - 18, w, 18)
  }, true)

// Tunnelga tushish devorlari: qovurg'ali bej panel. 1 tekstura = 8 m, bo'yi 7 m
const ribsTexture = () =>
  texture(512, 448, (g, w, h) => {
    g.fillStyle = '#cbc3b1'
    g.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += 16) {
      g.fillStyle = 'rgba(92,84,70,0.42)'
      g.fillRect(x, 0, 5, h)
      g.fillStyle = 'rgba(255,252,244,0.4)'
      g.fillRect(x + 8, 0, 4, h)
    }
    g.fillStyle = 'rgba(80,74,64,0.55)'
    g.fillRect(0, 0, 3, h)
  }, true)

// Tillarang girih panjara. 1 tekstura = 4.8 × 1.2 m
const latticeTexture = () =>
  texture(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    g.strokeStyle = '#c99c40'
    g.lineWidth = 9
    const c = 128
    for (let x = 0; x <= w; x += c)
      for (const y of [64, 192]) {
        // sakkiz qirrali yulduz va uni bog'lovchi chiziqlar
        for (const t of [0, Math.PI / 4]) {
          g.beginPath()
          for (let k = 0; k <= 4; k++) g.lineTo(x + Math.cos(t + (k * Math.PI) / 2) * 50, y + Math.sin(t + (k * Math.PI) / 2) * 50)
          g.stroke()
        }
        g.beginPath()
        g.moveTo(x - 64, y)
        g.lineTo(x + 64, y)
        g.moveTo(x, y - 64)
        g.lineTo(x, y + 64)
        g.stroke()
      }
    g.fillStyle = '#6b5a48'
    g.fillRect(0, 0, w, 22)
    g.fillRect(0, h - 16, w, 16)
    for (const x of [0, w / 2]) g.fillRect(x, 0, 26, h)
  }, true)

const signTexture = () =>
  texture(1024, 320, (g, w, h) => {
    g.fillStyle = '#0f57b0'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#ffffff'
    g.lineWidth = 8
    g.strokeRect(14, 14, w - 28, h - 28)
    g.fillStyle = '#ffffff'
    g.textBaseline = 'middle'
    g.font = '700 66px Arial, sans-serif'
    g.fillText('Olimpiya shaharchasi', 190, h * 0.31)
    g.fillText('Toshkent markazi', 190, h * 0.7)
    // o'qlar: chapga va to'g'riga
    g.lineWidth = 15
    g.lineCap = g.lineJoin = 'round'
    for (const [x, y, a] of [[100, h * 0.31, -Math.PI / 2], [100, h * 0.7, 0]]) {
      g.save()
      g.translate(x, y)
      g.rotate(a)
      g.beginPath()
      g.moveTo(0, 42)
      g.lineTo(0, -40)
      g.moveTo(-24, -14)
      g.lineTo(0, -42)
      g.lineTo(24, -14)
      g.stroke()
      g.restore()
    }
  })

// Yozuvlar: yo'l bo'yidagi yirik harflar va park nomi (shaffof fonda)
const namesTexture = () =>
  texture(4096, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const write = (text, y, back, front) => {
      g.font = '900 210px "Arial Black", Arial, sans-serif'
      const k = Math.min(1.25, (w * 0.97) / g.measureText(text).width)
      g.save()
      g.translate(w / 2, y)
      g.scale(k, 1)
      g.fillStyle = back
      g.fillText(text, 9 / k, 10)
      g.fillStyle = front
      g.fillText(text, 0, 0)
      g.restore()
    }
    write("YANGI O'ZBEKISTON", h * 0.27, '#2a211c', '#efe9dc')
    write("YANGI O'ZBEKISTON BOG'I", h * 0.77, '#1d4d2c', '#ffffff')
  })

/* Daraxtlar atlasi: 0–1 yosh (tirgovichli), 2–3 katta, 4 archa. Har biri 512 × 1024, ildizi pastda */
const TREE_N = 5
export const treesTexture = () =>
  texture(512 * TREE_N, 1024, (g, W, H) => {
    g.clearRect(0, 0, W, H)
    const r = rng(41)
    const green = [[36, 62, 22], [60, 96, 32], [92, 134, 46], [132, 170, 70]]
    const leaf = (x, y, s, k) => {
      const c = green[Math.max(0, Math.min(3, Math.round(k * 3)))]
      const q = 0.86 + r() * 0.28
      g.fillStyle = `rgb(${c.map((v) => Math.round(v * q))})`
      g.beginPath()
      g.ellipse(x, y, s, s * 0.62, r() * 3.14, 0, 6.29)
      g.fill()
    }
    const branch = (x0, y0, x1, y1, w) => {
      g.strokeStyle = '#6d5b49'
      g.lineWidth = w
      g.beginPath()
      g.moveTo(x0, y0)
      g.quadraticCurveTo((x0 + x1) / 2, y1 + (y0 - y1) * 0.35, x1, y1)
      g.stroke()
    }
    // barg to'pi: chap-tepasi quyoshda, o'ng-pasti soyada
    const clump = (cx, cy, R, n, s) => {
      for (let i = 0; i < n; i++) {
        const [a, q] = [r() * 6.283, Math.sqrt(r())]
        const [dx, dy] = [Math.cos(a) * q, Math.sin(a) * q]
        leaf(cx + dx * R, cy + dy * R * 0.8, s * (0.7 + r() * 0.6), 0.5 - dx * 0.3 - dy * 0.42 + (r() - 0.5) * 0.35)
      }
    }
    for (let t = 0; t < TREE_N; t++) {
      g.save()
      g.beginPath()
      g.rect(t * 512 + 4, 4, 504, 1020)
      g.clip()
      const cx = t * 512 + 256
      if (t < 2) {
        branch(cx, 1024, cx + 6, 60, 13)
        for (let i = 0; i < 34; i++) {
          const y = 90 + i * 17 + r() * 14
          const wide = 34 + Math.sin(Math.min(1, (y - 60) / 640) * 2.6) * 128
          const x = cx + (r() - 0.5) * 2 * wide
          branch(cx, y + 50, x, y, 4)
          for (let k = 0; k < 14; k++) leaf(x + (r() - 0.5) * 70, y + 10 + (r() - 0.5) * 60, 10, r() * 0.3)
          clump(x, y, 24 + r() * 26, 46, 7.5)
        }
      } else if (t < 4) {
        branch(cx, 1024, cx, 380, 34)
        const tops = Array.from({ length: 40 }, () => { const [a, q] = [r() * 6.283, Math.sqrt(r())]; return [cx + Math.cos(a) * q * 178, 380 + Math.sin(a) * q * 300] }).sort((a, b) => b[1] - a[1])
        for (const [x, y] of tops.slice(0, 14)) branch(cx, 640, x, y, 9)
        // orqadagi to'q barglar, keyin oldingi yorug'lari
        for (const [x, y] of tops) { g.globalAlpha = 1; for (let i = 0; i < 70; i++) leaf(x + (r() - 0.5) * 150, y + (r() - 0.5) * 130, 11, 0.05 + r() * 0.2) }
        for (const [x, y] of tops) clump(x - 6, y - 10, 62, 170, 7.5)
      } else {
        branch(cx, 1024, cx, 80, 18)
        for (let i = 0; i < 34; i++) {
          const v = i / 33
          const [y, wide] = [70 + v * 850, 18 + v * 176]
          for (let k = 0; k < 40 + v * 120; k++) {
            const u = (r() - 0.5) * 2
            const c = 0.5 - u * 0.3 + (r() - 0.5) * 0.4
            const q = 0.75 + c * 0.6
            g.strokeStyle = `rgb(${Math.round(44 * q)},${Math.round(84 * q)},${Math.round(50 * q)})`
            g.lineWidth = 5
            const x = cx + u * wide
            g.beginPath()
            g.moveTo(x, y + Math.abs(u) * 26)
            g.lineTo(x + u * 20, y + 28 + Math.abs(u) * 40)
            g.stroke()
          }
        }
      }
      g.restore()
    }
  })

const shadeTexture = () =>
  texture(128, 128, (g, S) => {
    const r = rng(3)
    for (let i = 0; i < 26; i++) {
      const [a, q] = [r() * 6.28, r() * 0.3]
      const [x, y, R] = [S / 2 + Math.cos(a) * q * S, S / 2 + Math.sin(a) * q * S, S * (0.1 + r() * 0.12)]
      const gr = g.createRadialGradient(x, y, 0, x, y, R)
      gr.addColorStop(0, 'rgba(8,16,12,0.34)')
      gr.addColorStop(1, 'rgba(8,16,12,0)')
      g.fillStyle = gr
      g.fillRect(0, 0, S, S)
    }
  })

/* ── Yo'l va atrofi ── */

const GRASS = '#6fa03c'
const LAWN = '#619539'
const SOIL = '#c0aa80'
const PATH = '#c9c2b4'
// parkdagi yo'laklar [x, z → x, z]: monument maydonidan taraladi
const PATHS = [[34, -385, 218, -522], [34, -735, 222, -612], [34, -80, 300, -330], [150, -188, 420, -120]]
// maysa hamma joyda bir xil emas: katta dog'lar
const patchy = (a, b) => {
  const [ca, cb, out] = [new THREE.Color(a), new THREE.Color(b), new THREE.Color()]
  return (x, y, z) => out.lerpColors(ca, cb, 0.5 + 0.28 * Math.sin(x * 0.045 + 1.3 * Math.sin(z * 0.021)) + 0.22 * Math.sin(z * 0.06 + x * 0.02))
}

// W shaklidagi temir to'siq (yo'l bo'ylab); side — qaysi tomonga qaraydi
export const RAIL = [[0, 0.78], [0.075, 0.72], [0.02, 0.645], [0.02, 0.605], [0.075, 0.53], [0, 0.47]]
export function rail(x, side, z0, z1) {
  return skin(Math.max(1, Math.round((z0 - z1) / 20)), RAIL.length - 1, (u, v) => { const [d, y] = RAIL[Math.round(v * (RAIL.length - 1))]; return [x + side * d, y, z0 + (z1 - z0) * u] }, { flip: side < 0 })
}

// Poyga yo'li: tekis tasma. tone(z) — [r, g, b]: tunnel ichida qorong'i
export function roadStrip(tone) {
  const road = new THREE.PlaneGeometry(HALF * 2, LEN, 1, Math.round(LEN / 3)).rotateX(-Math.PI / 2).translate(0, 0, MID)
  const [p, uv] = [road.attributes.position, road.attributes.uv]
  const tint = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    uv.setY(i, -p.getZ(i) / (HALF * 2))
    tint.set(tone(p.getZ(i)), i * 3)
  }
  road.setAttribute('color', new THREE.BufferAttribute(tint, 3))
  return road
}

function buildHighway(length) {
  const r = rng(5)
  const road = roadStrip((z) => Array(3).fill(1 - 0.5 * roofed(z)))

  const sets = { plain: [], turf: [], flowers: [], fence: [], ribs: [], lattice: [], signs: [], names: [], sign: [], nums: [], boards: [], shadows: [] }
  const add = (g, col, k, even) => sets.plain.push(sunny(flat(g), col, k, even))
  const ground = (g, col, k) => sets.turf.push(sunny(g, col, k))
  const zones = (z0, z1, cut) => { // [z0 … z1] dan cut oralig'ini olib tashlaydi
    const out = []
    if (z0 > cut[0]) out.push([z0, Math.max(z1, cut[0])])
    if (z1 < cut[1]) out.push([Math.min(z0, cut[1]), z1])
    return out.filter(([a, b]) => a > b)
  }
  const tube = [T_IN, T_OUT]
  const wet = (z, pad = 0) => z < CANAL[0] + pad && z > CANAL[1] - pad

  /* yer */
  const flatLevel = () => 0
  const dark = (x, y, z) => { const k = 1 - 0.7 * roofed(z); return new THREE.Color('#85868a').multiplyScalar(k) }
  ground(lay(LEFT, -HALF, FROM, TO, { y: -0.02, level: flatLevel, dz: 6, tile: 6 }), dark, 0.98) // qarshi yo'l
  ground(lay(HALF, RIGHT, FROM, TO, { y: -0.01, level: flatLevel, dz: 6, tile: 6 }), dark, 0.98)
  for (const x of [-25.6, -13.9]) for (const [a, b] of zones(FROM, TO, tube)) add(lay(x - 0.09, x + 0.09, a, b, { y: 0.012, level: flatLevel, dz: 60 }), '#e8ad1c')
  for (const x of [-21.7, -17.8]) for (let z = FROM; z > TO; z -= 11.6) if (!roofed(z - 2)) add(box(0.15, 0.01, 4, x, 0.008, z - 2), '#e9e9e4')
  const grass = patchy(GRASS, '#93bb55')
  const lawn = patchy(LAWN, '#86b04c')
  const soil = patchy(SOIL, '#93a45a')
  ground(lay(RIGHT, 19, FROM, TO, { nx: 2 }), grass)
  ground(lay(19.35, 27.3, FROM, TO, { tile: 6 }), '#8b8b8d', 0.8) // xizmat yo'li
  for (const x of [19.17, 27.45]) add(lay(x - 0.18, x + 0.18, FROM, TO, { y: 0.1 }), '#e6e6e2')
  ground(lay(27.6, 29, FROM, TO), grass)
  ground(lay(29, 32, FROM, TO, { tile: 5 }), '#c58a76', 0.86) // qizg'ish velo-yo'lak (parkning chetida)
  // o'ng tomon: boshida ekin dalasi, keyin park, tunneldan keyin universitet va Expo hududi
  // uzoqdagi yer va yo'lning davomi: ufqqacha uzilmasin
  for (const [a, b] of [[FROM + 1000, FROM], [TO, TO - 1300]]) {
    ground(lay(-1350, LEFT, a, b, { nx: 3, dz: 100, tile: 14 }), soil)
    ground(lay(RIGHT, 1350, a, b, { nx: 3, dz: 100, tile: 14 }), soil)
    ground(lay(LEFT, RIGHT, a, b, { y: -0.02, dz: 100, tile: 6 }), '#85868a', 0.98)
  }
  for (const [x0, x1] of [[-1350, -640], [640, 1350]]) ground(lay(x0, x1, FROM, TO, { nx: 3, dz: 60, tile: 14 }), soil)
  ground(lay(32, 640, FROM, CANAL[0], { nx: 14, dz: 24 }), lawn)
  ground(lay(32, 460, CANAL[1], -760, { nx: 12, dz: 16 }), lawn)
  ground(lay(460, 640, CANAL[1], -760, { nx: 3, dz: 40 }), soil)
  ground(lay(32, 640, -760, TO, { nx: 12, dz: 16 }), patchy('#b9b2a2', '#8fa35e'))
  // chap tomon: gazon, gulzor qiyaligi; tunnel yonida — yangi ekilgan ko'chatzor
  ground(lay(-33, -26.4, FROM, -600, { nx: 2 }), grass)
  add(lay(-36, -33, FROM, -600, { y: 0.02 }), PATH, 0.92)
  const slope = (x) => 4 * Math.min(1, Math.max(0, (-36.5 - x) / 8.5))
  for (const [a, b] of zones(FROM, -560, CANAL)) {
    const g = lay(-45, -36, a, b, { nx: 5 })
    const [q, t] = [g.attributes.position, g.attributes.uv]
    for (let i = 0; i < q.count; i++) {
      q.setY(i, slope(q.getX(i)))
      t.setXY(i, -q.getZ(i) / 24, (-36 - q.getX(i)) / 9)
    }
    g.computeVertexNormals()
    // gullar bo'laklab: orasida toza maysa
    const bed = (z) => Math.sin(z * 0.031 + 1) > -0.25
    sets.flowers.push(sunny(g, '#ffffff', 1.02))
    for (let z = a; z > b; z -= 24) if (!bed(z - 12)) ground(lay(-45, -36, z, Math.max(b, z - 24), { nx: 5 }), grass)
    add(box(0.5, 2.4, a - b, -45.4, 5.1, (a + b) / 2), '#a5a7ab') // kulrang devor
    add(box(0.7, 0.2, a - b, -45.4, 6.4, (a + b) / 2), '#c4c6c9')
  }
  // gulzor ustidagi maysa bo'laklarini qiyalikka ko'tarish
  for (const g of sets.turf) {
    const q = g.attributes.position
    if (q.getX(0) > -35.9 || q.getX(0) < -45.1) continue
    for (let i = 0; i < q.count; i++) q.setY(i, slope(q.getX(i)) + 0.05)
  }
  ground(lay(-640, -45.4, FROM, -560, { nx: 14, dz: 24 }), patchy('#c4b18a', '#93a55c'))
  ground(lay(-640, -36, -560, TO, { nx: 16, dz: 16 }), patchy('#bca97c', '#7fa448'))
  ground(lay(-36, LEFT, -600, TO, { nx: 2 }), grass)

  /* kanal va ko'prik panjaralari */
  const mid = (CANAL[0] + CANAL[1]) / 2
  for (const [x0, x1] of [[-640, -26.4], [32, 640]]) {
    add(lay(x0, x1, CANAL[0] + 1, CANAL[1] - 1, { y: 0.07, nx: 4 }), '#4f93b5', 1.05)
    for (const z of CANAL) add(box(x1 - x0, 0.7, 0.6, (x0 + x1) / 2, 0.3, z), '#c9c7c0')
  }
  for (const x of [-26.7, 13.2, 32]) {
    add(box(0.3, 0.45, 30, x, 0.22, mid), '#d8d6cf')
    const g = new THREE.PlaneGeometry(30, 1.1).rotateY(Math.PI / 2).translate(x, 1, mid)
    for (let i = 0; i < 4; i++) g.attributes.uv.setX(i, (g.attributes.uv.getX(i) * 30) / 4.8)
    sets.lattice.push(sunny(flat(g), '#ffffff', 1, 0.85))
  }

  /* temir to'siqlar: ajratgich va chap chet */
  const posts = []
  for (const [x, side, z0, z1] of [[-13.1, -1, FROM, T_IN + 2], [-13.1, -1, T_OUT - 2, TO], [-26.5, 1, FROM, -618], [-26.5, 1, -1084, TO]]) {
    add(rail(x, side, z0, z1), '#c3c8cc')
    for (let z = z0 - 1; z > z1; z -= 4) posts.push({ pos: [x - side * 0.08, 0.38, z], scale: [0.09, 0.76, 0.14] })
  }

  /* chiroqlar: bir ustunda ikki egri yelka (yo'lga uzun, orqaga qisqa) */
  const heads = []
  for (const z of LAMPS)
    for (const [x, s] of [[18.4, -1], [-29, 1]]) {
      if (z < T_IN + 12 && z > T_OUT - 12) continue
      const y0 = rise(z)
      add(new THREE.CylinderGeometry(0.09, 0.17, LAMP_Y - 1.6, 6).translate(x, y0 + (LAMP_Y - 1.6) / 2, z), '#7f8d9c')
      for (const [dir, long, top] of [[s, 3.6, LAMP_Y], [-s, 1.7, LAMP_Y - 1.4]]) {
        const arm = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, y0 + top - 2.4, z), new THREE.Vector3(x + dir * 0.3, y0 + top + 0.1, z), new THREE.Vector3(x + dir * long, y0 + top, z))
        add(new THREE.TubeGeometry(arm, 7, 0.07, 5), '#7f8d9c')
        heads.push({ pos: [x + dir * (long + 0.35), y0 + top - 0.02, z], scale: [0.95, 0.12, 0.34], color: '#59626c' })
      }
    }

  /* start va marra darvozalari */
  for (const z of [-4, -length]) {
    for (const x of [-12.6, 12.6]) add(box(0.6, 7.6, 0.6, x, 3.8, z), '#d9dde0')
    for (const y of [6.25, 8]) add(box(25.8, 0.26, 0.8, 0, y, z), '#d9dde0')
    sets.shadows.push(shadowQuad(-HALF, HALF, z - 5.4, z - 6.9))
  }
  /* tribunalar */
  const crowd = []
  const seats = seatsOf(length)
  const bySeats = (z, pad) => seats.some(([z0, len]) => z < z0 + pad && z > z0 - len - pad)
  for (const [z0, len, both] of seats)
    for (const s of both ? [-1, 1] : [-1])
      for (let row = 0; row < 4; row++) {
        const x = s * (14.3 + row * 1.05)
        const y = 0.9 + row * 0.55
        add(box(1.05, y, len, x, y / 2, z0 - len / 2, 1), row % 2 ? '#c4cad0' : '#aab2ba')
        for (let z = z0 - 0.6; z > z0 - len; z -= 0.68) if (r() < 0.72) crowd.push([x + (r() - 0.5) * 0.3, y, z + (r() - 0.5) * 0.25, 0.85 + r() * 0.3, r()])
      }
  // tunnel ustida va devor bo'yida turgan tomoshabinlar
  if (length > 700) for (let z = T_OUT - 4; z > -length - 60; z -= 0.8) if (r() < 0.55) crowd.push([RIGHT + 0.9 + r() * 1.3, rise(z), z, 0.9 + r() * 0.25, r()])
  for (let x = LEFT + 1; x < RIGHT; x += 0.75) if (r() < 0.6) crowd.push([x, TOP + 0.1, T_IN - 1.6 - r() * 1.5, 0.9 + r() * 0.25, r()])

  /* tunnel */
  buildTunnel(sets, add, ground, grass)
  // yo'l ko'rsatkichi
  for (const x of [-12.9, 14.4]) add(box(0.4, 8.6, 0.4, x, 4.3, -640), '#8c96a0')
  add(box(27.6, 0.35, 0.35, 0.75, 8.4, -640), '#8c96a0')
  sets.sign.push(sunny(flat(new THREE.PlaneGeometry(11.5, 3.6).translate(-3.4, 8.3, -639.7)), '#ffffff', 1, 0.95))
  add(box(11.7, 3.8, 0.1, -3.4, 8.3, -639.85), '#aab0b6')

  /* katta shchitlar va masofa belgilari */
  ADS_AT.filter(([z]) => !bySeats(z, 8)).forEach(([z, s], i) => {
    const x = s > 0 ? 23.5 : -31.5
    const y = rise(z)
    sets.signs.push(sunny(flat(rowUv(new THREE.PlaneGeometry(11, 5.5).translate(x, y + 8.4, z + 0.24), i % BOARDS.length, BOARDS.length)), '#ffffff', 1, 0.95))
    add(box(11.4, 5.9, 0.4, x, y + 8.4, z), '#5d6570')
    for (const dx of [-4.9, 4.9]) add(box(0.34, 5.6, 0.34, x + dx, y + 2.8, z), '#8c96a0')
  })
  for (let i = 0; i < 9 && (i + 1) * 100 < length; i++) {
    const z = -(i + 1) * 100
    for (let k = 0; k < MAX_PLAYERS; k++) sets.nums.push(cell(new THREE.PlaneGeometry(2.3, 3.4).rotateX(-Math.PI / 2).translate(laneX(k, MAX_PLAYERS), 0.006, z), i))
    if (roofed(z)) continue
    for (const x of [-12.6, 12.6]) {
      sets.boards.push(cell(new THREE.PlaneGeometry(2.6, 1.7).translate(x, 3.6, z + 0.09), i))
      add(box(2.7, 1.3, 0.12, x, 3.6, z), '#12406f')
      add(box(0.12, 3.6, 0.12, x, 1.8, z), '#8c96a0')
    }
  }

  /* o'ngda panel devor, keyin park */
  const panel = (x, z0, z1) => {
    const g = new THREE.PlaneGeometry(z0 - z1, 3.1).rotateY(-Math.PI / 2).translate(x, 1.5, (z0 + z1) / 2)
    const t = g.attributes.uv
    for (let i = 0; i < t.count; i++) t.setX(i, (t.getX(i) * (z0 - z1)) / 16)
    sets.fence.push(sunny(flat(g), '#ffffff', 1.12))
  }
  panel(34, FROM, FENCE)
  for (let z = FROM; z > FENCE; z -= 16) add(box(0.8, 3.7, 1.5, 34.1, 1.85, z - 0.75), '#e9ebed')

  const mon = spot('monument')
  // monumentga boradigan keng xiyobon, maydon va kesib o'tuvchi yo'laklar
  ground(lay(32, mon[0], mon[1] + 9, mon[1] - 9, { y: 0.05, tile: 5 }), '#d3ccbd', 0.95)
  add(new THREE.CircleGeometry(58, 48).rotateX(-Math.PI / 2).translate(mon[0], 0.09, mon[1]), '#d6d0c2', 0.95)
  add(new THREE.RingGeometry(58, 61, 48).rotateX(-Math.PI / 2).translate(mon[0], 0.11, mon[1]), '#a9a294')
  for (const [ax, az, bx, bz] of PATHS) {
    const l = Math.hypot(bx - ax, bz - az)
    add(new THREE.PlaneGeometry(6, l).rotateX(-Math.PI / 2).rotateY(Math.atan2(ax - bx, az - bz)).translate((ax + bx) / 2, 0.06, (az + bz) / 2), PATH, 0.92)
  }
  // park nomi: tosh supada yirik harflar, haydovchiga qiya qaragan
  const plinth = (g) => g.rotateY(-0.42).translate(47, 0, mon[1] + 24)
  add(plinth(box(22, 1.1, 2.4, 0, 0.55, 0)), '#bdb6a8')
  sets.names.push(sunny(flat(plinth(row2(new THREE.PlaneGeometry(21, 2.5).translate(0, 2.3, 0.2), 1))), '#ffffff', 1, 0.95))
  // devor ustidagi yirik harflar
  sets.names.push(sunny(flat(row2(new THREE.PlaneGeometry(52, 5).rotateY(Math.PI / 2).translate(-45.2, 8.9, -190), 0)), '#ffffff', 1, 0.95))
  for (let z = -167; z >= -213; z -= 5.75) add(box(0.12, 4.6, 0.12, -45.7, 8.7, z), '#6b6f75')

  // xiyobon bo'yida rangli bayroqlar
  for (let i = 0; i < 10; i++)
    for (const s of [-1, 1]) {
      const [x, z] = [46 + i * 14, mon[1] + s * 11]
      add(new THREE.CylinderGeometry(0.06, 0.09, 11, 5).translate(x, 5.5, z), '#dfe3e6')
      const wave = (u) => Math.sin(u * 5 + i) * 0.28 * u
      add(skin(6, 1, (u, v) => [x - u * 1.1, 8.2 + v * 2.4 - u * u * 0.5, z + wave(u) + u * 3.2]), ['#2f8fd0', '#f2f4f5', '#2fa04c'][i % 3], 1, 0.9)
    }

  /* chapda: bezakli elektr minoralari va machtalar */
  const pylon = pylonGeometry()
  for (const [x, z, k] of [[-150, 30, 1], [-168, -215, 1.05], [-190, -470, 1]]) add(pylon.clone().scale(k, k, k).translate(x, 0, z), '#8e98a3', 1.05)
  pylon.dispose()
  for (let i = 0; i < 9; i++) {
    const [x, z] = [-110 - r() * 90, 60 - i * 66 + r() * 20]
    add(new THREE.ConeGeometry(1.3, 20 + r() * 8, 4, 1, true).translate(x, 11, z), '#8f99a4')
  }

  /* Olimpiya shaharchasi: binolar atrofidagi maydonlar va ularni ulovchi qizil yo'laklar */
  const patch = (g, dy, col, k) => {
    const [q, t] = [g.attributes.position, g.attributes.uv]
    for (let i = 0; i < q.count; i++) {
      q.setY(i, rise(q.getZ(i)) + dy)
      t.setXY(i, q.getX(i) / 5, q.getZ(i) / 5)
    }
    ground(flat(g), col, k)
  }
  const [velo, stad, fire] = ['velotrek', 'stadion', 'olov'].map(spot)
  for (const [[x, z], R, col] of [[velo, 104, '#d2cbbc'], [stad, 142, '#d2cbbc'], [[fire[0] + 20, fire[1] - 28], 62, '#dcd6c9']]) {
    patch(new THREE.RingGeometry(0.1, R, 56, 14).rotateX(-Math.PI / 2).translate(x, 0, z), 0.08, col, 0.95)
    patch(new THREE.RingGeometry(R, R + 9, 56, 1).rotateX(-Math.PI / 2).translate(x, 0, z), 0.1, '#b5594a')
  }
  for (const pts of [[velo, [-330, -1010], fire, [-270, -1190], [-282, -1279]], [stad, [-360, -1075], fire], [fire, [-150, -1120], [-60, -1100]]]) {
    const way = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)))
    const n = 40
    patch(skin(n, 1, (u, v) => { const [a, t] = [way.getPoint(u), way.getTangent(u)]; return [a.x - t.z * (v - 0.5) * 13, 0, a.z + t.x * (v - 0.5) * 13] }), 0.13, '#b5594a', 0.96)
  }

  /* sport maydonchalari, quyosh panelli avtoturargoh */
  for (const { kind, o } of plan.joylar) {
    const [x, z, w, d, a] = o
    const y = rise(z)
    const put = (g, dy, col, k) => add(g.rotateX(-Math.PI / 2).rotateY((-a * Math.PI) / 180).translate(x, y + dy, z), col, k)
    if (kind === 'maydon') {
      put(new THREE.PlaneGeometry(w + 8, d + 8), 0.25, '#b04a3c')
      put(new THREE.PlaneGeometry(w - 4, d - 4), 0.35, '#3f8a34')
    }
  }
  for (let i = 0; i < 6; i++)
    for (let k = 0; k < 2; k++) {
      const [x, z] = [-74 - k * 34, -716 - i * 13]
      const y = rise(z)
      add(new THREE.BoxGeometry(30, 0.3, 7).rotateX(0.14).translate(x, y + 4.2, z), '#4b5a70', 1.1)
      for (const dx of [-13, 0, 13]) add(box(0.3, 4.2, 0.3, x + dx, y + 2.1, z), '#c9cdd1')
    }

  /* daraxtlar [tur: yosh, katta, archa] */
  const trees = [[], [], [], [], []]
  const stakes = []
  const shades = []
  const taken = plan.joylar.filter((q) => q.o.length > 2).map(({ o: [x, z, w, d] }) => [x, z, Math.hypot(w, d) / 2 + 5]).concat([[fire[0] + 20, fire[1] - 28, 64]])
  const free = (x, z) => !wet(z, 3) && !taken.some(([a, b, R]) => (x - a) ** 2 + (z - b) ** 2 < R * R) && (x - mon[0]) ** 2 + (z - mon[1]) ** 2 > 66 ** 2
  const plant = (type, x, z, h, shade = true) => {
    const y = rise(z)
    trees[type].push({ x, y, z, h, turn: r() * 3 })
    if (shade) shades.push([x, y, z, h])
  }
  const young = (x, z, h = 5.2 + r() * 1.8) => {
    if (wet(z, 2)) return
    plant(r() < 0.5 ? 0 : 1, x, z, h)
    stakes.push({ pos: [x, rise(z), z] })
  }
  // daraxtlar monumentni to'smasin: haydovchi yo'lda ketayotib unga qaraydigan yo'nalishlar ochiq qoladi
  const eyes = [8, -60, -130, -200, -270, -340]
  const view = (x, z) => eyes.some((e) => z < e && z > mon[1] && Math.abs(Math.atan2(x - 2, e - z) - Math.atan2(mon[0] - 2, e - mon[1])) < 0.055)
  const adsNear = (z, s) => ADS_AT.some(([a, side]) => side === s && z < a + 9 && z > a - 3)
  for (let z = FROM - 4; z > TO; z -= 10) {
    if (z < T_IN + 4 && z > T_OUT - 4) continue
    if (!seats.some(([z0, len, both]) => both && z < z0 + 3 && z > z0 - len - 3)) young(15.9, z)
    if (!adsNear(z, -1)) young(-30.8, z - 3)
    if (r() < 0.8 && Math.abs(z - mon[1]) > 14 && !view(28.3, z - 5)) young(28.3, z - 5, 4.4 + r() * 1.4)
  }
  // park: to'p-to'p katta daraxtlar va archalar
  const onPath = (x, z) => Math.abs(z - mon[1]) < 15 || PATHS.some(([ax, az, bx, bz]) => x > ax - 6 && x < bx + 6 && Math.abs(z - az - ((x - ax) * (bz - az)) / (bx - ax)) < 8)
  for (let i = 0; i < 620; i++) {
    const x = 37 + r() ** 1.5 * 360
    const z = FENCE - 8 - r() * 710
    if (!free(x, z) || onPath(x, z) || (x < 70 && Math.abs(z - mon[1] - 24) < 24)) continue
    if (view(x, z)) continue
    const t = r()
    plant(t < 0.4 ? 0 : t < 0.7 ? 2 + (i % 2) : 4, x, z, t < 0.4 ? 5 + r() * 3 : 7 + r() * 5, x < 190)
  }
  for (let i = 0; i < 130; i++) plant(2 + (i % 2), 40 + r() * 200, FROM - r() * 180, 8 + r() * 6, false) // devor ortidagi eski daraxtlar
  // tunnel atrofi va Olimpiya shaharchasi: yosh ko'chatlar
  for (let i = 0; i < 640; i++) {
    const s = r() < 0.72 ? -1 : 1
    const x = s < 0 ? -40 - r() ** 1.4 * 330 : 37 + r() ** 1.4 * 260
    const z = -600 - r() * 1080
    if (!free(x, z) || (s > 0 && z > -765) || (x < -52 && x > -128 && z < -704 && z > -792)) continue
    const t = r()
    plant(t < 0.62 ? i % 2 : t < 0.82 ? 2 + (i % 2) : 4, x, z, (t < 0.62 ? 4.5 : 6) + r() * 3, x > -170 && x < 140)
  }
  for (let i = 0; i < 110; i++) plant(2 + (i % 2), (r() < 0.5 ? -1 : 1) * (240 + r() * 330), FROM - r() * (LEN - 40), 8 + r() * 7, false)
  // tunnel tomi: yashil maydon
  for (let i = 0; i < 16; i++) { const [x, z] = [LEFT + 2 + r() * 38, T_IN - 40 - r() * 46]; trees[4].push({ x, y: TOP, z, h: 3 + r() * 2.4, turn: r() * 3 }) }

  const places = buildPlaces(add)
  const all = { ...sets, ...places }
  for (const g of sets.plain) for (const k of ['normal', 'uv']) g.deleteAttribute(k) // xotira: rangli sirtlarga kerak emas
  const geo = {}
  for (const [k, list] of Object.entries(all)) if (list.length) geo[k] = mergeGeometries(list)
  Object.values(all).flat().forEach((g) => g.dispose())
  return { geo, road, crowd, trees, stakes, shades, posts, heads }
}

// tekstura 2 qatorli: 0 — tepasi
const row2 = (g, i) => rowUv(g, i, 2)
export const shadowQuad = (x0, x1, z0, z1) => new THREE.PlaneGeometry(x1 - x0, z0 - z1).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0.01, (z0 + z1) / 2)

// Bezakli minora: to'rtta egri oyoq, tepasida halqa ("quyosh")
function pylonGeometry() {
  const list = []
  const line = (pts, R = 0.22, n = 10) => list.push(flat(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), n, R, 4)))
  for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    line([[a * 13, 0, b * 13], [a * 5.2, 11, b * 5.2], [a * 2.2, 24, b * 2.2], [a * 1.6, 33, b * 1.6]], 0.26)
    line([[a * 5, 0, b * 5], [a * 2.8, 14, b * 2.8], [a * 1.7, 30, b * 1.7]], 0.16)
  }
  for (const y of [6, 12, 18, 24, 30]) {
    const k = 13 * Math.exp(-y / 11.5) + 1.1
    for (const [ax, az, bx, bz] of [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]]) line([[ax * k, y, az * k], [bx * k, y, bz * k]], 0.12, 1)
  }
  for (let i = 0; i < 4; i++) list.push(flat(new THREE.TorusGeometry(4.6, 0.16, 4, 24).rotateY((i * Math.PI) / 4).translate(0, 37.5, 0)))
  list.push(flat(new THREE.TorusGeometry(4.6, 0.18, 4, 24).rotateX(Math.PI / 2).translate(0, 37.5, 0)))
  const g = mergeGeometries(list)
  list.forEach((x) => x.dispose())
  return g
}

/* Tunnel: qovurg'ali devorlar orasidan pastga tushiladi, oq peshtoq, ustida panjara va yashil maydon */
function buildTunnel(sets, add, ground, grass) {
  const H = 6.3 // ichki balandligi
  const [z0, z1] = [T_IN, T_OUT]
  // tushish joyidagi devorlar
  for (const [x, s] of [[LEFT, 1], [RIGHT, -1]])
    for (const [a, b] of [[z0 + 188, z0], [z1, z1 - 188]]) {
      const n = Math.round((a - b) / 4)
      const wall = skin(n, 1, (u, v) => { const z = a + (b - a) * u; return [x, v * (rise(z) + 0.05), z] }, { flip: s < 0 })
      const t = wall.attributes.uv
      const p = wall.attributes.position
      for (let i = 0; i < t.count; i++) t.setXY(i, p.getZ(i) / 8, p.getY(i) / 7)
      sets.ribs.push(sunny(wall, '#ffffff', 1.08))
      add(skin(n, 1, (u, v) => { const z = a + (b - a) * u; return [x - s * v * 0.6, rise(z) + 0.12, z] }, { flip: s < 0 }), '#e3e0d8') // devor usti
      add(skin(n, 1, (u, v) => { const z = a + (b - a) * u; return [x + s * 0.02, rise(z) + (v - 1) * 0.35 + 0.12, z] }, { flip: s < 0 }), '#e3e0d8')
      // panjara: devor 2 m dan baland joyda
      const edge = a === z1 ? [z1, z1 - 125] : [z0 + 125, z0]
      const g = skin(Math.round((edge[0] - edge[1]) / 4.8), 1, (u, v) => { const z = edge[0] + (edge[1] - edge[0]) * u; return [x - s * 0.3, rise(z) + 0.12 + v * 1.15, z] })
      const gu = g.attributes.uv
      for (let i = 0; i < gu.count; i++) gu.setX(i, g.attributes.position.getZ(i) / 4.8)
      sets.lattice.push(sunny(g, '#ffffff', 1, 0.9))
      // pastda beton bordyur va qizil-oq yorug'lik qaytargich
      add(box(0.35, 0.8, a - b, x + s * 0.17, 0.4, (a + b) / 2), '#cfcfca')
    }
  // ichi: yorug'lik faqat shiftdagi chiroqlardan
  const lamp = (col, k) => (x, y, z) => new THREE.Color(col).multiplyScalar(k * (0.36 + 0.5 * Math.exp(-Math.min(z0 - z, z - z1) / 7) + 0.1 * Math.cos((z * Math.PI * 2) / 6)))
  const inside = (g, col, k = 1) => add(g, lamp(col, k), 1, 1)
  const seg = Math.round((z0 - z1) / 3)
  for (const [x, s] of [[LEFT, 1], [RIGHT, -1], [-12.35, 1], [-13.2, -1]]) {
    const strip = (y0, y1, d, col, k) => inside(skin(seg, 1, (u, v) => [x + s * d, y0 + (y1 - y0) * v, z0 + (z1 - z0) * u], { flip: s < 0 }), col, k)
    strip(0, 1, 0.12, '#8d8f92', 0.8)
    strip(1, 4.6, 0, '#f3f2ec', 1.15)
    strip(4.6, 5, 0.03, '#2f7f9a', 1.2)
    strip(5, H, 0, '#9b9da0', 0.8)
  }
  for (const [a, b] of [[LEFT, -13.2], [-12.35, RIGHT]]) {
    inside(skin(1, seg, (u, v) => [a + (b - a) * u, H, z0 + (z1 - z0) * v], { flip: true }), '#8a8c90', 0.75)
    for (let z = z0 - 4; z > z1; z -= 6) inside(box(b - a, 0.45, 0.6, (a + b) / 2, H - 0.2, z), '#6d6f73', 0.8)
  }
  // peshtoqlar
  for (const [z, s] of [[z0, 1], [z1, -1]]) {
    add(box(RIGHT - LEFT + 1.2, TOP + 1.2 - H, 0.7, (LEFT + RIGHT) / 2, (H + TOP + 1.2) / 2, z + s * 0.35), '#f1f1ed', 1.05)
    add(box(RIGHT - LEFT + 1.2, 0.3, 0.8, (LEFT + RIGHT) / 2, H + 0.25, z + s * 0.36), '#2f7f9a', 1.1)
    add(box(1.3, H, 1, -12.8, H / 2, z + s * 0.2), '#e6e6e1')
    const g = new THREE.PlaneGeometry(RIGHT - LEFT, 1.15).translate((LEFT + RIGHT) / 2, TOP + 1.75, z - s * 0.3)
    for (let i = 0; i < 4; i++) g.attributes.uv.setX(i, (g.attributes.uv.getX(i) * (RIGHT - LEFT)) / 4.8)
    sets.lattice.push(sunny(flat(g), '#ffffff', 1, 0.95))
  }
  // tomi: old qismida kesishgan ko'cha, qolgani maysa
  ground(lay(LEFT - 0.6, RIGHT, z0 - 26, z1, { y: 0.02, nx: 3 }), grass)
  ground(lay(LEFT - 0.6, RIGHT, z0, z0 - 7, { y: 0.02, tile: 5 }), PATH, 0.9)
  ground(lay(-300, 330, z0 - 7, z0 - 26, { y: 0.09, nx: 20, tile: 6 }), '#7b7c7f', 0.8)
  add(lay(-300, 330, z0 - 16.3, z0 - 16.6, { y: 0.13 }), '#f0f0ea')
}

/* ── Daraxtlar: uch kesishgan tekislik, bargi teksturada. wide — eniga cho'zish ── */

const _o = new THREE.Object3D()
const _c = new THREE.Color()
export function Grove({ lists, map }) {
  const mat = useMemo(() => basic({ map, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true }), [map])
  const geos = useMemo(() => {
    const W = [0.46, 0.46, 0.5, 0.5, 0.42] // eni / bo'yi
    return W.map((w, t) => {
      const list = [0, 1, 2].map((k) => {
        const g = new THREE.PlaneGeometry(w, 1, 1, 3).translate(0, 0.5, 0)
        const uv = g.attributes.uv
        for (let i = 0; i < uv.count; i++) uv.setX(i, (t + 0.008 + uv.getX(i) * 0.984) / TREE_N)
        // pasti va ichi to'qroq
        const p = g.attributes.position
        const col = new Float32Array(p.count * 3)
        for (let i = 0; i < p.count; i++) for (let j = 0; j < 3; j++) col[i * 3 + j] = (0.72 + 0.4 * p.getY(i)) * [1.02, 1, 0.92][j]
        g.setAttribute('color', new THREE.BufferAttribute(col, 3))
        g.deleteAttribute('normal')
        return g.rotateY((k * Math.PI) / 3)
      })
      const g = mergeGeometries(list)
      list.forEach((x) => x.dispose())
      return g
    })
  }, [])
  const refs = useRef([])
  useLayoutEffect(() => {
    lists.forEach((list, k) => {
      const m = refs.current[k]
      if (!m) return // bu turdagi daraxt yo'q
      list.forEach((t, i) => {
        _o.position.set(t.x, t.y, t.z)
        _o.rotation.set(0, t.turn, 0)
        _o.scale.set(t.h * (t.wide ?? 1), t.h, t.h * (t.wide ?? 1))
        _o.updateMatrix()
        m.setMatrixAt(i, _o.matrix)
        const q = 0.86 + ((t.turn * 7) % 1) * 0.26
        const [a, b, c] = t.tone ?? [1.02, 1, 0.96] // tur rangi: archa to'qroq, quruq buta sarg'ish
        m.setColorAt(i, _c.setRGB(q * a, q * b, q * c))
      })
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    })
  }, [lists])
  useEffect(() => () => mat.dispose(), [mat])
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos])
  return lists.map((list, k) => list.length > 0 && <instancedMesh key={`${k}-${list.length}`} ref={(m) => void (refs.current[k] = m)} args={[geos[k], mat, list.length]} frustumCulled={false} />)
}

// Daraxt soyasi: quyoshdan teskari tomonga tushgan yumshoq dog'
function Shades({ list, map }) {
  const ref = useRef()
  useLayoutEffect(() => {
    list.forEach(([x, y, z, h], i) => {
      const k = (h * 0.5) / SUN.y
      _o.position.set(x - SUN.x * k, y + 0.06 + (i % 5) * 0.004, z - SUN.z * k)
      _o.rotation.set(-Math.PI / 2, 0, Math.atan2(SUN.x, SUN.z))
      _o.scale.set(h * 0.55, h * 1.15, 1)
      _o.updateMatrix()
      ref.current.setMatrixAt(i, _o.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  }, [list])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, list.length]} frustumCulled={false} renderOrder={1}>
      <planeGeometry />
      <meshBasicMaterial map={map} transparent depthWrite={false} />
    </instancedMesh>
  )
}

const stakeGeometry = () => {
  const list = [0, 1, 2].map((k) => {
    const g = new THREE.CylinderGeometry(0.03, 0.035, 2, 4).translate(0, 0.98, 0).rotateZ(0.42).translate(0.85, 0, 0).rotateY((k * Math.PI * 2) / 3 + 0.4)
    return sunny(flat(g), '#a9875a')
  })
  list.push(sunny(flat(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 6).translate(0, 1.75, 0)), '#d9a51f'))
  const g = mergeGeometries(list)
  list.forEach((x) => x.dispose())
  return g
}

/* ── Reklama to'sig'i ── temir to'siq (W-profil), ustida baner; o'yinchilar soniga qarab suriladi ── */

// dim(z) — [r, g, b]: tunnel ichida baner qorong'iroq
const dimAt = (z) => Array(3).fill(1 - 0.62 * roofed(z))
function buildWall(s, dim) {
  const metal = [sunny(rail(-s * 0.1, -s, FROM, TO), '#ccd1d5')]
  metal.push(sunny(flat(box(0.05, 1.2, LEN, 0.02 * s, 1.5, MID)), '#8a9097')) // banerning orqasi
  metal.push(sunny(flat(box(0.1, 0.07, LEN, 0, 2.12, MID)), '#e2e6e9'))
  const face = []
  for (let i = 0; i * AD_W < LEN; i++) {
    const z = FROM - (i + 0.5) * AD_W
    const g = new THREE.PlaneGeometry(AD_W - 0.15, 1.12, 5, 1).rotateY((-s * Math.PI) / 2).translate(-s * 0.03, 1.5, z)
    face.push(sunny(rowUv(g, (i + (s > 0 ? 0 : 2)) % ADS.length, ADS.length), (x, y, q) => _c.setRGB(...dim(q)), 1, s > 0 ? 0.98 : 0.84))
  }
  const merge = (list) => { const g = mergeGeometries(list); list.forEach((x) => x.dispose()); return g }
  return { metal: merge(metal), ads: merge(face) }
}

// mood, dim, tube (tunnel og'izlari) va cast (soyasi: [siljishi, eni]) — karta yorug'ligiga qarab
export function Barrier({ side, x, map, plain, shadow, mood = NOON, dim = dimAt, tube = [T_IN, T_OUT], cast = [0.62, 1.24] }) {
  const ref = useRef()
  const geo = useMemo(() => under(mood, () => buildWall(side, dim)), [side, mood, dim])
  const mat = useMemo(() => basic({ map, vertexColors: true, side: THREE.DoubleSide }), [map])
  const posts = useMemo(() => Array.from({ length: Math.floor(LEN / 4) }, (_, i) => ({ pos: [side * 0.12, 1.06, FROM - 1 - i * 4], scale: [0.1, 2.12, 0.16] })), [side])
  // qaytargichlar: tezlik shulardan seziladi
  const cats = useMemo(() => Array.from({ length: Math.floor(LEN / 8) }, (_, i) => ({ pos: [-side * 0.2, 0.625, FROM - 3 - i * 8], scale: [0.05, 0.1, 0.14], color: side < 0 ? '#ff8a1c' : '#ff2f2a' })), [side])
  useEffect(() => () => (geo.metal.dispose(), geo.ads.dispose()), [geo])
  useEffect(() => () => mat.dispose(), [mat])
  useLayoutEffect(() => void (ref.current.position.x = x), []) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    const p = ref.current.position
    p.x = Math.abs(p.x - x) < 0.002 ? x : THREE.MathUtils.damp(p.x, x, 5, dt)
  })
  return (
    <group ref={ref} name={`wall_${side < 0 ? 'left' : 'right'}`}>
      <mesh geometry={geo.metal} material={plain} frustumCulled={false} />
      <mesh geometry={geo.ads} material={mat} frustumCulled={false} />
      <Instances items={posts}>
        <boxGeometry />
        <meshBasicMaterial color="#8f979e" />
      </Instances>
      <Instances items={cats}>
        <boxGeometry />
        <meshBasicMaterial />
      </Instances>
      {/* to'siqning yo'ldagi soyasi */}
      {[[FROM, tube[0]], [tube[1], TO]].map(([a, b]) => (
        <mesh key={a} rotation-x={-Math.PI / 2} position={[cast[0], 0.012, (a + b) / 2]} material={shadow} renderOrder={1} frustumCulled={false}>
          <planeGeometry args={[cast[1], a - b]} />
        </mesh>
      ))}
    </group>
  )
}

/* ── Osmon ── kamera bilan birga yuradi */
function Sky({ map }) {
  const ref = useRef()
  useFrame(({ camera }) => ref.current.position.set(camera.position.x, 0, camera.position.z))
  return (
    <mesh ref={ref} renderOrder={-2} frustumCulled={false}>
      {/* ufqdan sal pastdan (−3°) deyarli tepagacha */}
      <sphereGeometry args={[1300, 64, 24, 0, Math.PI * 2, 0.06, Math.PI / 2 - 0.06 + 0.012]} />
      <meshBasicMaterial map={map} side={THREE.BackSide} fog={false} depthWrite={false} />
    </mesh>
  )
}

/* Start va marra yozuvlari, chiziqlari, svetofor: hamma kunduzgi kartada bir xil */
export function Gates({ length, start, finish, check }) {
  return (
    <>
      {[[-3.55, start], [0.45 - length, finish]].map(([z, map]) => (
        <group key={z} position={[0, 7.12, z]}>
          {[0, Math.PI].map((turn) => (
            <mesh key={turn} rotation-y={turn} position-z={turn ? -0.9 : 0}>
              <planeGeometry args={[17, 1.5]} />
              <meshBasicMaterial map={map} color={[1.25, 1.25, 1.25]} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.006, -0.15]} renderOrder={1}>
        <planeGeometry args={[LANE_W * 4, 0.3]} />
        <meshBasicMaterial color="#e9ece6" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.006, -length - 1]} renderOrder={1}>
        <planeGeometry args={[HALF * 2, 2]} />
        <meshBasicMaterial map={check} />
      </mesh>
      <StartTree />
    </>
  )
}

export function Highway({ length, players }) {
  const { geo, road, crowd, trees, stakes, shades, posts, heads } = keep(`yangi-${length}`, () => buildHighway(length))
  const tex = keep('yangi-tex', () => ({
    road: roadTexture(), turf: turfTexture(), flowers: flowersTexture(), fence: fenceTexture(), ribs: ribsTexture(), lattice: latticeTexture(),
    sign: signTexture(), names: namesTexture(), trees: treesTexture(), shade: shadeTexture(), sky: skyTexture(),
    ...Object.fromEntries(Object.entries(DAY_FACADES).map(([k, make]) => [k, make()])),
    signs: boardsTexture(), ads: adsTexture(), nums: numbersTexture(), check: checker(46, 4), start: gateTexture('START', 'UZ TUNING HOUSE', '#d3ef8a'),
  }))
  const { finish } = keep(`marra-${length}`, () => ({ finish: gateTexture('MARRA', `${Math.round(length)} METR`, '#ff5a4a') }))
  const mat = keep('yangi-mat', () => ({
    plain: basic({ vertexColors: true, side: THREE.DoubleSide }),
    ...Object.fromEntries(['turf', 'flowers', 'fence', 'ribs', 'signs', 'sign', ...Object.keys(DAY_FACADES)].map((k) => [k, basic({ map: tex[k], vertexColors: true, side: THREE.DoubleSide })])),
    lattice: basic({ map: tex.lattice, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide }),
    names: basic({ map: tex.names, vertexColors: true, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }),
    shadows: basic({ color: '#0b0d12', transparent: true, opacity: 0.42, depthWrite: false }),
    nums: basic({ map: tex.nums, transparent: true, opacity: 0.85, depthWrite: false }),
    boards: basic({ map: tex.nums, transparent: true, depthWrite: false }),
  }))
  const { stake } = keep('yangi-stake', () => ({ stake: stakeGeometry() }))
  // tunnel shiftidagi chiroqlar
  const leds = useMemo(() => {
    const out = []
    for (let z = T_IN - 2; z > T_OUT; z -= 6) for (const x of [-23, -17, -7, -1, 5, 11]) out.push({ pos: [x, 6.02, z - 3], scale: [0.3, 0.06, 3.4] })
    return out
  }, [])
  const [left, right] = walls(players)

  return (
    <group dispose={null}>{/* keep() dagi narsalar karta almashganda o'chmasin: freeTracks o'zi o'chiradi */}
      <mesh geometry={road} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={tex.road} vertexColors roughness={0.86} metalness={0} envMapIntensity={0.32} color="#dcd8d0" />
      </mesh>
      {Object.keys(mat).map((k) => geo[k] && <mesh key={k} geometry={geo[k]} material={mat[k]} frustumCulled={false} renderOrder={mat[k].transparent ? 1 : 0} />)}
      <Grove lists={trees} map={tex.trees} />
      <Shades list={shades} map={tex.shade} />
      <Instances items={stakes} geometry={stake} material={mat.plain} />
      <Instances items={posts}>
        <boxGeometry />
        <meshBasicMaterial color="#969ea5" />
      </Instances>
      <Instances items={heads}>
        <boxGeometry />
        <meshBasicMaterial />
      </Instances>
      <Instances items={leds}>
        <boxGeometry />
        <meshBasicMaterial color={[3.4, 3.6, 3.9]} toneMapped={false} />
      </Instances>
      <Barrier side={-1} x={left} map={tex.ads} plain={mat.plain} shadow={mat.shadows} />
      <Barrier side={1} x={right} map={tex.ads} plain={mat.plain} shadow={mat.shadows} />
      <Sky map={tex.sky} />
      <Crowd list={crowd} light={2.4} />
      <Gates length={length} start={tex.start} finish={finish} check={tex.check} />
    </group>
  )
}

/* ── Mashinadagi aks: ochiq osmon, bulutlar, quyosh. Tunnelda so'nadi (RaceScene → RaceSun) ── */
const NOON_DOME = { stops: [[0, '#2f69b4'], [0.3, '#5b93cf'], [0.45, '#a8cae6'], [0.495, '#dbe7ef'], [0.505, '#7f8a6c'], [0.56, '#66696a'], [1, '#4d4e50']], land: 'rgba(60,78,52,0.8)', high: 13, sun: '#fff3dc', power: 26 }
const domeTexture = ({ stops, land, high }) =>
  texture(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h)
    for (const [t, c] of stops) gr.addColorStop(t, c)
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    const r = rng(9)
    for (let i = 0; i < 70; i++) {
      const [x, y, R] = [r() * w, h * (0.16 + r() * 0.27), 12 + r() * 34]
      const q = g.createRadialGradient(x, y, 0, x, y, R)
      q.addColorStop(0, 'rgba(255,255,255,0.75)')
      q.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = q
      g.fillRect(x - R, y - R * 0.6, R * 2, R * 1.2)
    }
    g.fillStyle = land // atrofdagi daraxtlar yoki tog'lar
    for (let x = 0; x < w; x += 9) if (r() < 0.6) g.fillRect(x, h * 0.5 - 4 - r() * high, 8, 5 + high)
  })
export function DayLights({ mood = NOON, dome = NOON_DOME }) {
  const tex = useMemo(() => domeTexture(dome), [dome])
  const sun = useMemo(() => sunOf(mood), [mood])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <Environment resolution={256}>
      {/* dispose={null}: shaderi keyingi safar qayta yig'ilmasin */}
      <mesh scale={50} dispose={null}>
        <sphereGeometry args={[1, 48, 24]} />
        <meshBasicMaterial map={tex} side={THREE.BackSide} color={[1.25, 1.25, 1.25]} toneMapped={false} />
      </mesh>
      <Lightformer form="circle" intensity={dome.power} color={dome.sun} position={sun.clone().multiplyScalar(12)} scale={1.7} dispose={null} onUpdate={(o) => o.lookAt(0, 0, 0)} />
      <Lightformer form="circle" intensity={2.2} color="#ffffff" position={sun.clone().multiplyScalar(14)} scale={9} dispose={null} onUpdate={(o) => o.lookAt(0, 0, 0)} />
    </Environment>
  )
}
/** Kunduzgi karta haqida RaceScene ga kerakli hammasi: osmon, tuman, quyosh, tunnel ichidagi chiroq */
export const DAY = { sky: HAZE, fog: [HAZE, ...NOON.fog], far: 1500, sun: SUN, sunColor: '#fff0d8', power: 3.4, lamp: '#fff0d8', roofed }
