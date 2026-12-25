import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { grain, rng, stains, texture } from '../scene/NightStreet'
import { lay, skin, sunOf, sunny, turfTexture, under } from './day'
import { Barrier, DayLights, Gates, Grove, HALF, roadStrip, roadTexture, shadowQuad, treesTexture } from './Highway'
import { GOLD } from './moods'
import plan from './qamchiq.json'
import { adsTexture, boardsTexture, rowUv } from './Street'
import { Crowd, FROM, LEN, TO, Instances, asphalt, basic, box, cell, checker, flat, gateTexture, keep, numbersTexture } from './Track'
import { BOARDS, MAX_PLAYERS, laneX, walls } from './tracks'

// ─────────────────────────────────────────────────────────────────────────────
//  Trassa: Qamchiq dovoni (A373), kechga yaqin. Start z = 0, yo'l vodiy tomonga (janubi-sharqqa) ketadi.
//  Qoya va jarlik orasidagi to'g'ri yo'l → Qizilsoy tunneli (haqiqiy uzunligida, 415 m) → marra.
//  Tog'lar haqiqiy: balandliklari, rasmi va uzoqdagi tizmalar tools/qamchiq.mjs da NASA SRTM dan hisoblangan.
//
//  Kesim (chapdan o'ngga): qoya | qarshi yo'l | beton to'siq | 4 ta poyga polosasi | yelka | jarlik.
//  Yo'l doim y = 0 da, tog' shunga nisbatan ko'tariladi va tushadi; yo'l yonida qoya kesiladi, jarlik tomonga tuproq to'kiladi.
// ─────────────────────────────────────────────────────────────────────────────

const [T_IN, T_OUT] = plan.tunnel
const [L0, R0] = [-29.6, 19.6] // yo'l uchun kesilgan joy
const [BACK, AHEAD] = [1000, -2060] // yo'l tog'gacha shu yergacha boradi
const HEAD = 11.4 // tunnel og'zidagi devor tepasi
const MAIN = { cx: 0.35, half: 12.85, wall: 3.4, crown: 8.9 } // poyga tunneli
const SIDE = { cx: -21.4, half: 6.7, wall: 2.9, crown: 7.4 } // qarshi yo'lniki
const SUN = sunOf(GOLD)
const seatsOf = (length) => [[2, 70], [60 - length, 90]] // tribunalar [boshi, uzunligi]

const { min, max, abs, hypot, floor, round, sin, cos, PI } = Math
const smooth = (a, b, t) => { const k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }

/** 0 — ochiq havo, 1 — tunnel ichi */
const roofed = (z) => min(1, max(0, min(T_IN - z, z - T_OUT) / 12 + 0.35))
// tunnel chiroqlari ostidagi sariq yorug'lik
const pool = (z) => 0.82 + 0.18 * cos((z * 2 * PI) / 12)
const tone = (amber) => (z) => { const [k, q] = [smooth(0.35, 1, roofed(z)), pool(z)]; return amber.map((c) => 1 + (c * q - 1) * k) }
const roadTone = tone([0.82, 0.71, 0.58])
const adsTone = tone([0.7, 0.57, 0.42])

/* ── Tog' ── */

const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const noise = (x, y) => {
  const [i, j] = [floor(x), floor(y)]
  let [a, b] = [x - i, y - j]
  a *= a * (3 - 2 * a)
  b *= b * (3 - 2 * b)
  const [p, q] = [hash(i, j), hash(i, j + 1)]
  const t = p + (hash(i + 1, j) - p) * a
  return t + (q + (hash(i + 1, j + 1) - q) * a - t) * b
}
const fbm = (x, y) => (noise(x, y) * 4 + noise(x * 2.1 + 9, y * 2.1) * 2 + noise(x * 4.3, y * 4.3 + 5)) / 7

const [MX, Z0, Z1, CELL, NX, NZ] = plan.maydon
let field = null
function readField() {
  const raw = atob(plan.yer)
  const d = new DataView(Uint8Array.from(raw, (c) => c.charCodeAt(0)).buffer)
  field = new Float32Array(NX * NZ)
  let [row, v] = [0, 0]
  for (let k = 0; k < field.length; k++) {
    if (k % NX) v += d.getInt16(k * 2, true)
    else v = row += d.getInt16(k * 2, true)
    field[k] = v / 10
  }
}
const cubic = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
/** Haqiqiy tog' balandligi, yo'l sathiga nisbatan */
function hill(x, z) {
  if (!field) readField()
  const [u, v] = [min(NX - 1.001, max(0, (x + MX) / CELL)), min(NZ - 1.001, max(0, (Z0 - z) / CELL))]
  const [i, j] = [floor(u), floor(v)]
  const at = (p, q) => field[min(NZ - 1, max(0, q)) * NX + min(NX - 1, max(0, p))]
  const r = [-1, 0, 1, 2].map((q) => cubic(at(i - 1, j + q), at(i, j + q), at(i + 1, j + q), at(i + 2, j + q), u - i))
  return cubic(...r, v - j)
}
let sliced = false // oxirgi land() nuqtasi kesilgan qoyadami
/** O'yindagi yer: yo'l yonida tog' kesiladi yoki to'kiladi, tunnel usti yopiladi */
function land(x, z) {
  sliced = false
  const dx = max(L0 - x, x - R0, 0)
  const zd = min(T_IN - z, z - T_OUT)
  const over = zd > 0
  if (!over && !dx && z >= AHEAD && z <= BACK) return 0
  const dist = hypot(dx, over ? zd : max(AHEAD - z, z - BACK, 0))
  const base = over ? HEAD * (dx ? smooth(0, 9, zd) * (1 - smooth(0, 30, dx)) : 1) : 0
  const rough = dist < 260 ? (fbm(x / 15, z / 15) - 0.5) * 3.4 * smooth(3, 24, dist) * (1 - smooth(150, 260, dist)) : 0
  const h = hill(x, z) + rough
  // kesilgan qoya: yirik burtmalar va mayda qirralar
  const cut = base + dist * (0.66 + 1.05 * fbm(z / 17 + 31, (x + dist) / 13)) + (hash(round(z), round(dist * 10)) - 0.5) * min(dist * 0.42, 2.6)
  const low = base - dist * 0.58
  const y = min(cut, max(low, h))
  sliced = dist > 0.5 && h > cut - 1.4
  return over && !dx ? max(HEAD, y) : y
}

