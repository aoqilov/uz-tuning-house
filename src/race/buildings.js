import * as THREE from 'three'
import { grain, rng, texture } from '../scene/NightStreet'
import plan from './karimov.json'
import { box, facadeTexture } from './Track'

// ─────────────────────────────────────────────────────────────────────────────
//  Islom Karimov ko'chasidagi binolar, kechasi. O'rni va shakli — karimov.json (OpenStreetMap).
//  Ko'rinishi kodda chizilgan: tekstura sifatida birorta fotosurat ishlatilmagan, brend belgilari ham qo'yilmagan.
//  Taniqli binolar (LANDMARKS) alohida yasalgan, qolganlari turi (kind) bo'yicha umumiy devor bilan chiqadi.
// ─────────────────────────────────────────────────────────────────────────────

export const WARM = (r) => `rgb(255,${190 + r() * 45},${120 + r() * 70})`
export const COOL = (r) => `rgb(${200 + r() * 40},${222 + r() * 25},255)`

/* ── Teksturalar: hammasi 16 × 16 katak (qavat × deraza), boshqasi izohda ── */

export const tiles = (size, base, draw) => () =>
  texture(size, size, (g, S) => {
    g.fillStyle = base
    g.fillRect(0, 0, S, S)
    draw(g, S, S / 16)
  }, true)

// Umumiy ofis: shisha devor, ba'zi qavatlar to'liq yoritilgan
const glass = tiles(1024, '#1c2a44', (g, S, c) => {
  const r = rng(31)
  for (let y = 0; y < 16; y++) {
    const busy = r() < 0.35 ? 0.75 : 0.16
    for (let x = 0; x < 16; x++) {
      const lit = r() < busy
      const gr = g.createLinearGradient(0, y * c, 0, y * c + c)
      gr.addColorStop(0, lit ? '#e9f1ff' : '#31486f')
      gr.addColorStop(1, lit ? '#8fa8cf' : '#1a2740')
      g.globalAlpha = lit ? 0.45 + r() * 0.5 : 1
      g.fillStyle = gr
      g.fillRect(x * c + 2, y * c + 9, c - 4, c - 11)
      g.globalAlpha = 1
    }
    g.fillStyle = '#93a2ba'
    g.fillRect(0, y * c, S, 5)
  }
  g.fillStyle = 'rgba(160,178,205,0.55)'
  for (let x = 0; x < 16; x++) g.fillRect(x * c - 1.5, 0, 3, S)
})

// Oq tik qirralar orasida to'q ko'k shisha (Bomi; zichroq va to'qroq holda — SQB ning yon devori)
const fins = tiles(1024, '#12213a', (g, S, c) => {
  const r = rng(61)
  for (let y = 0; y < 16; y++) {
    const busy = r() < 0.3 ? 0.65 : 0.12
    for (let x = 0; x < 16; x++) {
      const gr = g.createLinearGradient(0, y * c, 0, y * c + c)
      gr.addColorStop(0, '#2c4a76')
      gr.addColorStop(1, '#14243f')
      g.fillStyle = gr
      g.fillRect(x * c, y * c + 5, c, c - 5)
      if (r() < busy) {
        g.globalAlpha = 0.35 + r() * 0.5
        g.fillStyle = r() < 0.6 ? COOL(r) : WARM(r)
        g.fillRect(x * c + 14, y * c + 9, c - 14, c - 20)
        g.globalAlpha = 1
      }
    }
    g.fillStyle = 'rgba(140,160,190,0.5)'
    g.fillRect(0, y * c, S, 3)
  }
  for (let x = 0; x < 16; x++) {
    g.fillStyle = '#eef2f6'
    g.fillRect(x * c, 0, 13, S)
    g.fillStyle = 'rgba(40,52,72,0.7)'
    g.fillRect(x * c + 13, 0, 5, S)
  }
})

