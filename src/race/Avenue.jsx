import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rng, stains, texture } from '../scene/NightStreet'
import { Gates, roadTexture } from './Highway'
import { Halos, RAIN_LAYER, Rainfall, Spray, Splashes, useReflection, wetState } from './Rain'
import { Wall, adsTexture, boardsTexture, rowUv, treeGeometry } from './Street'
import { Crowd, FROM, Horizon, Instances, LAMPS, LEN, TO, asphalt, basic, box, cell, checker, flat, gateTexture, keep, numbersTexture } from './Track'
import plan from './bunyodkor.json'
import { FOG, HIGH, ROWS, SKY, lampsOf, level, lightAt, lit, pre, sink, waterTexture, wetMaterial, wetUniforms } from './wet'
import { HOUSES, buildFootbridge, buildHouses, buildStadium, signTexture } from './stadium'
import { BOARDS, MAX_PLAYERS, laneX, walls } from './tracks'

// ─────────────────────────────────────────────────────────────────────────────
//  Trassa: Bunyodkor shoh ko'chasi (Toshkent), yomg'irli kech. Start Milliy stadion oldida, mashinalar shahar markaziga, −Z ga yuradi.
//  Stadion, Cho'ponota ko'prigi (676 m), piyodalar ko'prigi va uylarning o'rni haqiqiy: bunyodkor.json (OpenStreetMap).
//  Yorug'lik va yer balandligi — wet.js, yomg'ir va aks — Rain.jsx, binolar — stadium.js.
//
//  Kesim (chapdan o'ngga): uylar | yo'lka | yon yo'l | gazon | qarshi yo'l | ajratgich | 4 ta poyga polosasi | gazon | yon yo'l | yo'lka | uylar.
//  Ko'prikda poyga yo'li va qarshi yo'l joyida qoladi, yon tomondagi hamma narsa pastga tushadi (wet.js → level).
// ─────────────────────────────────────────────────────────────────────────────

const HALF = 11.6
const MID = (FROM + TO) / 2
const [EDGE_L, EDGE_R] = [-25.5, 12.1] // ko'prik cheti
const OPEN = [-368, -430] // ustunli oraliq: tagidan Cho'ponota ko'chasi o'tadi
const CROSS = [-384, -414]
const BRIDGES = [42, -71] // piyodalar ko'prigi (x)
const seatsOf = (length) => [[2, 58], [60 - length, 90]].filter(([z, l]) => level(z) < 0.5 && level(z - l) < 0.5) // ko'prik ustiga tribuna qo'yilmaydi
const ADS_AT = [[-150, -1], [-352, 1], [-560, -1], [-742, 1], [-905, -1], [-1090, 1], [-1240, -1]]

/* ── Teksturalar ── */

// Qarshi yo'l: 1 tekstura = 11.6 × 11.6 m, 3 qator
const backTexture = () =>
  texture(1024, 1024, (g, S) => {
    const m = S / HALF
    g.fillStyle = '#8b8a86'
    g.fillRect(0, 0, S, S)
    asphalt(g, S, 512, 12000)
    stains(g, S, 10, 14, '34,34,40', 0.24)
    g.fillStyle = '#f2f2ee'
    for (const x of [0.35, HALF - 0.35]) g.fillRect((x - 0.08) * m, 0, 0.16 * m, S)
    for (const x of [HALF / 3, (HALF * 2) / 3]) g.fillRect((x - 0.075) * m, 0, 0.15 * m, S * 0.36)
  }, true)

// Bulutlar: past, bir-biriga ulangan, tubi shahar nuridan yorishgan. Kichik o'lchamda hisoblanib, silliq kattalashtiriladi
function clouds(g, w, h, r) {
  const [W, H] = [1024, 256]
  const fields = [[7, 5], [15, 11], [34, 24], [70, 46]].map(([nx, ny]) => {
    const v = Array.from({ length: nx * (ny + 2) }, () => r())
    const e = (k) => k * k * (3 - 2 * k)
    return (x, y) => {
      const [a, b] = [(x / W) * nx, (y / H) * ny]
      const [i, j, p, q] = [Math.floor(a), Math.floor(b), e(a % 1), e(b % 1)]
      const at = (m, n) => v[n * nx + (m % nx)]
      return (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q
    }
  })
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
  const stops = [[0, rgb(SKY)], [0.45, rgb(pre('#2c3243'))], [0.72, rgb(pre('#3e4051'))], [0.88, rgb(pre('#5a5059'))], [0.945, rgb(pre('#6e5d5d'))], [1, rgb(pre('#2e333f'))]]
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const im = c.getContext('2d').createImageData(W, H)
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1)
    const i = Math.max(1, stops.findIndex(([k]) => k >= t))
    const k = (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])
    const base = stops[i - 1][1].map((v, n) => v + (stops[i][1][n] - v) * k)
    const deep = Math.min(1, t * 5) * (t > 0.95 ? 0 : 1)
    for (let x = 0; x < W; x++) {
      const n = 0.46 * fields[0](x, y) + 0.27 * fields[1](x, y) + 0.17 * fields[2](x, y) + 0.1 * fields[3](x, y)
      const m = 1 + (n - 0.5) * 1.15 * deep
      const d = r() - 0.5 // dona: rang zinapoya bo'lib ko'rinmasin
      im.data.set([base[0] * m + d + (n - 0.5) * 16 * deep, base[1] * m + d, base[2] * m + d, 255], (y * W + x) * 4)
    }
  }
  c.getContext('2d').putImageData(im, 0, 0)
  g.imageSmoothingQuality = 'high'
  g.drawImage(c, 0, 0, w, h)
}