// ustun va qatorlar: yo'l yonida zich, uzoqda siyrak
const COLS = [0, 0.7, 1.7, 3, 4.6, 6.5, 8.8, 11.4, 14.4, 17.8, 21.8, 26.4, 31.6, 37.6, 44.6, 52.6, 62, 73, 86, 101, 118, 138, 162, 190, 222, 258, 298, 344, 396, 454, 520, 594, 678, 774, 882, 1004, 1140, 1292, 1462, 1652, 1864, 2100, 2362]
const STONY = 21 // shu ustungacha tik joylar qoya bo'lib chiziladi
const GRITTY = 31 // shu ustungacha yerda mayda tosh va o't ko'rinadi
const ROWS = (() => {
  const out = []
  for (let [z, d] = [160, 8]; z < Z0; z += d, d = min(60, d * 1.13)) out.unshift(z)
  out.unshift(Z0)
  for (let z = 155; z > -1760; z -= 5) out.push(z)
  for (let [z, d] = [-1760, 8]; z > Z1; z -= d, d = min(60, d * 1.13)) out.push(z)
  out.push(Z1)
  const at = [T_IN, T_IN - 1, T_OUT + 1, T_OUT]
  return out.filter((z) => at.every((q) => abs(z - q) > 0.9)).concat(at).sort((a, b) => b - a)
})()

function buildLand(rocks) {
  const pos = []
  const [idx, wide] = [[], []] // yaqindagisi mayda toshli, uzoqdagisi faqat tog' rasmi
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const [e, f] = [new THREE.Vector3(), new THREE.Vector3()]
  const stone = []
  const bare = []
  const sheet = (xs, zs, stony, turn, steep = 9) => { // steep — shu ustungacha har qanday tik joy qoya
    const at = pos.length / 3
    for (const z of zs) for (const x of xs) pos.push(x, land(x, z), z), bare.push(sliced)
    for (let j = 0; j < zs.length - 1; j++)
      for (let i = 0; i < xs.length - 1; i++) {
        const k = at + j * xs.length + i
        const q = [k, k + 1, k + 1 + xs.length, k + xs.length]
        if (turn) q.reverse()
        if (i < stony) {
          q.forEach((n, m) => v[m].fromArray(pos, n * 3))
          const n = e.subVectors(v[2], v[0]).cross(f.subVectors(v[3], v[1])).normalize()
          if ((abs(n.y) < 0.76 && i < steep) || q.filter((m) => bare[m]).length > 1) {
            for (const m of [0, 1, 2, 0, 2, 3]) stone.push(v[m].x, v[m].y, v[m].z)
            continue
          }
        }
        ;(i < GRITTY ? idx : wide).push(q[0], q[1], q[2], q[0], q[2], q[3])
      }
  }
  sheet(COLS.map((d) => R0 + d).concat(MX), ROWS, STONY, false)
  sheet(COLS.map((d) => L0 - d).concat(-MX), ROWS, STONY, true)
  const across = Array.from({ length: 13 }, (_, i) => L0 + (i * (R0 - L0)) / 12)
  sheet(across, ROWS.filter((z) => z < T_IN && z > T_OUT), 13, false, 0)
  sheet(across, ROWS.filter((z) => z <= AHEAD), 0, false)
  sheet(across, ROWS.filter((z) => z >= BACK), 0, false)

  const g = new THREE.BufferGeometry()
  const n = pos.length / 3
  const [uv, uv1] = [new Float32Array(n * 2), new Float32Array(n * 2)]
  for (let i = 0; i < n; i++) {
    const [x, z] = [pos[i * 3], pos[i * 3 + 2]]
    uv[i * 2] = (x + MX) / (2 * MX)
    uv[i * 2 + 1] = (z - Z1) / (Z0 - Z1)
    uv1[i * 2] = x / 13
    uv1[i * 2 + 1] = z / 13
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2))
  g.setIndex(idx.concat(wide))
  g.addGroup(0, idx.length, 0)
  g.addGroup(idx.length, wide.length, 1)

  // qoya: har bir uchburchak o'z qirrasi bilan
  const s = new THREE.BufferGeometry()
  s.setAttribute('position', new THREE.Float32BufferAttribute(stone, 3))
  s.computeVertexNormals()
  const su = new Float32Array((stone.length / 3) * 2)
  for (let i = 0; i < su.length / 2; i++) {
    su[i * 2] = (stone[i * 3] + stone[i * 3 + 2]) / 10
    su[i * 2 + 1] = stone[i * 3 + 1] / 10
  }
  s.setAttribute('uv', new THREE.BufferAttribute(su, 2))
  // normal tepaga qarasin
  const nn = s.attributes.normal
  for (let i = 0; i < nn.count; i++) if (nn.getY(i) < 0) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i))
  const [a, b, c, out] = [new THREE.Color('#b3a18c'), new THREE.Color('#8b7e73'), new THREE.Color('#a27f69'), new THREE.Color()]
  rocks.push(sunny(s, (x, y, z) => out.lerpColors(a, b, smooth(0.35, 0.7, fbm(z / 31, y / 7))).lerp(c, smooth(0.55, 0.8, fbm(z / 47 + 7, y / 21)) * 0.6), 1.12))
  return g
}

/* ── Teksturalar ── */

// Qoya: qatlamlar, yoriqlar. Rangini vertex beradi
const rockTexture = () =>
  texture(1024, 1024, (g, S) => {
    g.fillStyle = '#cfcbc4'
    g.fillRect(0, 0, S, S)
    const r = rng(19)
    const crack = (x, y, a, n, w, col) => {
      g.strokeStyle = col
      g.lineWidth = w
      for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
        const q = rng(floor(x * 7 + y))
        g.beginPath()
        let [p, t, u] = [x + dx, y + dy, a]
        g.moveTo(p, t)
        for (let i = 0; i < n; i++) {
          u += (q() - 0.5) * 0.9
          g.lineTo((p += cos(u) * 22), (t += sin(u) * 22))
        }
        g.stroke()
      }
    }
    stains(g, S, 60, 44, '64,54,46', 0.3)
    for (let i = 0; i < 120; i++) crack(r() * S, r() * S, (r() - 0.5) * 0.7, 8 + r() * 12, 1.5 + r() * 3, `rgba(48,38,30,${0.25 + r() * 0.4})`)
    for (let i = 0; i < 90; i++) crack(r() * S, r() * S, 1.57 + (r() - 0.5) * 0.9, 4 + r() * 6, 1.5 + r() * 3.5, `rgba(40,32,26,${0.3 + r() * 0.4})`)
    for (let i = 0; i < 120; i++) crack(r() * S, r() * S, (r() - 0.5) * 0.8, 4 + r() * 8, 2 + r() * 3, `rgba(255,250,238,${0.15 + r() * 0.3})`)
    grain(g, S, S, 50000, 6, 0.3, 4)
  }, true)