// Zangori-yashil shisha, har qavatda och gorizontal chiziq (SQB ning old tomoni, Hilton, Bomi ning past qismi)
const teal = tiles(1024, '#173842', (g, S, c) => {
  const r = rng(71)
  for (let y = 0; y < 16; y++) {
    const busy = r() < 0.3 ? 0.6 : 0.14
    for (let x = 0; x < 16; x++) {
      const k = 0.75 + r() * 0.5
      g.fillStyle = `rgb(${38 * k},${88 * k},${102 * k})`
      g.fillRect(x * c + 1, y * c + 10, c / 2 - 2, c - 12)
      g.fillStyle = `rgb(${30 * k},${72 * k},${90 * k})`
      g.fillRect(x * c + c / 2 + 1, y * c + 10, c / 2 - 2, c - 12)
      if (r() < busy) {
        g.globalAlpha = 0.4 + r() * 0.5
        g.fillStyle = r() < 0.5 ? COOL(r) : WARM(r)
        g.fillRect(x * c + 2, y * c + 14, r() < 0.5 ? c - 4 : c / 2 - 3, c - 24)
        g.globalAlpha = 1
      }
    }
    g.fillStyle = '#a9cfd0'
    g.fillRect(0, y * c, S, 6)
  }
})

// Oq ramkalar: ikki qavat bitta katakka birlashgan, ichida ko'k shisha (Nest One ning g'arbiy tomoni, turar joy bloki)
const frame = tiles(1024, '#dfe2e6', (g, S, c) => {
  const r = rng(81)
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const low = y % 2 // ikki qavatlik katakning pastki yarmi
      const slim = (x + (y >> 1)) % 3 === 0
      const [px, w] = [x * c + (slim ? 18 : 8), c - (slim ? 26 : 14)]
      const [py, h] = [y * c + (low ? 2 : 10), c - (low ? 8 : 10)]
      const k = 0.7 + r() * 0.6
      g.fillStyle = `rgb(${34 * k},${58 * k},${98 * k})`
      g.fillRect(px, py, w, h)
      if (r() < 0.22) {
        g.globalAlpha = 0.35 + r() * 0.5
        g.fillStyle = r() < 0.7 ? WARM(r) : COOL(r)
        g.fillRect(px, py, r() < 0.5 ? w : w / 2, h)
        g.globalAlpha = 1
      }
      g.fillStyle = '#aeb5be'
      g.fillRect(px + w / 2 - 1.5, py, 3, h)
    }
})

// Jigarrang panellar va tik deraza ustunlari (Nest One ning ko'chaga qaragan tomoni)
const terra = tiles(1024, '#8a5c45', (g, S, c) => {
  const r = rng(91)
  for (let x = 0; x < 16; x++) {
    g.fillStyle = ['#8f6049', '#7a4f3b', '#9a6b52'][Math.floor(r() * 3)]
    g.fillRect(x * c, 0, c, S)
    for (let y = 0; y < 16; y++) {
      const wide = x % 3 !== 1
      g.fillStyle = r() < 0.26 ? WARM(r) : '#1b2740'
      g.fillRect(x * c + (wide ? 10 : 22), y * c + 9, c - (wide ? 20 : 44), c - 16)
    }
    g.fillStyle = 'rgba(235,228,220,0.8)'
    g.fillRect(x * c, 0, x % 3 === 0 ? 7 : 2, S)
  }
  g.fillStyle = 'rgba(50,30,22,0.6)'
  for (let y = 0; y < 16; y++) g.fillRect(0, y * c, S, 3)
})

// Jamoat binolari: och tosh, baland iliq derazalar
const stone = tiles(1024, '#c9c0ae', (g, S, c) => {
  const r = rng(41)
  grain(g, S, S, 12000, 42, 0.1)
  for (let y = 0; y < 16; y++) {
    g.fillStyle = 'rgba(70,60,48,0.5)'
    g.fillRect(0, y * c, S, 3)
    for (let x = 0; x < 16; x++) {
      const [px, py, w, h] = [x * c + 17, y * c + 12, c - 34, c - 20]
      g.fillStyle = '#8f8574'
      g.fillRect(px - 4, py - 4, w + 8, h + 8)
      g.fillStyle = r() < 0.42 ? WARM(r) : '#232a38'
      g.fillRect(px, py, w, h)
      g.fillStyle = '#5d564a'
      g.fillRect(px + w / 2 - 1, py, 2, h)
      g.fillStyle = 'rgba(255,248,230,0.35)'
      g.fillRect(x * c, y * c, 5, c)
      g.fillStyle = 'rgba(50,42,32,0.35)'
      g.fillRect(x * c + 6, y * c, 4, c)
    }
  }
})