// Yomg'irli kech osmoni (aylana): past bulutlar, shahar shu'lasi, uzoqda teleminora va Nest One. O'rtasi — ro'para
const skyTexture = () =>
  texture(4096, 512, (g, w, h) => {
    const r = rng(88)
    clouds(g, w, h, r)
    const ground = h * (1 - 9 / 170)
    // uzoqdagi uylar: tuman ichida
    for (const [n, col, top, lights] of [[150, 'rgba(58,62,84,0.75)', 26, 0.05], [120, 'rgba(34,40,58,0.9)', 17, 0.13]])
      for (let i = 0; i < n; i++) {
        const [x, W, T] = [(i / n) * w + r() * 20, 14 + r() * 34, top * (0.4 + r() * 0.9)]
        g.fillStyle = col
        g.fillRect(x, ground - T, W, T + 40)
        for (let y = ground - T + 3; y < ground; y += 5)
          for (let k = x + 2; k < x + W - 3; k += 5)
            if (r() < lights) {
              g.fillStyle = r() < 0.75 ? 'rgba(255,206,140,0.6)' : 'rgba(190,220,255,0.55)'
              g.fillRect(k, y, 2, 2.4)
            }
      }
    const deg = w / 360
    // teleminora: 375 m, 9,7 km (2,2°)
    const tx = w / 2 + 0.7 * deg
    g.strokeStyle = g.fillStyle = 'rgba(168,186,224,0.6)'
    g.lineWidth = 1.6
    g.beginPath()
    g.moveTo(tx - 9, ground)
    g.lineTo(tx - 1.5, ground - 44)
    g.moveTo(tx + 9, ground)
    g.lineTo(tx + 1.5, ground - 44)
    g.stroke()
    g.fillRect(tx - 1.2, ground - 60, 2.4, 60)
    g.fillRect(tx - 4.5, ground - 30, 9, 4)
    g.fillRect(tx - 3.5, ground - 42, 7, 3)
    g.fillRect(tx - 0.6, ground - 76, 1.2, 18)
    // Nest One: 267 m, 5,2 km (2,9°)
    const nx = w / 2 + 4.4 * deg
    g.fillStyle = 'rgba(74,84,112,0.9)'
    g.fillRect(nx - 9, ground - 92, 18, 92)
    for (let y = ground - 88; y < ground; y += 4) for (let k = nx - 7; k < nx + 7; k += 4) if (r() < 0.4) (g.fillStyle = r() < 0.6 ? 'rgba(255,214,156,0.7)' : 'rgba(196,220,255,0.7)'), g.fillRect(k, y, 2, 2)
    g.shadowBlur = 9
    for (const [x, y, c] of [[tx, ground - 76, '#ff3b30'], [tx, ground - 44, '#ff3b30'], [nx - 7, ground - 93, '#ff3b30'], [nx + 7, ground - 93, '#ff3b30']]) {
      g.fillStyle = g.shadowColor = c
      g.fillRect(x - 1.3, y - 1.3, 2.6, 2.6)
    }
    g.shadowBlur = 0
  }, true)

const poolTexture = () =>
  texture(128, 256, (g, w, h) => {
    const im = g.createImageData(w, h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const [a, b] = [(x / w - 0.5) * 2, y / h] // b: 0 — mashina oldida, 1 — uzoqda
        const v = Math.exp(-((a / (0.4 + b * 0.35)) ** 2) * 1.6) * Math.min(1, b * 6) * (1 - b) ** 1.6 * (1 - a * a)
        im.data.set([255, 250, 236, Math.max(0, v) * 255], (y * w + x) * 4)
      }
    g.putImageData(im, 0, 0)
  })

/* ── Geometriya ── */

const slab = (x0, x1, z0 = FROM, z1 = TO, y = 0, step = 3) => {
  const [w, l] = [x1 - x0, z0 - z1]
  return new THREE.PlaneGeometry(w, l, Math.max(1, Math.round(w / step)), Math.max(1, Math.round(l / 5))).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2)
}
// z bo'ylab ikki chiziq orasidagi lenta: a(z), b(z) → [x, y]; flip — orqa tomoni ko'rinsin
function ribbon(z0, z1, a, b, dz = 5, flip = false) {
  const n = Math.max(1, Math.round((z0 - z1) / dz))
  const pos = []
  for (let i = 0; i < n; i++) {
    const [p, q] = [z0 + ((z1 - z0) * i) / n, z0 + ((z1 - z0) * (i + 1)) / n]
    const [A, B, C, D] = [[...a(p), p], [...a(q), q], [...b(q), q], [...b(p), p]]
    pos.push(...(flip ? [A, C, B, A, D, C] : [A, B, C, A, C, D]).flat())
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2))
  g.computeVertexNormals()
  return g
}
// baland qismi qayerda boshlanib, qayerda tugaydi
const RAISED = (() => {
  const zs = Array.from({ length: LEN / 5 }, (_, i) => FROM - i * 5).filter((z) => level(z) > 0.25)
  return [zs[0], zs.at(-1)]
})()