// Yaqindagi yer: mayda tosh va quruq o't (tog' rasmi ustiga qoplanadi). GRIT — uning o'rtacha yorug'ligi
const GRIT = 0.62
const gritTexture = () =>
  texture(1024, 1024, (g, S) => {
    g.fillStyle = '#dedede'
    g.fillRect(0, 0, S, S)
    const r = rng(61)
    for (let i = 0; i < 12000; i++) {
      const [x, y, q] = [r() * S, r() * S, r()]
      const k = q < 0.62 ? 60 + r() * 90 : 235 + r() * 20
      g.fillStyle = `rgba(${k},${k},${k},${0.25 + r() * 0.5})`
      g.beginPath()
      g.ellipse(x, y, 1.2 + r() * r() * 5, 1 + r() * r() * 3.4, r() * 3.14, 0, 6.29)
      g.fill()
    }
    grain(g, S, S, 40000, 15, 0.35, 3)
  }, true)

// Beton: quyma choklari va suv izlari. 1 tekstura = 8 × 8 m
const concreteTexture = () =>
  texture(1024, 1024, (g, S) => {
    g.fillStyle = '#e4e2dd'
    g.fillRect(0, 0, S, S)
    stains(g, S, 34, 5, '90,84,74', 0.22)
    const r = rng(71)
    for (let i = 0; i < 60; i++) {
      const [x, y, h] = [r() * S, r() * S * 0.6, 90 + r() * 380]
      const q = g.createLinearGradient(0, y, 0, y + h)
      q.addColorStop(0, `rgba(70,62,54,${0.1 + r() * 0.16})`)
      q.addColorStop(1, 'rgba(70,62,54,0)')
      g.fillStyle = q
      g.fillRect(x, y, 3 + r() * 16, h)
    }
    g.fillStyle = 'rgba(80,74,66,0.5)'
    for (let i = 0; i < 4; i++) {
      g.fillRect(0, (i * S) / 4, S, 3)
      g.fillRect((i * S) / 4, 0, 3, S)
    }
    grain(g, S, S, 30000, 8, 0.12, 3)
  }, true)

// Yozuvlar: 0 — tunnel usti, 1 — joy nomi (oq taxta), 2 — dovon va balandligi
const WORDS = 3
const wordsTexture = () =>
  texture(2048, 256 * WORDS, (g, w) => {
    const row = (i, bg, fg, edge, draw) => {
      g.fillStyle = bg
      g.fillRect(0, i * 256, w, 256)
      g.strokeStyle = edge
      g.lineWidth = 10
      g.strokeRect(14, i * 256 + 14, w - 28, 228)
      g.fillStyle = fg
      g.textBaseline = 'middle'
      g.textAlign = 'center'
      draw(i * 256 + 134)
    }
    const say = (text, x, y, size, room) => { g.font = `800 ${size}px Arial, sans-serif`; g.fillText(text, x, y, room) }
    row(0, '#0f3f86', '#ffffff', '#ffffff', (y) => { say('QIZILSOY TUNNELI', w * 0.41, y, 168, w * 0.74); say('415 m', w * 0.89, y, 132, w * 0.17) })
    row(1, '#f4f4f0', '#15171c', '#15171c', (y) => say('QIZILSOY', w / 2, y, 190, w * 0.9))
    row(2, '#0f57b0', '#ffffff', '#ffffff', (y) => { say('QAMCHIQ DOVONI', w * 0.37, y, 160, w * 0.66); say(`${plan.balandlik} m`, w * 0.84, y, 150, w * 0.26) })
  })
const wordRow = (geo, i) => rowUv(geo, i, WORDS)

/* ── Osmon ── past quyosh, ingichka pat bulutlar. Gorizontal — azimut (0 — oldinga, keyin o'ngga), pastki cheti −3° */
const SKY_LOW = -3
const eveningTexture = () =>
  texture(4096, 1024, (g, w, h) => {
    const Y = (el) => h * (1 - (el - SKY_LOW) / (90 - SKY_LOW))
    const gr = g.createLinearGradient(0, 0, 0, h)
    for (const [el, c] of [[90, '#23508f'], [48, '#3f74b2'], [26, '#7ba3cb'], [13, '#b3c3d3'], [5, '#d5d1cd'], [0, GOLD.haze], [SKY_LOW, GOLD.haze]]) gr.addColorStop(Y(el) / h, c)
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    const r = rng(77)
    // pat bulutlar: bir yo'nalishda cho'zilgan tolalar
    for (let i = 0; i < 46; i++) {
      const [x, el, long] = [r() * w, 9 + r() ** 1.6 * 44, 120 + r() * 420]
      const tilt = -0.1 + r() * 0.16
      const thick = 8 + r() * 30
      for (let k = 0; k < 90; k++) {
        const u = r() + r() - 1
        const [px, py] = [x + u * long, Y(el) + u * long * tilt + (r() + r() - 1) * thick * (1 - abs(u))]
        const [rx, ry] = [34 + r() * 90, 1.6 + r() * 5]
        for (const dx of [-w, 0, w]) {
          if (px + dx < -140 || px + dx > w + 140) continue
          g.save()
          g.translate(px + dx, py)
          g.rotate(tilt + (r() - 0.5) * 0.12)
          g.scale(rx, ry)
          const q = g.createRadialGradient(0, 0, 0, 0, 0, 1)
          q.addColorStop(0, `rgba(255,246,232,${0.1 + r() * 0.13})`)
          q.addColorStop(1, 'rgba(255,246,232,0)')
          g.fillStyle = q
          g.fillRect(-1, -1, 2, 2)
          g.restore()
        }
      }
    }
    // quyosh atrofi iliq
    const [sx, sy] = [(Math.atan2(SUN.x, -SUN.z) / (2 * PI)) * w, Y((Math.asin(SUN.y) * 180) / PI)]
    for (const [R, c, a] of [[900, '255,226,178', 0.5], [330, '255,240,208', 0.7], [70, '255,255,246', 1]]) {
      const q = g.createRadialGradient(sx, sy, 0, sx, sy, R)
      q.addColorStop(0, `rgba(${c},${a})`)
      q.addColorStop(1, `rgba(${c},0)`)
      g.fillStyle = q
      g.fillRect(sx - R, sy - R, R * 2, R * 2)
    }
  })