const archPath = (g, x0, x1, top, base, curve) => {
  g.beginPath()
  g.moveTo(x0, base)
  g.lineTo(x0, top + curve)
  g.quadraticCurveTo(x0, top + curve * 0.3, (x0 + x1) / 2, top)
  g.quadraticCurveTo(x1, top + curve * 0.3, x1, top + curve)
  g.lineTo(x1, base)
  g.closePath()
}

// Butun balandlikka bitta tekstura, eniga 4 ta ravoq (cellsV: 1)
const palace = () =>
  texture(1024, 1024, (g, S) => {
    const c = S / 4
    g.fillStyle = '#d8d0c0'
    g.fillRect(0, 0, S, S)
    grain(g, S, S, 12000, 52, 0.08)
    for (let i = 0; i < 4; i++) {
      const [x0, x1, top, base] = [i * c + 34, (i + 1) * c - 34, S * 0.2, S * 0.97]
      g.fillStyle = '#9d9482'
      archPath(g, x0, x1, top, base, 190)
      g.fill()
      const gr = g.createLinearGradient(0, top, 0, base)
      gr.addColorStop(0, '#3f6fb0')
      gr.addColorStop(0.55, '#e6b56c')
      gr.addColorStop(1, '#ffdf9e')
      g.save()
      archPath(g, x0 + 16, x1 - 16, top + 22, base, 180)
      g.fillStyle = gr
      g.fill()
      g.clip()
      g.strokeStyle = 'rgba(70,58,44,0.75)'
      g.lineWidth = 5
      g.beginPath()
      for (let d = -S; d < S; d += 40) {
        g.moveTo(x0 + d, base)
        g.lineTo(x0 + d + S, base - S)
        g.moveTo(x0 + d + S, base)
        g.lineTo(x0 + d, base - S)
      }
      g.stroke()
      g.restore()
    }
    g.fillStyle = '#efe7d6'
    g.fillRect(0, 0, S, S * 0.05)
    g.fillStyle = '#7d8ea8'
    for (let x = 0; x < S; x += 32) g.fillRect(x + 6, S * 0.08, 20, S * 0.06)
  }, true)

// Teleradiokompaniya: och sariq devor, oq ustunlar, ko'k shishali baland ravoqlar, tepada kichik derazalar (4 ravoq)
const arches = () =>
  texture(1024, 1024, (g, S) => {
    const c = S / 4
    g.fillStyle = '#d9c08d'
    g.fillRect(0, 0, S, S)
    grain(g, S, S, 9000, 62, 0.07)
    for (let i = 0; i < 4; i++) {
      const [x0, x1, top, base] = [i * c + 62, (i + 1) * c - 40, S * 0.36, S * 0.98]
      g.fillStyle = '#f1e8d4'
      archPath(g, x0 - 12, x1 + 12, top - 14, base, 120)
      g.fill()
      const gr = g.createLinearGradient(0, top, 0, base)
      gr.addColorStop(0, '#2f7fc4')
      gr.addColorStop(0.6, '#3a86b8')
      gr.addColorStop(1, '#f2cf92')
      g.save()
      archPath(g, x0, x1, top, base, 110)
      g.fillStyle = gr
      g.fill()
      g.clip()
      g.fillStyle = 'rgba(20,34,52,0.75)'
      for (let x = x0; x < x1; x += 38) g.fillRect(x, 0, 4, S)
      for (let y = top; y < base; y += 52) g.fillRect(x0, y, x1 - x0, 4)
      g.restore()
      g.fillStyle = '#26344c'
      for (let k = 0; k < 3; k++) g.fillRect(x0 + 24 + k * 44, S * 0.2, 16, S * 0.055)
      g.fillStyle = '#f3ecdc' // ustun
      g.fillRect(i * c, S * 0.1, 30, S)
      g.fillStyle = 'rgba(80,62,34,0.45)'
      g.fillRect(i * c + 30, S * 0.1, 7, S)
    }
    g.fillStyle = '#f3ecdc'
    g.fillRect(0, 0, S, S * 0.1)
    g.fillStyle = 'rgba(80,62,34,0.5)'
    g.fillRect(0, S * 0.1, S, 8)
  }, true)