function buildAvenue(length) {
  const r = rng(47)
  const seats = seatsOf(length)
  const bySeats = (z, pad) => seats.some(([z0, len]) => z < z0 + pad && z > z0 - len - pad)
  const sets = { plain: [], signs: [], nums: [], boards: [], name: [] }
  const add = (g, color, opt) => sets.plain.push(lit(flat(g), color, opt))
  const low = (g, color, opt) => add(sink(flat(g)), color, opt) // yer bilan birga pastga tushadigan narsa

  /* yo'lning o'zi */
  const strip = (x0, x1) => {
    const g = lit(slab(x0, x1, FROM, TO, 0, 1.6), '#ffffff', { amb: 1.15, gain: 2.1 })
    const [p, uv] = [g.attributes.position, g.attributes.uv]
    for (let i = 0; i < uv.count; i++) uv.setY(i, -p.getZ(i) / (x1 - x0))
    return g
  }
  const road = strip(-HALF, HALF)
  const back = strip(EDGE_L + 0.5, EDGE_L + 0.5 + HALF)

  /* nam yer: [x0, x1, rang, namligi, balandligi] */
  const grounds = []
  const wet = (g, color, k, opt = { amb: 1.1, gain: 2.3 }) => {
    const q = lit(sink(flat(g)), color, opt)
    q.setAttribute('aWet', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(k), 1))
    q.deleteAttribute('normal')
    grounds.push(q)
  }
  for (const [x0, x1, c, k, y] of [
    [HALF, 16, '#2c3b22', 0.12, 0.02], [16, 27.5, '#54565c', 1, 0], [27.5, 34, '#7c7670', 0.85, 0.14], [34, 70, '#2a3823', 0.15, 0.1],
    [-31, EDGE_L, '#2c3b22', 0.12, 0.02], [-43, -31, '#54565c', 1, 0], [-52, -43, '#7c7670', 0.85, 0.14], [-72, -52, '#2a3823', 0.15, 0.1],
  ]) wet(slab(x0, x1, FROM, TO, y), c, k)
  for (const [x0, x1] of [[70, 340], [-340, -72]]) wet(slab(x0, x1, FROM, TO, 0.04, 40), '#34383c', 0.55, { amb: 1, gain: 1.2 })
  wet(slab(34, 88, -70, -342, 0.16, 4), '#8d8781', 0.95, { amb: 1.2, gain: 2.6 }) // stadion oldidagi maydon
  for (const [x0, x1] of [[EDGE_R + 0.5, 340], [-340, EDGE_L - 0.5]]) wet(slab(x0, x1, CROSS[0], CROSS[1], 0.18, 6), '#54565c', 1)
  for (const x of [27.35, -31.1, -42.9, 16.1]) for (let z = FROM; z > TO; z -= 10) low(box(0.24, 0.2, 10, x, 0.1, z - 5, 2), '#a9aaac', { amb: 1.2, gain: 2.4 })

  /* ajratgich, ko'prik chetlari */
  add(box(1.8, 0.2, LEN, -12.5, 0.1, MID, LEN / 5), '#b9babb', { amb: 1.2, gain: 2.4 })
  add(box(1.2, 0.05, LEN, -12.5, 0.21, MID, LEN / 5), '#33432a', { amb: 1.1, gain: 2 })
  for (const x of [EDGE_R - 0.3, EDGE_L + 0.35]) add(box(0.3, 0.2, LEN, x, 0.06, MID, LEN / 5), '#a9aaac', { amb: 1.2, gain: 2.4 })
  const [z0, z1] = RAISED
  for (const s of [1, -1]) {
    const x = s > 0 ? EDGE_R : EDGE_L
    const W = ['#d8dadb', { amb: 1.5, gain: 2.8 }]
    // oq parapet, ustida ikki qator po'lat tutqich (haqiqiysidagidek)
    add(box(0.34, 0.62, z0 - z1, x + s * 0.17, 0.31, (z0 + z1) / 2, 130), ...W)
    for (const y of [0.86, 1.12]) add(box(0.07, 0.07, z0 - z1, x + s * 0.17, y, (z0 + z1) / 2, 130), '#aeb4ba', { amb: 1.6, gain: 3.4 })
    for (let z = z0; z > z1; z -= 4) add(box(0.1, 0.62, 0.05, x + s * 0.17, 0.9, z), '#7d838a', { amb: 1.4, gain: 2.6 })
    const out = x + s * 0.4
    const face = (a, b, top, bot, c) => add(ribbon(a, b, (z) => [out, top(z)], (z) => [out, bot(z)], 4, s > 0), c, { amb: 1.5, gain: 2.6 })
    face(z0, z1, () => 0.5, () => -0.7, '#cfd1d2') // oq chet to'sin
    const deep = (z) => -level(z) - 0.1
    for (const [a, b] of [[z0, OPEN[0]], [OPEN[1], z1]]) face(a, b, (z) => Math.max(-0.7, deep(z)), deep, '#a89c86') // toshli tirgak devor
    add(ribbon(...OPEN, () => [out, -0.7], () => [out, -1.9], 6, s > 0), '#c5c7c8', { amb: 1.4, gain: 2.4 })
  }
  add(slab(EDGE_L, EDGE_R, ...OPEN, 0, 6).rotateZ(Math.PI).translate(EDGE_L + EDGE_R, -1.9, 0), '#6e7072', { amb: 0.6, gain: 0.8 })
  for (const z of [-380, -417]) for (const x of [-22, -13, -4, 5]) add(box(1.5, HIGH, 1.5, x, -HIGH / 2 - 1.2, z), '#c9cbcc', { amb: 1.2, gain: 2 })

  /* chiroqlar: o'rtada qanotli oq, chetda mis ustunli iliq */
  const heads = { cool: [], warm: [] }
  const halos = []
  for (const row of ROWS)
    for (const z of lampsOf(row)) {
      const y = row.y - (row.ground ? level(z) : 0)
      const s = Math.sign(row.x + 12.5)
      const cool = !row.ground
      heads[cool ? 'cool' : 'warm'].push({ pos: [row.x, y + 0.06, z], scale: cool ? [1.25, 0.08, 0.36] : [0.8, 0.09, 0.34] })
      halos.push({ pos: [row.x, y, z], size: cool ? 3.4 : 2.9, color: cool ? [0.62, 0.74, 0.94] : [1.0, 0.55, 0.22] })
      if (cool) {
        const l = Math.hypot(3.1, 1.15)
        add(box(l, 0.11, 0.24, 0, 0, 0).rotateZ(s * Math.atan2(1.15, 3.1)).translate(-12.5 + s * 1.6, y - 0.42, z), '#d3d6d9', { amb: 1.8, gain: 2.4 })
      } else {
        const px = row.x + (row.x > 0 ? 3.4 : -3.4)
        low(new THREE.CylinderGeometry(0.075, 0.12, row.y + 0.4, 7).translate(px, row.y / 2 + 0.2, z), '#a9633c', { amb: 1.6, gain: 3 })
        add(box(3.4, 0.09, 0.11, (px + row.x) / 2, y + 0.16, z), '#a9633c', { amb: 1.6, gain: 2 })
      }
    }
  for (const z of LAMPS) {
    add(new THREE.CylinderGeometry(0.1, 0.17, 9.8, 8).translate(-12.5, 4.9, z), '#d3d6d9', { amb: 1.6, gain: 2.6 })
    // ustundagi bayroqcha
    if (level(z) > 1) for (const [k, c] of ['#2b8fd0', '#e8ebec', '#2f9e57'].entries()) add(box(0.72, 0.17, 0.03, -12.02, 3.55 - k * 0.17, z), c, { amb: 1.4, gain: 3 })
  }

  /* darvozalar, tribunalar */
  for (const z of [-4, -length]) {
    for (const x of [-12.5, 12.3]) add(box(0.6, 7.6, 0.6, x, 3.8, z), '#3a414c', { amb: 1.6, gain: 2 })
    for (const y of [6.25, 8]) add(box(25.4, 0.26, 0.8, -0.1, y, z), '#3a414c', { amb: 1.6, gain: 2 })
  }
  const crowd = []
  for (const [z, len] of seats)
    for (const s of [-1, 1])
      for (let row = 0; row < 5; row++) {
        const x = s > 0 ? 13.6 + row * 1.05 : -27.2 - row * 1.05
        const y = 0.9 + row * 0.55
        add(box(1.05, y, len, x, y / 2, z - len / 2, 12), row % 2 ? '#4d5564' : '#424a58', { amb: 1.5, gain: 2.2 })
        for (let q = z - 0.6; q > z - len; q -= 0.8) if (r() < 0.7) crowd.push([x + (r() - 0.5) * 0.3, y, q + (r() - 0.5) * 0.25, 0.85 + r() * 0.3, r()])
      }

  /* reklama shchitlari: LED, yo'l chetida */
  ADS_AT.filter(([z]) => !bySeats(z, 8)).forEach(([z, s], i) => {
    const x = s > 0 ? 19 : -32
    sets.signs.push(rowUv(new THREE.PlaneGeometry(11, 5.5).translate(x, 7.8, z + 0.24), i % BOARDS.length, BOARDS.length))
    add(box(11.4, 5.9, 0.4, x, 7.8, z), '#1c2026', { amb: 1, gain: 0.6 })
    const foot = -level(z)
    add(box(0.8, 5 - foot, 0.8, x, (5 + foot) / 2, z - 0.1), '#50565f', { amb: 1.5, gain: 2 })
  })

  /* masofa raqamlari */
  for (let i = 0; i < 9 && (i + 1) * 100 < length; i++) {
    const z = -(i + 1) * 100
    for (let k = 0; k < MAX_PLAYERS; k++) sets.nums.push(cell(new THREE.PlaneGeometry(2.3, 3.4).rotateX(-Math.PI / 2).translate(laneX(k, MAX_PLAYERS), 0.004, z), i))
    for (const x of [-12.5, 12.4]) {
      sets.boards.push(cell(new THREE.PlaneGeometry(2.6, 1.7).translate(x, 3.6, z + 0.09), i))
      add(box(2.7, 1.3, 0.12, x, 3.6, z), '#0d1016', { amb: 2, gain: 0 })
      add(box(0.12, 3.6, 0.12, x, 1.8, z), '#5a606c', { amb: 1.5, gain: 2 })
    }
  }

  /* stadion, piyodalar ko'prigi, uylar */
  const { face, n } = buildStadium(sets.plain)
  const turn = Math.atan2(n.x, n.z)
  const sign = new THREE.PlaneGeometry(36, 4.5).rotateY(turn).translate(face[0] + n.x * 4.4, 11.4, face[1] + n.z * 4.4)
  sets.name.push(sink(flat(sign)))
  for (const x of BRIDGES) buildFootbridge(sets.plain, x, -373, -422)
  for (const { h, p } of plan.binolar) {
    if (h > 12) continue
    const g = new THREE.ShapeGeometry(new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, h, 0)
    low(g, '#3a3f49', { amb: 1.1, gain: 1.2 })
  }
  // o'quv maydonlarining projektorlari (start orqasida)
  for (const [x, z] of [[74, -30], [144, -30], [74, 62], [144, 62], [74, 128], [144, 128]]) {
    low(new THREE.CylinderGeometry(0.22, 0.42, 24, 6).translate(x, 12, z), '#8c9198', { amb: 1.6, gain: 1 })
    low(box(5.4, 2.4, 0.4, x, 24.6, z), '#dfe9ff', { gain: 0, own: 2.6 })
    halos.push({ pos: [x, 24.6 - level(z), z], size: 9, color: [0.75, 0.85, 1.1] })
  }
  // metro bekati kirish joylari va avtobus bekatlari
  for (const [x, z] of [[41, -280], [41, -329], [41, -456], [41, -502], [-59, -280], [-59, -329], [-59, -456], [-59, -502]]) {
    low(box(4, 2.6, 7, x, 1.4, z), '#ffdca8', { gain: 0.4, own: 0.5 })
    low(box(4.8, 0.3, 8, x, 2.85, z), '#d5d8da', { amb: 1.4, gain: 2 })
    low(box(0.14, 5, 0.14, x, 2.5, z + 4.6), '#9aa0a6', { amb: 1.4, gain: 2 })
    low(box(1.3, 1.3, 0.2, x, 5.2, z + 4.6), '#2458c8', { gain: 0.4, own: 1.4 })
  }
  for (const [x, z] of [[-50.4, -246], [-50.4, -1140], [29, -600]]) {
    low(box(1.9, 0.14, 9, x, 2.7, z), '#b9bcbf', { amb: 1.4, gain: 2.6 })
    low(box(0.08, 2.4, 8.8, x + (x > 0 ? 0.9 : -0.9), 1.4, z), '#9fc4cf', { gain: 2, own: 0.12 })
    low(box(1.3, 0.05, 8, x, 2.6, z), '#fff0d0', { gain: 0, own: 1.6 })
  }

  /* daraxtlar: ikki yonda qalin qator (haqiqiy suratlardagidek ko'prikdan ham baland), stadion oldi ochiq */
  const trees = [], far = []
  const taken = plan.binolar.map(({ p }) => [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))])
  const free = (x, z, pad) => !(z < CROSS[0] + 7 && z > CROSS[1] - 7) && !taken.some(([a, b, c, d]) => x > a - pad && x < b + pad && z > c - pad && z < d + pad) && !(x > 36 && z < -70 && z > -345) && !BRIDGES.some((b) => Math.abs(x - b) < 7 && z < -340 && z > -455)
  const signs = ADS_AT.map(([z, s]) => [z, s > 0 ? 19 : -32])
  const plant = (list, x, z, h, pad) => free(x, z, pad) && !signs.some(([sz, sx]) => Math.abs(x - sx) < 10 && z > sz - 4 && z < sz + 46) && list.push({ x, z, h, turn: (r() - 0.5) * 0.9 })
  for (let z = FROM; z > TO; z -= 9) {
    const open = z < -40 && z > -330 // stadion ko'rinib tursin
    const tall = level(z) > 2 ? 4 : 0
    if (!bySeats(z, 5) && !open) plant(trees, 13.9 + r() * 1.4, z + (r() - 0.5) * 3, 6.5 + r() * 3 + tall, 2)
    if (!bySeats(z, 5)) plant(trees, -28.4 - r() * 1.4, z + (r() - 0.5) * 3, 7 + r() * 3.5 + tall, 2)
    if (!open || r() < 0.35) plant(far, 35.5 + r() * 4, z + r() * 5, open ? 6 + r() * 2 : 8 + r() * 5, 3)
    plant(far, -53.5 - r() * 7, z + r() * 5, 8 + r() * 6, 3)
    for (const s of [-1, 1]) if (r() < 0.6) plant(far, s * (62 + r() * 70), z + r() * 8, 9 + r() * 6, 5)
  }

  const names = [...new Set(sets.plain.flatMap((g) => Object.keys(g.attributes)))].filter((k) => k !== 'position' && k !== 'color')
  for (const g of sets.plain) names.forEach((k) => g.deleteAttribute(k))
  const all = { ...sets, ground: grounds }
  const geo = Object.fromEntries(Object.entries(all).filter(([, l]) => l.length).map(([k, list]) => [k, mergeGeometries(list)]))
  Object.values(all).flat().forEach((g) => g.dispose())
  return { road, back, ...geo, ...buildHouses(), crowd, trees, far, heads, halos }
}