// Osmon gumbazining bo'lagi: el0…el1 burchaklar orasi (°)
function bandGeometry(el0, el1, R, rows) {
  const g = skin(96, rows, (u, v) => {
    const [a, e] = [u * 2 * PI, ((el0 + (el1 - el0) * v) * PI) / 180]
    return [sin(a) * cos(e) * R, sin(e) * R, -cos(a) * cos(e) * R]
  })
  g.deleteAttribute('normal')
  return g
}
function Backdrop({ sky, far, skyMap, farMap }) {
  const ref = useRef()
  useFrame(({ camera }) => ref.current.position.set(camera.position.x * 0.9, 0, camera.position.z))
  return (
    <group ref={ref}>
      <mesh geometry={sky} renderOrder={-3} frustumCulled={false}>
        <meshBasicMaterial map={skyMap} side={THREE.DoubleSide} fog={false} depthWrite={false} />
      </mesh>
      <mesh geometry={far} renderOrder={-2} frustumCulled={false}>
        <meshBasicMaterial map={farMap} side={THREE.DoubleSide} fog={false} depthWrite={false} transparent />
      </mesh>
    </group>
  )
}

/* ── Tunnel ── */

// ravoq konturi: u 0…1 chapdan o'ngga, pastdan tepaga va yana pastga
const arch = ({ cx, half, wall, crown }, grow = 0) => (u) => {
  const a = PI * (1 - u)
  return [cx + cos(a) * (half + grow), wall + sin(a) * (crown - wall + grow)]
}