// Kongress markazi qobig'i: uchburchak teshikli och kulrang panel, ichidan yorug'lik sizib turadi. Tekstura = 5 × 5 m
const lattice = () =>
  texture(512, 512, (g, S) => {
    g.fillStyle = '#c4c9cf'
    g.fillRect(0, 0, S, S)
    const r = rng(101)
    const n = 4
    const [w, h] = [S / n, S / n]
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        for (const up of [0, 1]) {
          const cx = (x + (up ? 0.5 : 0) + (y % 2) * 0.5) * w
          const cy = (y + 0.5) * h
          const s = 0.3 + r() * 0.08
          const lit = r() < 0.4
          g.fillStyle = lit ? '#ffd79a' : '#2b3442'
          for (const ox of [0, -S, S]) {
            g.beginPath()
            const d = up ? 1 : -1
            g.moveTo(cx + ox + w * 0.25, cy - d * h * s)
            g.lineTo(cx + ox + w * 0.25 + w * s * 0.72, cy + d * h * s * 0.8)
            g.lineTo(cx + ox + w * 0.25 - w * s * 0.72, cy + d * h * s * 0.8)
            g.closePath()
            g.fill()
          }
        }
  }, true)

// Ofis minorasining past qismi: tosh ramka, orasida to'rt qavatlik tik derazalar (4 ustun, butun balandlik)
const base = () =>
  texture(1024, 1024, (g, S) => {
    const r = rng(111)
    const c = S / 4
    g.fillStyle = '#d9dade'
    g.fillRect(0, 0, S, S)
    for (let i = 0; i < 4; i++) {
      const x = i * c + 38
      const w = c - 76
      for (const [y0, y1, rows] of [[0.09, 0.62, 5], [0.68, 0.84, 1]]) {
        g.fillStyle = '#1c2a44'
        g.fillRect(x, y0 * S, w, (y1 - y0) * S)
        for (let k = 0; k < rows; k++)
          for (let j = 0; j < 2; j++)
            if (r() < 0.4) {
              g.globalAlpha = 0.6 + r() * 0.4
              g.fillStyle = WARM(r)
              g.fillRect(x + (j * w) / 2 + 3, (y0 + ((y1 - y0) * k) / rows) * S + 4, w / 2 - 6, ((y1 - y0) / rows) * S - 9)
              g.globalAlpha = 1
            }
        g.fillStyle = '#8c94a0'
        g.fillRect(x + w / 2 - 3, y0 * S, 6, (y1 - y0) * S)
      }
    }
    // birinchi qavat: ichkariga kirgan yorug' vitrina
    const gr = g.createLinearGradient(0, S * 0.88, 0, S)
    gr.addColorStop(0, '#ffe3b0')
    gr.addColorStop(1, '#a9793f')
    g.fillStyle = gr
    g.fillRect(0, S * 0.88, S, S * 0.12)
    g.fillStyle = '#5c5f66'
    for (let i = 0; i < 4; i++) g.fillRect(i * c, S * 0.88, 26, S * 0.12)
  }, true)

export const facadeSet = { flat: facadeTexture, glass, stone }
export const FACADES = { flat: facadeTexture, glass, fins, teal, frame, terra, stone, palace, arches, lattice, base }
// uzoqdan ko'rinadigan baland minoralarni tuman yutib yubormaydi
export const CLEAR = new Set(['glass', 'fins', 'teal', 'frame', 'terra'])

/* ── Devorlar ── */

export const even = (c, up = 0) => (y) => c.map((v) => v * (1 + up * Math.exp(-y / 9))) // up — pastdan yoritilishi