/* ── Daraxtlar ── rangi — turgan joyidagi yorug'lik ── */

const _o = new THREE.Object3D()
const _c = new THREE.Color()
function Trees({ list, detail, seeds, layer = 0 }) {
  const geos = useMemo(() => seeds.map((s) => treeGeometry(s, detail)), [seeds, detail])
  const mat = useMemo(() => basic({ vertexColors: true }), [])
  const refs = useRef([])
  const parts = useMemo(() => seeds.map((_, k) => list.filter((_t, i) => i % seeds.length === k)), [list, seeds])
  useLayoutEffect(() => {
    parts.forEach((part, k) => {
      const m = refs.current[k]
      m.layers.set(layer)
      part.forEach((t, i) => {
        const y = -level(t.z)
        _o.position.set(t.x, y, t.z)
        _o.rotation.set(0, (t.x < -12 ? Math.PI : 0) + t.turn, 0)
        _o.scale.setScalar(t.h)
        _o.updateMatrix()
        m.setMatrixAt(i, _o.matrix)
        const [a, b, c] = lightAt(t.x + (t.x < -12 ? 2 : -2), y + t.h * 0.62, t.z)
        m.setColorAt(i, _c.setRGB(0.3 + a * 2.3, 0.36 + b * 2.2, 0.68 + c * 2.4))
      })
      m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true
    })
  }, [parts, layer])
  useEffect(() => () => (geos.forEach((g) => g.dispose()), mat.dispose()), [geos, mat])
  return parts.map((part, k) => <instancedMesh key={`${k}-${part.length}`} ref={(m) => void (refs.current[k] = m)} args={[geos[k], mat, part.length]} frustumCulled={false} />)
}
const NEAR = [3, 14, 25, 36]
const BACK = [7, 18]