function buildTunnel(sets, add) {
  const col = new THREE.Color()
  // chiroq (sariq) + og'izdan kirgan kun yorug'i
  const glow = (hex, k, reach = 17) => (x, y, z) => {
    const day = Math.exp(-max(0, min(T_IN - z, z - T_OUT)) / reach)
    const up = 0.72 + 0.4 * smooth(1, 8, y)
    col.set(hex)
    const p = pool(z) * up * (1 - day * 0.5)
    return col.setRGB(col.r * k * (0.8 * p + 0.5 * day), col.g * k * (0.62 * p + 0.52 * day), col.b * k * (0.42 * p + 0.58 * day))
  }
  const concrete = (g, c, k = 1, even) => {
    const [p, uv] = [g.attributes.position, g.attributes.uv]
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + p.getZ(i)) / 8, p.getY(i) / 8)
    sets.concrete.push(sunny(flat(g), c, k, even))
  }
  const run = (o, z0, z1, k, reach) => {
    const seg = max(2, round((z0 - z1) / 4))
    const Z = (v) => z0 + (z1 - z0) * v
    const bow = arch(o)
    const vault = skin(26, seg, (u, v) => { const [x, y] = bow(u); return [x, y, Z(v)] })
    const [p, uv] = [vault.attributes.position, vault.attributes.uv]
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) / 8, uv.getX(i) * 3.4)
    sets.concrete.push(sunny(vault, glow('#c9c4ba', k, reach), 1, 1))
    for (const s of [-1, 1]) {
      const wall = (y0, y1, d, c, q) => add(skin(seg, 1, (u, v) => [o.cx + s * (o.half - d), y0 + (y1 - y0) * v, Z(u)]), glow(c, k * q, reach), 1, 1)
      wall(0, 0.9, 0.02, '#7d7a75', 0.9)
      wall(0.9, o.wall - 0.45, 0.05, '#f1ede2', 1.2)
      wall(o.wall - 0.45, o.wall - 0.2, 0.06, '#2d6fb0', 1.3)
      wall(o.wall - 0.2, o.wall, 0.02, '#b9b4aa', 1)
      // yo'lak
      const x = o.cx + s * (o.half - 0.45)
      add(new THREE.BoxGeometry(0.9, 0.3, z0 - z1, 1, 1, seg).translate(x, 0.15, (z0 + z1) / 2), glow('#a9a59c', k, reach), 1, 1)
    }
    return bow
  }
  const bow = run(MAIN, T_IN, T_OUT, 1)
  // qarshi yo'lniki: ikki og'zidan ozroq ko'rinadi, ichi qorong'i
  for (const [a, b] of [[T_IN, T_IN - 90], [T_OUT + 90, T_OUT]]) {
    run(SIDE, a, b, 0.6, 12)
    const z = a === T_IN ? b : a
    add(new THREE.PlaneGeometry(SIDE.half * 2, SIDE.crown + 1).translate(SIDE.cx, SIDE.crown / 2, z), '#0b0a09', 1, 0.3)
  }

  /* og'izdagi beton devor: ikki ravoqli, chetlari qanotdek pasayadi */
  const faceAt = (z) => {
    // qanotning tepasi orqasidagi yerdan sal baland turadi
    const wing = (x, d) => max(HEAD + 0.8 - max(0, d - 1.5) * 1.1, land(x, z) + 0.7)
    const steps = [18, 15, 12, 10, 8, 6, 4.5, 3, 1.5]
    const top = [...steps.map((d) => [L0 - d, wing(L0 - d, d)]), ...steps.toReversed().map((d) => [R0 + d, wing(R0 + d, d)])]
    const face = new THREE.Shape([[L0 - 18, -9], ...top, [R0 + 18, -9]].map((q) => new THREE.Vector2(...q)))
    face.holes = holes
    return face
  }
  const holes = []
  for (const o of [MAIN, SIDE]) {
    const f = arch(o)
    const hole = new THREE.Path()
    hole.moveTo(o.cx - o.half, -0.9)
    for (let i = 0; i <= 30; i++) hole.lineTo(...f(i / 30))
    hole.lineTo(o.cx + o.half, -0.9)
    hole.closePath()
    holes.push(hole)
  }
  for (const [z, s] of [[T_IN, 1], [T_OUT, -1]]) {
    concrete(new THREE.ExtrudeGeometry(faceAt(z - s * 1.6), { depth: 1.3, bevelEnabled: false }).translate(0, 0, s > 0 ? z - 1.1 : z - 0.2), '#ece6d9', 1.3)
    add(box(R0 - L0 + 4.4, 0.5, 2, (L0 + R0) / 2, HEAD + 1, z - s * 0.4), '#e9e4d8')
    // ravoq hoshiyasi: oldinga chiqqan oq halqa, oyoqlarida qizil-oq belgi
    for (const o of [MAIN, SIDE]) {
      const [a, b] = [arch(o), arch(o, 0.75)]
      const front = z + s * 0.75
      add(skin(40, 1, (u, v) => [...(v ? b(u) : a(u)), front]), '#f3f0e8', 1.05)
      add(skin(40, 1, (u, v) => [...b(u), front - v * s * 0.75]), '#dcd7cb')
      const inner = arch(o, -0.05)
      add(skin(40, 1, (u, v) => [...inner(u), front - v * s * 2.1]), '#c9c2b6', 0.95)
      for (const q of [-1, 1])
        for (let i = 0; i < 6; i++) add(box(0.78, (o.wall - 0.1) / 6, 0.8, o.cx + q * (o.half + 0.375), ((i + 0.5) * o.wall) / 6, front - s * 0.38), i % 2 ? '#f5f3ee' : '#c9302c')
    }
    // ustidagi yozuv va panjara
    if (s > 0) {
      sets.words.push(sunny(flat(wordRow(new THREE.PlaneGeometry(15.4, 1.9).translate(MAIN.cx, 10.6, z + 0.36), 0)), '#ffffff', 1, 0.98))
      add(box(15.8, 2.2, 0.16, MAIN.cx, 10.6, z + 0.24), '#e8e8e4')
    }
    for (let x = L0; x <= R0 + 0.1; x += 2.46) add(box(0.09, 1.1, 0.09, x, HEAD + 1.8, z - s * 0.6), '#6f757b')
    for (const y of [1.75, 2.3]) add(box(R0 - L0, 0.07, 0.07, (L0 + R0) / 2, HEAD + y, z - s * 0.6), '#7f868d')
  }

  /* shiftdagi jihozlar */
  const [leds, exits] = [[], []]
  for (let z = T_IN - 5; z > T_OUT + 3; z -= 6)
    for (const u of [0.31, 0.69]) { const [x, y] = bow(u); leds.push({ pos: [x, y - 0.3, z], scale: [0.42, 0.1, 2.5] }) }
  for (const u of [0.31, 0.69]) { const [x, y] = bow(u); add(box(0.7, 0.08, T_IN - T_OUT - 4, x, y - 0.12, (T_IN + T_OUT) / 2, 100), glow('#8f8b84', 0.8), 1, 1) }
  const steel = glow('#b6bcc2', 1)
  const fan = (cy) => (x, y, z) => steel(x, 5, z).multiplyScalar(0.62 + 0.62 * abs(y - cy)) // yumaloqligi sezilsin
  for (let z = T_IN - 45; z > T_OUT + 20; z -= 90)
    for (const x of [-1.5, 1.5]) {
      const [cx, y] = [MAIN.cx + x, MAIN.crown - 1.15]
      add(new THREE.CylinderGeometry(0.62, 0.62, 4.6, 16, 6, true).rotateX(PI / 2).translate(cx, y, z), fan(y), 1, 1)
      for (const q of [-2.3, 2.3]) add(new THREE.CircleGeometry(0.6, 16).translate(cx, y, z + q), '#0c0c0d', 1, 0.5)
      for (const q of [-1.4, 1.4]) add(box(0.1, 1, 0.1, cx, y + 0.8, z + q), glow('#6d6a66', 0.9), 1, 1)
    }
  for (let z = T_IN - 25; z > T_OUT + 10; z -= 50)
    for (const s of [-1, 1]) exits.push({ pos: [MAIN.cx + s * (MAIN.half - 0.12), 2.35, z], scale: [0.1, 0.42, 1.1] })
  return { leds, exits }
}

/* ── Elektr minoralari ── */

function towerGeometry() {
  const list = []
  const bar = (a, b, w = 0.16) => {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]
    const l = p.distanceTo(q)
    const m = new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()), new THREE.Vector3(1, 1, 1))
    list.push(flat(new THREE.BoxGeometry(w, l, w)).applyMatrix4(m))
  }
  const at = (y) => (y < 20 ? 3.2 - (y / 20) * 2.2 : 1 - ((y - 20) / 12) * 0.55)
  const lv = [-2, 5, 11, 16, 20, 24, 28, 32]
  const legs = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
  for (let i = 1; i < lv.length; i++) {
    const [y0, y1] = [lv[i - 1], lv[i]]
    const [a, b] = [at(y0), at(y1)]
    legs.forEach(([x, z], k) => {
      const [p, q] = legs[(k + 1) % 4]
      bar([x * a, y0, z * a], [x * b, y1, z * b], 0.2)
      bar([x * a, y0, z * a], [p * b, y1, q * b], 0.1)
      bar([p * a, y0, q * a], [x * b, y1, z * b], 0.1)
      bar([x * b, y1, z * b], [p * b, y1, q * b], 0.1)
    })
  }
  for (const [y, w] of ARMS)
    for (const s of [-1, 1]) {
      for (const z of [-0.8, 0.8]) bar([s * 0.5, y, z], [s * w, y + 0.3, 0], 0.14)
      bar([s * 0.5, y + 2, 0], [s * w, y + 0.3, 0], 0.12)
      bar([s * w, y + 0.3, 0], [s * w, y - 1.5, 0], 0.16)
    }
  const g = mergeGeometries(list)
  list.forEach((x) => x.dispose())
  return g
}
const ARMS = [[21, 5.2], [25.5, 6.4], [30, 4.4]]

/* ── Hammasi ── */

// oq beton to'siq (yo'l bo'ylab) kesimi
const BLOCK = [[-0.32, 0], [-0.3, 0.1], [-0.16, 0.36], [-0.09, 0.86], [0.09, 0.86], [0.16, 0.36], [0.3, 0.1], [0.32, 0]]