// Ko'pburchak bo'ylab devor. cellW × cellH — bitta deraza katagi (m); cells, cellsV — teksturadagi kataklar soni (eni, bo'yi)
// shade(y) — rang ko'paytmasi; only(nx, nz) — faqat shu tomonga qaragan devorlar (tashqi normal: −X chap, +Z orqa/start tomoni)
export function wall(out, poly, y0, y1, { cellW = 3, cellH = 3.6, cells = 16, cellsV = cells, u0 = 0, v0 = 0, shade = even([0.7, 0.72, 0.78]), only }) {
  const area = poly.reduce((s, [x, z], i) => { const [a, b] = poly[(i + 1) % poly.length]; return s + x * b - a * z }, 0)
  const ring = area > 0 ? [...poly].reverse() : poly
  const rows = Math.max(1, Math.round((y1 - y0) / cellH))
  // pastki 12 m da yorug'lik tez o'zgaradi — alohida bo'lak
  const ys = y1 - y0 > 16 ? [y0, y0 + 5, y0 + 12, y1] : [y0, y0 + (y1 - y0) / 2, y1]
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length]
    const l = Math.hypot(bx - ax, bz - az)
    const [nx, nz] = [(az - bz) / l, (bx - ax) / l]
    if (l < 0.3 || (only && !only(nx, nz))) return
    const n = Math.max(1, Math.round(l / cellW)) / cells
    const v = (y) => v0 + ((y - y0) / (y1 - y0)) * (rows / cellsV)
    // devor yo'lga qancha qaragan bo'lsa, shuncha yorug'
    const face = 0.72 + 0.28 * Math.max(0, -nx * Math.sign((ax + bx) / 2))
    for (let k = 0; k < ys.length - 1; k++) {
      const [lo, hi] = [ys[k], ys[k + 1]]
      for (const [x, y, z, u] of [[ax, lo, az, 0], [bx, lo, bz, n], [bx, hi, bz, n], [ax, lo, az, 0], [bx, hi, bz, n], [ax, hi, az, 0]]) {
        out.pos.push(x, y, z)
        out.uv.push(u0 + u, v(y))
        out.col.push(...shade(y).map((c) => c * face))
      }
    }
  })
}
const rect = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]]
export const bounds = (p) => {
  const [xs, zs] = [p.map((q) => q[0]), p.map((q) => q[1])]
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, x0, x1, z0, z1 }
}
export const grow = (p, k) => {
  const { x, z, w, d } = bounds(p)
  return p.map(([a, b]) => [x + ((a - x) * (w + 2 * k)) / w, z + ((b - z) * (d + 2 * k)) / d])
}

/* ── Taniqli binolar ── s — devorlar to'plami (tekstura nomi bo'yicha), add(geo, rang, fon, chiroq) — oddiy bo'laklar ── */

const street = (nx) => nx > 0.6 // chap tomondagi binoning ko'chaga qaragan devori
const across = (nx) => nx <= 0.6
const tier = (add, p, y, h, k, color, amb) => {
  const { x, z, w, d } = bounds(p)
  add(box(w + 2 * k, h, d + 2 * k, x, y + h / 2, z), color, amb, 0)
}

// Bomi: pastda ko'k shishali keng qism, ustida oq qirrali minora, uni ikki qora kamar uchga bo'ladi
function bomi(s, add, p) {
  const top = grow(p, -3)
  wall(s.teal, p, 0, 36, { cellW: 3.2, cellH: 4, shade: even([0.62, 0.78, 1.15], 0.9) })
  tier(add, p, 36, 0.8, 0.2, '#9fb0c4', 0.5)
  for (const [y0, y1] of [[36.8, 77], [78.6, 118], [119.6, 158]]) wall(s.fins, top, y0, y1, { cellW: 2, cellH: 3.9, u0: 0.1, v0: y0 / 70, shade: even([0.92, 0.94, 0.98]) })
  for (const y of [77, 118]) tier(add, top, y, 1.6, -0.8, '#10151f', 1)
  tier(add, top, 158, 2, 0, '#e4e9ef', 0.55)
}