/* ── Soyabonli tomoshabinlar ── */
function Umbrellas({ list }) {
  const items = useMemo(() => {
    const cols = ['#23262e', '#7d2a34', '#23355f', '#b9bcc4', '#8a6a24', '#2f5a4c', '#3a3d46']
    return list.filter(([, , , , k]) => (k * 13) % 1 < 0.62).map(([x, y, z, h, k]) => {
      const l = lightAt(x, y + 1.4, z)
      _c.set(cols[Math.floor(((k * 29) % 1) * cols.length)])
      return { pos: [x, y + h * 1.18 + 0.1, z], color: _c.setRGB(_c.r * (0.24 + l[0] * 4), _c.g * (0.28 + l[1] * 4), _c.b * (0.38 + l[2] * 4)).getHex() }
    })
  }, [list])
  const geo = useMemo(() => new THREE.SphereGeometry(0.56, 8, 3, 0, Math.PI * 2, 0, 1.05).translate(0, -0.28, 0), [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <Instances items={items} geometry={geo}>
      <meshBasicMaterial />
    </Instances>
  )
}

/* ── Qarshi yo'ldagi mashinalar: faralari nam asfaltda aks etadi ── */

const FLOW = 10
const BUSES = 4 // baland: to'siq ortidan ham ko'rinib turadi
const flow = () => {
  const r = rng(63)
  const paints = ['#d9dcdf', '#d9dcdf', '#1b1d21', '#7d838a', '#2a3a55', '#5b1f24', '#c3c6c9']
  return Array.from({ length: FLOW }, (_, i) => ({ x: [-15.5, -19.2][i % 2], z: FROM - ((i + r() * 0.6) / FLOW) * LEN, v: i % 2 ? 13.5 : 18, color: paints[Math.floor(r() * paints.length)] }))
}
function trafficGeometry() {
  // oddiy sedan, oldi +Z ga qaragan: yon ko'rinishi [z, y]
  const side = (pts, w, dx = 0) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: w, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 1, steps: 1 })
    return g.rotateY(-Math.PI / 2).translate(w / 2 + dx, 0, 0)
  }
  const paint = (g, c) => {
    const q = flat(g)
    const n = q.attributes.normal
    const col = new Float32Array(n.count * 3)
    for (let i = 0; i < n.count; i++) c.forEach((v, k) => (col[i * 3 + k] = v * (0.42 + 0.5 * Math.max(0, n.getY(i)) + 0.12 * n.getZ(i))))
    q.setAttribute('color', new THREE.BufferAttribute(col, 3))
    for (const k of ['normal', 'uv']) q.deleteAttribute(k)
    return q
  }
  const body = mergeGeometries([paint(side([[-2.2, 0.35], [2.2, 0.3], [2.26, 0.62], [2.05, 0.8], [1.05, 0.95], [-1.5, 1.0], [-2.25, 0.96]], 1.6), [0.2, 0.22, 0.27])])
  const dark = [paint(side([[1.0, 0.93], [0.35, 1.38], [-1.0, 1.42], [-1.75, 0.98]], 1.36), [0.05, 0.06, 0.09])]
  for (const z of [-1.35, 1.38]) for (const x of [-0.8, 0.8]) dark.push(paint(new THREE.CylinderGeometry(0.31, 0.31, 0.2, 10).rotateZ(Math.PI / 2).translate(x, 0.31, z), [0.02, 0.02, 0.024]))
  const glow = (g, c) => {
    const q = paint(g, c)
    for (let i = 0; i < q.attributes.color.count; i++) q.attributes.color.setXYZ(i, ...c)
    return q
  }
  for (const x of [-0.62, 0.62]) {
    dark.push(glow(box(0.34, 0.13, 0.1, x, 0.68, 2.26), [9, 9.2, 9.6]))
    dark.push(glow(box(0.36, 0.12, 0.08, x, 0.84, -2.3), [2.6, 0.06, 0.04]))
  }
  return { body, dark: mergeGeometries(dark) }
}
// shahar avtobusi: yorug' derazalari bilan
function busGeometry() {
  const list = []
  const put = (g, c) => {
    const q = flat(g)
    const n = q.attributes.normal
    const col = new Float32Array(n.count * 3)
    for (let i = 0; i < n.count; i++) c.forEach((v, k) => (col[i * 3 + k] = v * (0.6 + 0.4 * n.getY(i) + 0.2 * Math.abs(n.getZ(i)))))
    q.setAttribute('color', new THREE.BufferAttribute(col, 3))
    for (const k of ['normal', 'uv']) q.deleteAttribute(k)
    list.push(q)
  }
  put(box(2.5, 2.6, 11.6, 0, 1.7, 0), [0.05, 0.22, 0.2])
  put(box(2.3, 0.18, 11.2, 0, 3.08, 0), [0.24, 0.27, 0.32])
  put(box(2.54, 0.95, 10.6, 0, 2.15, -0.1), [1.15, 0.98, 0.72])
  for (let z = -5.2; z <= 5.2; z += 1.45) put(box(2.56, 0.98, 0.12, 0, 2.15, z), [0.03, 0.05, 0.06])
  put(box(2.2, 1.35, 0.1, 0, 1.95, 5.8), [0.42, 0.4, 0.36])
  put(box(1.5, 0.28, 0.1, 0, 2.82, 5.82), [3.2, 1.3, 0.2]) // yo'nalish tablosi
  for (const x of [-0.95, 0.95]) {
    put(box(0.36, 0.2, 0.1, x, 0.85, 5.84), [9, 9.1, 9.4])
    put(box(0.2, 0.5, 0.1, x, 1.0, -5.84), [2.6, 0.06, 0.04])
  }
  for (const z of [-3.4, 3.6]) put(box(2.52, 0.9, 1, 0, 0.48, z), [0.015, 0.015, 0.018])
  const g = mergeGeometries(list)
  list.forEach((q) => q.dispose())
  return g
}
function Traffic({ map }) {
  const { cars, buses, meshes, glow } = keep('bunyodkor-oqim', () => {
    const cars = flow()
    const buses = Array.from({ length: BUSES }, (_, i) => ({ x: -23, z: FROM - ((i + 0.35) / BUSES) * LEN, v: 11.5 }))
    const bus = new THREE.InstancedMesh(busGeometry(), basic({ vertexColors: true, toneMapped: false }), BUSES)
    const { body, dark } = trafficGeometry()
    const paint = new THREE.InstancedMesh(body, basic({ vertexColors: true }), FLOW)
    const rest = new THREE.InstancedMesh(dark, basic({ vertexColors: true, toneMapped: false }), FLOW)
    const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(4.6, 17).rotateX(-Math.PI / 2).translate(0, 0.012, 10.6), basic({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: '#5c5a55' }), FLOW)
    rest.instanceMatrix = glow.instanceMatrix = paint.instanceMatrix
    cars.forEach((c, i) => paint.setColorAt(i, _c.set(c.color).multiplyScalar(1.6)))
    glow.layers.set(RAIN_LAYER)
    for (const m of [paint, rest, bus, glow]) m.frustumCulled = false
    return { cars, buses, meshes: { paint, rest, bus }, glow, dispose: () => [paint, rest, bus, glow].forEach((m) => (m.geometry.dispose(), m.material.dispose(), m.dispose())) }
  })
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.1)
    for (const [list, mesh] of [[cars, meshes.paint], [buses, meshes.bus]]) {
      list.forEach((c, i) => {
        c.z += c.v * d
        if (c.z > FROM + 20) c.z -= LEN
        _o.position.set(c.x, 0, c.z)
        _o.rotation.set(0, 0, 0)
        _o.scale.setScalar(1)
        _o.updateMatrix()
        mesh.setMatrixAt(i, _o.matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
    }
  })
  const halos = useMemo(() => cars.flatMap(() => [-0.62, 0.62].map(() => ({ pos: [0, 0.7, 0], size: 1.9, color: [1.1, 1.08, 1.0] }))), [cars])
  const move = (i, p) => {
    const c = cars[i >> 1]
    p.set(c.x + (i % 2 ? 0.62 : -0.62), 0.7, c.z + 2.4)
  }
  return (
    <>
      <primitive object={meshes.paint} />
      <primitive object={meshes.rest} />
      <primitive object={meshes.bus} />
      <primitive object={glow} renderOrder={2} />
      <Halos items={halos} move={move} />
    </>
  )
}