function buildPass(length) {
  const r = rng(12)
  const sets = { plain: [], ground: [], rock: [], concrete: [], words: [], signs: [], nums: [], boards: [], shadows: [] }
  const add = (g, col, k, even) => sets.plain.push(sunny(flat(g), col, k, even))
  const gravel = (x0, x1, z0, z1, col, k) => sets.ground.push(sunny(lay(x0, x1, z0, z1, { y: -0.015, level: () => 0, dz: 20, nx: 1, tile: 7 }), col, k))
  const road = roadStrip(roadTone)
  const mountain = buildLand(sets.rock)

  /* yelka, qarshi yo'l, yo'lning davomi */
  const open = [[FROM, T_IN], [T_OUT, TO]]
  for (const [a, b] of open) {
    gravel(HALF, R0, a, b, '#a8957c', 0.98)
    gravel(-13.6, -HALF, a, b, '#8f8a83', 0.98)
    gravel(-28.4, -13.6, a, b, '#77767a', 0.98)
    gravel(L0, -28.4, a, b, '#a8957c', 0.98)
    for (const x of [-27.9, -14.1]) add(lay(x - 0.08, x + 0.08, a, b, { y: 0.012, level: () => 0, dz: 60 }), '#e9e9e4')
    for (let z = a - 4; z > b + 8; z -= 11.6) add(box(0.15, 0.01, 4, -21, 0.006, z - 2), '#e9e9e4')
  }
  for (const [a, b] of [[BACK, FROM], [TO, AHEAD]]) {
    gravel(-28.4, HALF, a, b, '#77767a', 0.98)
    gravel(HALF, R0, a, b, '#a8957c', 0.98)
    gravel(L0, -28.4, a, b, '#a8957c', 0.98)
  }
  // tunnel ichidagi qarshi yo'l va o'rtadagi yo'laklar
  const dark = (hex, k) => { const c = new THREE.Color(); return (x, y, z) => { const q = Math.exp(-min(T_IN - z, z - T_OUT) / 16); return c.set(hex).multiplyScalar(k * (0.1 + 0.9 * q)) } }
  for (const [a, b] of [[T_IN, T_IN - 90], [T_OUT + 90, T_OUT]]) add(lay(-28.4, -13.6, a, b, { y: -0.015, level: () => 0, dz: 4 }), dark('#6d6b6a', 1))
  for (const [x0, x1] of [[HALF, 13.2], [-12.5, -HALF]]) add(lay(x0, x1, T_IN, T_OUT, { y: -0.01, level: () => 0, dz: 4 }), (x, y, z) => new THREE.Color('#5f5c58').multiply(new THREE.Color(...roadTone(z))), 1, 1)

  /* beton to'siqlar: 3 m lik bo'laklar */
  const gaps = []
  const blocks = (x, z0, z1) => {
    add(skin(round((z0 - z1) / 3), BLOCK.length - 1, (u, v) => { const [d, y] = BLOCK[round(v * (BLOCK.length - 1))]; return [x + d, y, z0 + (z1 - z0) * u] }), (px, y, z) => (y < 0.2 ? '#b9b2a6' : noise(z / 3 + x, 2) > 0.8 ? '#dcd8cf' : '#f1efe9'), 1.02)
    for (let z = z0 - 3; z > z1; z -= 3) gaps.push({ pos: [x, 0.43, z], scale: [0.2, 0.88, 0.05] })
  }
  for (const [a, b] of open) {
    blocks(-12.85, a, b)
    blocks(-28.95, a, b)
    blocks(R0 - 0.75, a, b)
  }
  for (const [x, s] of [[-13.6, 1], [-13.6, -1]]) { // ikki tunnel orasidagi ustun oldida sariq-qora yostiq
    const z = s > 0 ? T_IN + 1.7 : T_OUT - 1.7
    for (let i = 0; i < 6; i++) add(box(1.3, 0.24, 1.1, x, 0.12 + i * 0.24, z), i % 2 ? '#17181a' : '#f0b51e')
  }

  /* start va marra darvozalari */
  for (const z of [-4, -length]) {
    for (const x of [-12.2, 12.6]) add(box(0.6, 7.6, 0.6, x, 3.8, z), '#d9dde0')
    for (const y of [6.25, 8]) add(box(25.4, 0.26, 0.8, 0.2, y, z), '#d9dde0')
    sets.shadows.push(shadowQuad(-HALF, HALF, z - 4.6, z - 6))
  }

  /* tribunalar va tomoshabinlar */
  const crowd = []
  const seats = seatsOf(length)
  const bySeats = (z, pad) => seats.some(([z0, len]) => z < z0 + pad && z > z0 - len - pad)
  for (const [z0, len] of seats)
    for (const s of [-1, 1])
      for (let row = 0; row < 4; row++) {
        const [x, y] = [s * (14.3 + row * 1.05), 0.9 + row * 0.55]
        add(box(1.05, y, len, x, y / 2, z0 - len / 2, 1), row % 2 ? '#c4cad0' : '#aab2ba')
        for (let z = z0 - 0.6; z > z0 - len; z -= 0.68) if (r() < 0.72) crowd.push([x + (r() - 0.5) * 0.3, y, z + (r() - 0.5) * 0.25, 0.85 + r() * 0.3, r()])
      }
  for (const [z, s] of [[T_IN, 1], [T_OUT, -1]]) for (let x = L0 + 1; x < R0; x += 0.8) if (r() < 0.55) crowd.push([x, HEAD + 0.1, z - s * (1.3 + r() * 1.3), 0.9 + r() * 0.25, r()])

  /* tunnel */
  const { leds, exits } = buildTunnel(sets, add)

  /* belgilar */
  const board = (x, z, w, h, y, i, posts = 2) => {
    const y0 = min(0, land(x, z))
    sets.words.push(sunny(flat(wordRow(new THREE.PlaneGeometry(w, h).translate(x, y, z + 0.09), i)), '#ffffff', 1, 0.96))
    add(box(w + 0.1, h + 0.1, 0.1, x, y, z), '#b9bec3')
    for (let k = 0; k < posts; k++) { const px = x + (k - (posts - 1) / 2) * w * 0.6; add(box(0.14, y - y0 + h / 2, 0.14, px, (y + y0) / 2, z - 0.1), '#eceae4') }
  }
  board(23.4, -140, 7, 1.05, 4, 1)
  board(23.4, -255, 9.6, 1.35, 4.3, 2)
  ;[[-185, 1], [-345, 1], [-930, -1], [-1140, 1]].filter(([z]) => !bySeats(z, 8)).forEach(([z, s], i) => { // katta shchitlar
    const x = s > 0 ? 26.5 : -34.5
    const y = max(0, land(x, z))
    sets.signs.push(sunny(flat(rowUv(new THREE.PlaneGeometry(11, 5.5).translate(x, y + 8.4, z + 0.24), i % BOARDS.length, BOARDS.length)), '#ffffff', 1, 0.95))
    add(box(11.4, 5.9, 0.4, x, y + 8.4, z), '#5d6570')
    for (const dx of [-4.9, 4.9]) { const y0 = min(land(x + dx, z), y); add(box(0.34, y + 5.6 - y0, 0.34, x + dx, (y + 5.6 + y0) / 2, z), '#8c96a0') }
  })
  for (let i = 0; i < 9 && (i + 1) * 100 < length; i++) {
    const z = -(i + 1) * 100
    for (let k = 0; k < MAX_PLAYERS; k++) sets.nums.push(cell(new THREE.PlaneGeometry(2.3, 3.4).rotateX(-PI / 2).translate(laneX(k, MAX_PLAYERS), 0.006, z), i))
    if (roofed(z)) continue
    for (const x of [-12.2, 12.6]) {
      sets.boards.push(cell(new THREE.PlaneGeometry(2.6, 1.7).translate(x, 3.6, z + 0.09), i))
      add(box(2.7, 1.3, 0.12, x, 3.6, z), '#12406f')
      add(box(0.12, 3.6, 0.12, x, 1.8, z), '#8c96a0')
    }
  }
  // yo'l chetidagi qor uyumlari (kurak surib qo'ygan)
  for (const x of [L0 + 0.5, R0 - 0.1])
    for (const [a, b] of [[FROM, T_IN + 4], [T_OUT - 4, TO]]) {
      const size = (z) => smooth(0.42, 0.68, noise(z / 26 + x, 7)) * (0.55 + 0.6 * noise(z / 3.1, x))
      add(skin(round((a - b) / 1.6), 6, (u, v) => { const z = a + (b - a) * u; const q = size(z); return [x + (v - 0.5) * 2.1 * (0.3 + q), max(0, sin(v * PI)) * q * (0.8 + 0.4 * noise(z, v * 3)) - 0.03, z] }), '#eef1f5', 0.94)
    }

  /* elektr minoralari va simlar */
  const tower = towerGeometry()
  const wires = []
  const seen = new Set()
  for (const l of plan.simlar) {
    const pts = l.map(([x, z]) => new THREE.Vector3(x, land(x, z), z))
    pts.forEach((p, i) => {
      const id = `${round(p.x / 12)},${round(p.z / 12)}`
      if (seen.has(id)) return
      seen.add(id)
      const [a, b] = [pts[max(0, i - 1)], pts[min(pts.length - 1, i + 1)]]
      const turn = Math.atan2(b.x - a.x, b.z - a.z)
      add(tower.clone().rotateY(turn).translate(p.x, p.y, p.z), '#7c8086', 1.05)
    })
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]]
      const d = new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize()
      const sag = min(16, a.distanceTo(b) * 0.035)
      for (const [y, w] of ARMS)
        for (const s of [-1, 1])
          for (let k = 0; k < 14; k++)
            for (const t of [k / 14, (k + 1) / 14]) wires.push(a.x + (b.x - a.x) * t + d.x * s * w, a.y + (b.y - a.y) * t + y - 1.5 - 4 * sag * t * (1 - t), a.z + (b.z - a.z) * t + d.z * s * w)
    }
  }
  tower.dispose()
  const wire = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3))

  /* archalar va butalar: soya tomonda va jarliklarda zichroq */
  const trees = [[], [], [], [], []]
  const spots = (n, near, far, put) => {
    for (let i = 0; i < n; i++) {
      const s = r() < 0.5 ? -1 : 1
      const d = near + r() ** 1.5 * (far - near)
      const [x, z] = [s < 0 ? L0 - d : R0 + d, 170 - r() * 1720]
      const y = land(x, z)
      const slope = hypot(land(x + 1.5, z) - y, land(x, z + 1.5) - y) / 1.5
      put(x, y, z, slope, d)
    }
  }
  const juniper = (x, y, z, h) => trees[r() < 0.45 ? 4 : 2 + round(r())].push({ x, y: y - h * 0.1, z, h, turn: r() * 3, wide: 1.15 + r() * 0.75, tone: [0.25, 0.23, 0.19] })
  spots(3000, 5, 225, (x, y, z, slope) => {
    if (slope > 1 || r() > smooth(0.44, 0.7, fbm(x / 60, z / 60 + 3))) return
    juniper(x, y, z, 1.8 + r() * 3.2)
  })
  spots(1500, 2, 90, (x, y, z, slope) => {
    if (slope > 0.9) return
    const k = r()
    trees[2 + round(r())].push({ x, y: y - 0.25, z, h: 0.7 + r() * 0.9, turn: r() * 3, wide: 2.1, tone: k < 0.6 ? [0.95, 0.72, 0.42] : [0.62, 0.6, 0.4] })
  })
  // tunnel ustidagi archalar
  for (let i = 0; i < 90; i++) { const [x, z] = [L0 + r() * (R0 - L0), T_IN - 14 - r() * 380]; juniper(x, land(x, z), z, 2 + r() * 2.6) }

  /* qulagan toshlar */
  const stones = []
  spots(900, 0.4, 60, (x, y, z, slope, d) => { const k = (0.25 + r() ** 4 * 1.9) * (d < 3 ? 0.6 : 1); stones.push({ pos: [x, y + k * 0.15, z], scale: [k * (0.8 + r() * 0.6), k * (0.6 + r() * 0.4), k * (0.8 + r() * 0.6)] }) })

  for (const g of sets.plain) for (const k of ['normal', 'uv']) g.deleteAttribute(k) // xotira: rangli sirtlarga kerak emas
  const geo = {}
  for (const [k, list] of Object.entries(sets)) if (list.length) geo[k] = mergeGeometries(list)
  Object.values(sets).flat().forEach((g) => g.dispose())
  return { geo, road, mountain, wire, crowd, trees, stones, gaps, leds, exits }
}