// SQB: ko'cha tomoni — zangori shisha, o'rtasida tik chok va ikkita texnik qavat; yon tomoni zich qirrali; burchagida yorug' tirqish
function sqb(s, add, p) {
  const b = bounds(p)
  wall(s.teal, p, 0, 146, { cellH: 3.9, only: street, shade: even([0.95, 1, 1], 0.4) })
  wall(s.fins, p, 0, 150, { cellW: 1.15, cellH: 3.9, only: across, shade: even([0.5, 0.52, 0.56], 0.4) })
  add(box(0.7, 146, 1.6, b.x1 + 0.1, 73, b.z), '#3d4c50', 0.7, 0)
  for (const y of [52, 100]) add(box(0.5, 6.5, b.d - 5, b.x1 + 0.1, y, b.z), '#93aba2', 0.42, 0)
  for (const z of [b.z1 - 0.6, b.z0 + 0.6]) add(box(1.4, 150, 0.8, b.x1 - 1.6, 75, z), '#dfe7e8', 0.42, 0)
  add(box(0.9, 128, 0.9, b.x1 - 3.4, 74, b.z1 + 0.2), '#ffd35c', 1.15, 0)
  add(box(1, 4, b.d * 0.44, b.x1 - 0.6, 148, b.z + b.d * 0.27), '#7fa3a5', 0.5, 0)
  add(box(1, 4, b.d * 0.44, b.x1 - 0.6, 148, b.z - b.d * 0.27), '#7fa3a5', 0.5, 0)
  // kirish: tosh devor va uchburchak ayvon
  add(box(2, 13, 11, b.x1 + 1, 6.5, b.z), '#b9bcc0', 0.3, 2.4)
  for (const k of [-1, 1]) add(new THREE.BoxGeometry(5, 0.8, 21).rotateX(k * 0.34).translate(b.x1 + 2.5, 11.2, b.z + k * 9.6), '#e6eaee', 0.45, 2.4)
}

// Hilton: yumaloq burchakli ko'k minora, old tomonida pastga torayadigan ikki yorug' chiziq
function hilton(s, add, p, h) {
  const b = bounds(p)
  wall(s.teal, p, 0, h, { cellH: 3.7, shade: even([0.7, 0.85, 1.3]) })
  tier(add, grow(p, -1.5), h, 2.5, 0, '#c8d6ee', 0.5)
  for (const k of [-1, 1]) add(new THREE.BoxGeometry(0.6, h, 0.9).rotateX(k * -0.075).translate(b.x1 + 0.2, h / 2, b.z + k * 5.4), '#eaf3ff', 0.95, 0)
}