const onRain = (o) => o?.layers.set(RAIN_LAYER) // aksga chizilmaydi

export function Avenue({ length, players }) {
  const { road, back, ground, crowd, trees, far, heads, halos, ...geo } = keep(`bunyodkor-${length}`, () => buildAvenue(length))
  const tex = keep('bunyodkor-tex', () => ({
    road: roadTexture('#f0b51e'), back: backTexture(), sky: skyTexture(), water: waterTexture(), pool: poolTexture(), name: signTexture(),
    ...Object.fromEntries(Object.entries(HOUSES).map(([k, make]) => [k, make()])),
    signs: boardsTexture(), ads: adsTexture(), nums: numbersTexture(), check: checker(46, 4), start: gateTexture('START', 'UZ TUNING HOUSE', '#d3ef8a'),
  }))
  const { finish } = keep(`marra-${length}`, () => ({ finish: gateTexture('MARRA', `${Math.round(length)} METR`, '#ff5a4a') }))
  const { shared, ...wet } = keep('bunyodkor-nam', () => {
    const shared = { ...wetUniforms(tex.water), uTime: wetState.time, uCars: wetState.cars }
    return { shared, road: wetMaterial(shared, tex.road), back: wetMaterial(shared, tex.back), ground: wetMaterial(shared) }
  })
  const mat = keep('bunyodkor-mat', () => ({
    plain: basic({ vertexColors: true, side: THREE.DoubleSide }),
    wall: basic({ vertexColors: true, side: THREE.DoubleSide, color: '#838997' }), // nam beton
    ...Object.fromEntries(Object.keys(HOUSES).map((k) => [k, basic({ map: tex[k], vertexColors: true })])),
    signs: basic({ map: tex.signs, color: new THREE.Color(1.25, 1.25, 1.25) }),
    name: basic({ map: tex.name, transparent: true, depthWrite: false, toneMapped: false, color: new THREE.Color(1.7, 1.7, 1.9), side: THREE.DoubleSide }),
    nums: basic({ map: tex.nums, transparent: true, opacity: 0.6, depthWrite: false, color: '#8b93a3' }),
    boards: basic({ map: tex.nums, color: new THREE.Color('#d3ef8a').multiplyScalar(1.6), transparent: true, depthWrite: false, toneMapped: false }),
  }))
  useReflection(shared)
  const [left, right] = walls(players)

  return (
    <group dispose={null}>{/* keep() dagi narsalar karta almashganda o'chmasin: freeTracks o'zi o'chiradi */}
      <mesh ref={onRain} geometry={road} material={wet.road} frustumCulled={false} />
      <mesh ref={onRain} geometry={back} material={wet.back} frustumCulled={false} />
      <mesh ref={onRain} geometry={ground} material={wet.ground} frustumCulled={false} />
      {Object.keys(mat).map((k) => geo[k] && <mesh key={k} geometry={geo[k]} material={mat[k]} frustumCulled={false} renderOrder={mat[k].transparent ? 1 : 0} />)}
      <Trees list={trees} detail={2} seeds={NEAR} />
      <Trees list={far} detail={1} seeds={BACK} layer={RAIN_LAYER} />
      <Instances items={heads.cool}>
        <boxGeometry />
        <meshBasicMaterial color={[5.4, 6.1, 7.2]} toneMapped={false} />
      </Instances>
      <Instances items={heads.warm}>
        <boxGeometry />
        <meshBasicMaterial color={[7, 4.2, 1.9]} toneMapped={false} />
      </Instances>
      <Wall side={-1} x={left} map={tex.ads} plain={mat.wall} />
      <Wall side={1} x={right} map={tex.ads} plain={mat.wall} />
      <Horizon map={tex.sky} />
      <Crowd list={crowd} light={1.1} />
      <Umbrellas list={crowd} />
      <Traffic map={tex.pool} />
      <Halos items={halos} />
      <Splashes />
      <Spray water={tex.water} />
      <Rainfall />
      <Gates length={length} start={tex.start} finish={finish} check={tex.check} />
    </group>
  )
}

/** RaceScene ga: osmon, tuman, yorug'lik. Quyosh yo'q — tepadan yumshoq ko'cha chirog'i */
export const RAIN = { sky: SKY, fog: [FOG, 40, 620], far: 1200, sun: new THREE.Vector3(-0.32, 1, 0.3).normalize(), sunColor: '#dbe6ff', power: 1.15, pulse: true, lamp: '#dbe6ff', roofed: () => 0 }