const stoneGeometry = () => {
  const g = new THREE.IcosahedronGeometry(1, 1)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const k = 0.72 + 0.5 * noise(x * 1.7 + 5, y * 1.7 + z * 1.3)
    p.setXYZ(i, x * k, y * k, z * k)
  }
  g.computeVertexNormals()
  const out = sunny(g, '#a18f7b', 1.1)
  for (const k of ['normal', 'uv']) out.deleteAttribute(k)
  return out
}

const FILES = ['yer', 'ufq'].map((k) => `${import.meta.env.BASE_URL}maps/qamchiq-${k}.webp`)

export function Pass({ length, players }) {
  const [ground, ridges] = useLoader(THREE.TextureLoader, FILES)
  const { geo, road, mountain, wire, crowd, trees, stones, gaps, leds, exits } = keep(`qamchiq-${length}`, () => under(GOLD, () => buildPass(length)))
  const tex = keep('qamchiq-tex', () => {
    const grit = gritTexture()
    grit.channel = 1
    for (const t of [ground, ridges]) Object.assign(t, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8, needsUpdate: true })
    ridges.wrapS = THREE.RepeatWrapping
    return {
      ground, ridges, grit, road: roadTexture('#eceae4', '#7f7d7b'), dirt: turfTexture(), rock: rockTexture(), concrete: concreteTexture(), words: wordsTexture(), trees: treesTexture(), sky: eveningTexture(),
      signs: boardsTexture(), ads: adsTexture(), nums: numbersTexture(), check: checker(46, 4), start: gateTexture('START', 'UZ TUNING HOUSE', '#d3ef8a'),
    }
  })
  const { finish } = keep(`marra-${length}`, () => ({ finish: gateTexture('MARRA', `${round(length)} METR`, '#ff5a4a') }))
  const mat = keep('qamchiq-mat', () => ({
    plain: basic({ vertexColors: true, side: THREE.DoubleSide }),
    ground: basic({ map: tex.dirt, vertexColors: true, side: THREE.DoubleSide }),
    rock: basic({ map: tex.rock, vertexColors: true, side: THREE.DoubleSide }),
    concrete: basic({ map: tex.concrete, vertexColors: true, side: THREE.DoubleSide }),
    words: basic({ map: tex.words, vertexColors: true, side: THREE.DoubleSide }),
    signs: basic({ map: tex.signs, vertexColors: true, side: THREE.DoubleSide }),
    shadows: basic({ color: '#0d0d14', transparent: true, opacity: 0.42, depthWrite: false }),
    nums: basic({ map: tex.nums, transparent: true, opacity: 0.85, depthWrite: false }),
    boards: basic({ map: tex.nums, transparent: true, depthWrite: false }),
  }))
  const one = keep('qamchiq-bir', () => ({
    land: basic({ map: tex.ground, aoMap: tex.grit, aoMapIntensity: 1, color: new THREE.Color().setScalar(1 / GRIT), side: THREE.DoubleSide }),
    wide: basic({ map: tex.ground, side: THREE.DoubleSide }),
    wire: new THREE.LineBasicMaterial({ color: '#4d5056', transparent: true, opacity: 0.6 }),
    stone: under(GOLD, stoneGeometry), sky: bandGeometry(SKY_LOW, 90, 1300, 24), far: bandGeometry(...plan.ufq, 6200, 6), // shaffof, tog'lardan keyin chiziladi: ulardan uzoqda tursin
  }))
  const [left, right] = walls(players)
  const wall = { map: tex.ads, plain: mat.plain, shadow: mat.shadows, mood: GOLD, dim: adsTone, tube: plan.tunnel, cast: CAST }

  return (
    <group dispose={null}>{/* keep() dagi narsalar karta almashganda o'chmasin: freeTracks o'zi o'chiradi */}
      <mesh geometry={road} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={tex.road} vertexColors roughness={0.84} metalness={0} envMapIntensity={0.34} color="#d9d3ca" />
      </mesh>
      <mesh geometry={mountain} material={[one.land, one.wide]} frustumCulled={false} />
      {Object.keys(mat).map((k) => geo[k] && <mesh key={k} geometry={geo[k]} material={mat[k]} frustumCulled={false} renderOrder={mat[k].transparent ? 1 : 0} />)}
      <lineSegments geometry={wire} material={one.wire} frustumCulled={false} />
      <Grove lists={trees} map={tex.trees} />
      <Instances items={stones} geometry={one.stone} material={mat.plain} />
      <Instances items={gaps}>
        <boxGeometry />
        <meshBasicMaterial color="#6d675e" />
      </Instances>
      <Instances items={leds}>
        <boxGeometry />
        <meshBasicMaterial color={[5.2, 3.3, 1.35]} toneMapped={false} />
      </Instances>
      <Instances items={exits}>
        <boxGeometry />
        <meshBasicMaterial color={[0.25, 1.9, 0.75]} toneMapped={false} />
      </Instances>
      <Barrier side={-1} x={left} {...wall} />
      <Barrier side={1} x={right} {...wall} />
      <Backdrop sky={one.sky} far={one.far} skyMap={tex.sky} farMap={tex.ridges} />
      <Crowd list={crowd} light={2.2} />
      <Gates length={length} start={tex.start} finish={finish} check={tex.check} />
    </group>
  )
}
const CAST = [-1.6, 3.2] // to'siq soyasi: quyosh o'ngda, past

/* ── Mashinadagi aks: past quyosh, iliq ufq, atrofda jigarrang tog' ── */
const DOME = {
  stops: [[0, '#335f9c'], [0.28, '#7499c2'], [0.42, '#bcc8d3'], [0.495, '#ead9bf'], [0.505, '#8c7860'], [0.56, '#6a6461'], [1, '#4c4947']],
  land: 'rgba(126,104,78,0.9)', high: 44, sun: '#ffd9a0', power: 24,
}
export const PassLights = () => <DayLights mood={GOLD} dome={DOME} />
export const PASS = { sky: GOLD.haze, fog: [GOLD.haze, ...GOLD.fog], far: 6500, sun: SUN, sunColor: '#ffdcaa', power: 3.7, lamp: '#ffe2bd', roofed }