// Kongress markazi: teshikli qobiq ko'cha bo'ylab to'lqin bo'lib pasayadi, ostida yoritilgan shisha foye
const SHELL = [[0, 25, 4], [0.12, 24.5, 3], [0.28, 21.5, 4.5], [0.44, 18.5, 10], [0.56, 17, 12.8], [0.7, 14.8, 11.5], [0.82, 11.5, 5], [0.9, 9, 2.2], [1, 7.5, 2.6]] // [ulush, tepasi, pasti]
const shellAt = (t) => {
  const i = Math.max(1, SHELL.findIndex((q) => q[0] >= t))
  const [a, b] = [SHELL[i - 1], SHELL[i]]
  const k = (t - a[0]) / (b[0] - a[0])
  const e = k * k * (3 - 2 * k)
  return [a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e]
}
function congress(s, add, p) {
  const { x, z } = bounds(p)
  const west = p.slice(0, 4) // start tomonidagi uzun devor, keyin ko'cha tomoni
  const front = p.slice(3, 15)
  const curve = new THREE.CatmullRomCurve3(front.map(([a, b]) => new THREE.Vector3(a, 0, b)), false, 'centripetal')
  const path = []
  for (let i = 0; i < 3; i++) path.push({ q: west[i], t: 0 })
  for (let i = 0; i <= 44; i++) { const v = curve.getPointAt(i / 44); path.push({ q: [v.x, v.z], t: i / 44 }) }
  const out = (q, k) => { const l = Math.hypot(q[0] - x, q[1] - z); return [q[0] + ((q[0] - x) / l) * k, q[1] + ((q[1] - z) / l) * k] }
  const quad = (set, A, B, [a0, a1], [b0, b1], kLow, kTop, uv, col) => {
    const [al, at, bl, bt] = [out(A.q, kLow), out(A.q, kTop), out(B.q, kLow), out(B.q, kTop)]
    // tashqariga qaragan tomoni old tomon bo'lishi uchun A → B tartibida
    const P = [[al[0], a0, al[1], uv.a, a0], [bl[0], b0, bl[1], uv.b, b0], [bt[0], b1, bt[1], uv.b, b1], [al[0], a0, al[1], uv.a, a0], [bt[0], b1, bt[1], uv.b, b1], [at[0], a1, at[1], uv.a, a1]]
    for (const [px, py, pz, u, v] of P) {
      set.pos.push(px, py, pz)
      set.uv.push(u / uv.w, v / uv.h)
      set.col.push(...col)
    }
  }
  let run = 0
  for (let i = 1; i < path.length; i++) {
    const [A, B] = [path[i - 1], path[i]]
    const l = Math.hypot(B.q[0] - A.q[0], B.q[1] - A.q[1])
    const [ah, al] = shellAt(A.t)
    const [bh, bl] = shellAt(B.t)
    const u = { a: run, b: run + l }
    quad(s.lattice, A, B, [al, ah], [bl, bh], 1.5, 4.2, { ...u, w: 5, h: 5 }, [0.52, 0.54, 0.58])
    quad(s.base, A, B, [0, al + 1], [0, bl + 1], -2.5, -2.5, { ...u, w: 12, h: 1e6 }, [0.001, 0.001, 0.001]) // foye ortidagi qorong'ilik
    quad(s.teal, A, B, [0, al + 1], [0, bl + 1], -1.8, -1.8, { ...u, w: 48, h: 58 }, [1.5, 1.35, 1])
    // qobiqning pastki va yuqori oq cheti
    for (const [a, b] of [[al, bl], [ah, bh]]) quad(s.fins, A, B, [a - 0.5, a + 0.4], [b - 0.5, b + 0.4], a === al ? 1.7 : 4.4, a === al ? 1.7 : 4.4, { a: 0.02, b: 0.03, w: 1, h: 1e6 }, [0.72, 0.74, 0.78])
    run += l
  }
}

// Nest One majmuasi: past savdo qismi, oq turar joy bloki, asosiy minora va ofis minorasi (sharqiy chetda)
function nest(s, add, p, h) {
  wall(s.base, p, 0, h, { cellW: 3.4, cellH: h, cells: 4, cellsV: 1, shade: even([0.5, 0.46, 0.44], 0.7) })
  // turar joy bloki: ikki pog'onali tom
  for (const [z, d, top] of [[-821, 17, 72], [-839, 19, 82]]) {
    wall(s.frame, rect(-80, z, 24, d), h, top, { cellW: 3.2, cellH: 3.5, u0: z / 48, shade: even([0.78, 0.8, 0.84]) })
    tier(add, rect(-80, z, 24, d), top, 1.4, 0.3, '#e9ecf0', 0.5)
  }
  // asosiy minora: pastki hajm, to'q sariq kamar, ustida ikki siljigan hajm
  const [x, z] = [-84, -882]
  const side = { cellW: 3, cellH: 3.7 }
  for (const [dx, dz, w, d, y0, y1] of [[0, 0, 31, 31, h, 98], [-3, 4, 26, 25, 105, 232], [3, -4, 24, 26, 105, 252]]) {
    const body = rect(x + dx, z + dz, w, d)
    wall(s.terra, body, y0, y1, { ...side, only: street, v0: y0 / 59, shade: even([0.72, 0.7, 0.7]) })
    wall(s.frame, body, y0, y1, { ...side, only: across, v0: y0 / 59, shade: even([0.62, 0.66, 0.74]) })
    tier(add, body, y1, 1.6, 0.2, '#dfe4ea', 0.5)
  }
  tier(add, rect(x, z, 31, 31), 98, 3, 0.4, '#ff6a1f', 0.75)
  tier(add, rect(x, z, 28, 28), 101, 4, 0, '#22304a', 0.8)
  for (const [dx, dz, y0, y1] of [[15.6, 15.6, h, 98], [10.2, 16.6, 105, 232]]) add(box(0.9, y1 - y0, 0.9, x + dx, (y0 + y1) / 2, z + dz), '#ff6a1f', 0.75, 0)
  tier(add, rect(x + 3, z - 4, 13, 13), 252, 7, 0, '#c9d3e2', 0.45)
  add(box(1.1, 27, 1.1, x + 3, 272, z - 4), '#dfe8f5', 0.9, 0)

  // ofis minorasi: tosh ramkali pasti, chekingan oraliq qavat, tepasi shisha; start tomonida ikki oq tik qovurg'a
  const [ox, oz, ow, od] = [-73, -962, 28, 32]
  const o = rect(ox, oz, ow, od)
  wall(s.base, grow(o, 0.8), 0, 26, { cellW: 3.6, cellH: 26, cells: 4, cellsV: 1, shade: even([0.66, 0.67, 0.7], 0.5) })
  tier(add, o, 26, 1.5, 1.3, '#eef0f3', 0.55)
  wall(s.frame, grow(o, -0.8), 27.5, 33, { cellW: 3.4, cellH: 2.75, shade: even([0.5, 0.5, 0.54]) })
  tier(add, o, 33, 1.5, 1, '#eef0f3', 0.55)
  wall(s.glass, o, 34.5, 82, { cellW: 2.2, cellH: 3.9, shade: even([0.66, 0.78, 0.95]) })
  tier(add, o, 82, 2.2, 0.4, '#eef0f3', 0.55)
  for (const dx of [-3.5, -8.5]) add(box(1.5, 84, 1.4, ox + dx, 42, oz + od / 2 + 0.6), '#eef0f3', 0.55, 0)
}

const LANDMARKS = [[/^Bomi/, bomi], [/sanoatqurilish/, sqb], [/^Hilton/, hilton], [/^Congress/, congress], [/^Nest One$/, nest]]

/** Hamma binolar: { tekstura nomi: BufferGeometry }. Tekis bo'laklar add() orqali ko'chaning umumiy geometriyasiga qo'shiladi */
export function buildHouses(add) {
  const r = rng(9)
  const sets = Object.fromEntries(Object.keys(FACADES).map((k) => [k, { pos: [], uv: [], col: [] }]))
  for (const { kind, h, p, name = '' } of plan.binolar) {
    const at = { u0: Math.floor(r() * 16) / 16, v0: Math.floor(r() * 16) / 16 }
    const own = LANDMARKS.find(([re]) => re.test(name))
    if (own) own[1](sets, add, p, h)
    else if (kind === 'saroy') wall(sets.palace, p, 0, h, { cellW: 6.5, cellH: h, cells: 4, cellsV: 1, shade: even([0.62, 0.6, 0.58], 0.9) })
    else if (/teleradio/.test(name)) wall(sets.arches, p, 0, h, { cellW: 8, cellH: h, cells: 4, cellsV: 1, shade: even([0.44, 0.43, 0.42], 1.3) })
    else if (kind === 'stone') wall(sets.stone, p, 0, h, { cellW: 3.6, ...at, shade: even([0.34, 0.33, 0.32], 1.5) })
    else if (kind === 'glass') wall(sets.glass, p, 0, h, { ...at, shade: even([0.62, 0.68, 0.8]) })
    else {
      const t = 0.42 + r() * 0.3
      wall(sets.flat, p, 0, h, { cellH: 3.2, ...at, shade: even(r() < 0.5 ? [t, t * 1.02, t * 1.15] : [t * 1.12, t, t * 0.9], 0.5) })
    }
  }
  return Object.fromEntries(
    Object.entries(sets).map(([k, { pos, uv, col }]) => {
      const g = new THREE.BufferGeometry()
      for (const [name, list, n] of [['position', pos, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n))
      return [k, g]
    }),
  )
}
