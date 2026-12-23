import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Lightformer } from '@react-three/drei'
import * as THREE from 'three'

// ─────────────────────────────────────────────────────────────────────────────
//  Oddiy uy garaji: beton pol (moy dog'lari, g'ildirak izlari), bo'yalgan blok devorlar,
//  rolstavni darvoza, lyuminestsent chiroqlar, ish stoli va asboblar taxtasi, javon, shinalar.
//  Hammasi kodda yasaladi — model ham, tekstura fayli ham kerak emas.
//  Koordinatalar: metr, mashina markazi (0, 0, 0), mashinaning old tomoni −Z.
//
//  "Qo'g'irchoq uyi" usuli: devorlar faqat ichki tomondan chiziladi. Kamera devordan tashqariga
//  chiqsa, o'sha devor (va unga suyangan buyumlar) ko'rinmay qoladi — xona kesimdan ko'rinadi.
// ─────────────────────────────────────────────────────────────────────────────

const TAU = Math.PI * 2
const FIXTURES = [[-1.35, -1.5], [1.35, -1.5], [-1.35, 1.5], [1.35, 1.5]] // shiftdagi chiroqlar (x, z)
const TUBE = '#f3f6ff'
const DAYLIGHT = '#e3edff'
const BLOCK = [2.4, 1.2] // devor teksturasi qamragan maydon, m (6 × 6 blok, 0.4 × 0.2 m)

// ── Kichik yordamchilar ──────────────────────────────────────────────────────

// Takrorlanuvchi tasodifiy sonlar (mulberry32) — har safar bir xil manzara
function rng(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function canvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')]
}

// Qatlamli shovqin: kichik tasodifiy rasm silliq kattalashtiriladi va "soft-light" bilan qo'shiladi
// (asosiy rangni o'zgartirmaydi, faqat dog'lar beradi)
function noise(g, w, h, r, layers) {
  g.save()
  g.globalCompositeOperation = 'soft-light'
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  for (const [cells, alpha] of layers) {
    const cw = Math.max(2, Math.round(cells))
    const ch = Math.max(2, Math.round((cells * h) / w))
    const [nc, nx] = canvas(cw, ch)
    const img = nx.createImageData(cw, ch)
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = img.data[i + 1] = img.data[i + 2] = r() * 255
      img.data[i + 3] = 255
    }
    nx.putImageData(img, 0, 0)
    g.globalAlpha = alpha
    g.drawImage(nc, 0, 0, w, h)
  }
  g.restore()
}

// Mayda "don" (g'ovaklik) — 256 px plitka takrorlanadi
function grain(g, w, h, r, alpha) {
  const [c, x] = canvas(256, 256)
  const img = x.createImageData(256, 256)
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = img.data[i + 1] = img.data[i + 2] = r() * 255
    img.data[i + 3] = 255
  }
  x.putImageData(img, 0, 0)
  g.save()
  g.globalCompositeOperation = 'soft-light'
  g.globalAlpha = alpha
  g.fillStyle = g.createPattern(c, 'repeat')
  g.fillRect(0, 0, w, h)
  g.restore()
}

function metal(g, x0, y0, x1, y1, dark = false) {
  const gr = g.createLinearGradient(x0, y0, x1, y1)
  gr.addColorStop(0, dark ? '#2c2f33' : '#7b8188')
  gr.addColorStop(0.5, dark ? '#5d6268' : '#e6e9ec')
  gr.addColorStop(1, dark ? '#24272b' : '#6a7077')
  return gr
}

function rrect(g, x, y, w, h, r) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fill()
}

// Soya chizmasdan chizish (masalan, dastadagi chiziqlar)
function flat(g, fn) {
  g.save()
  g.shadowColor = 'transparent'
  fn()
  g.restore()
}

// ── Teksturalar ──────────────────────────────────────────────────────────────

// Beton pol: butun pol uchun bitta rasm (takrorlanmaydi), canvas y = dunyo Z
function concreteCanvas(W, D) {
  const k = 240 // px / m
  const w = Math.round(W * k)
  const h = Math.round(D * k)
  const [c, g] = canvas(w, h)
  const r = rng(11)
  g.fillStyle = '#a29d95'
  g.fillRect(0, 0, w, h)
  noise(g, w, h, r, [[5, 0.6], [22, 0.5], [80, 0.35], [320, 0.25]])
  grain(g, w, h, r, 0.22)

  g.save()
  g.translate(w / 2, h / 2)
  g.scale(k, k)

  // devor yonida chang-kir to'planadi
  const edge = (x0, y0, x1, y1, rx, ry, rw, rh) => {
    const gr = g.createLinearGradient(x0, y0, x1, y1)
    gr.addColorStop(0, 'rgba(48,40,32,0.32)')
    gr.addColorStop(1, 'rgba(48,40,32,0)')
    g.fillStyle = gr
    g.fillRect(rx, ry, rw, rh)
  }
  const e = 0.45
  edge(-W / 2, 0, -W / 2 + e, 0, -W / 2, -D / 2, e, D)
  edge(W / 2, 0, W / 2 - e, 0, W / 2 - e, -D / 2, e, D)
  edge(0, -D / 2, 0, -D / 2 + e, -W / 2, -D / 2, W, e)
  edge(0, D / 2, 0, D / 2 - e, -W / 2, D / 2 - e, W, e)

  // darvozadan kirgan g'ildirak izlari (darvozaga yaqin joyda to'qroq)
  const n = 26
  for (const x of [-0.78, 0.78]) {
    for (let i = 0; i < n; i++) {
      const z = D / 2 - i * 0.17
      const a = 0.2 * (1 - i / n) ** 1.5
      const gr = g.createLinearGradient(x - 0.14, 0, x + 0.14, 0)
      gr.addColorStop(0, 'rgba(32,28,24,0)')
      gr.addColorStop(0.5, `rgba(32,28,24,${a})`)
      gr.addColorStop(1, 'rgba(32,28,24,0)')
      g.fillStyle = gr
      g.fillRect(x - 0.14, z - 0.17, 0.28, 0.171)
    }
  }

  // moy dog'lari va tomchilar
  const stain = (x, z, R, a, count) => {
    for (let i = 0; i < count; i++) {
      const cx = x + (r() - 0.5) * R
      const cz = z + (r() - 0.5) * R
      const rr = R * (0.25 + r() * 0.6)
      const gr = g.createRadialGradient(cx, cz, 0, cx, cz, rr)
      gr.addColorStop(0, `rgba(26,22,18,${a})`)
      gr.addColorStop(0.6, `rgba(26,22,18,${a * 0.55})`)
      gr.addColorStop(1, 'rgba(26,22,18,0)')
      g.fillStyle = gr
      g.beginPath()
      g.arc(cx, cz, rr, 0, TAU)
      g.fill()
    }
    for (let i = 0; i < count; i++) {
      g.fillStyle = `rgba(22,18,15,${0.25 + r() * 0.2})`
      g.beginPath()
      g.arc(x + (r() - 0.5) * R * 1.6, z + (r() - 0.5) * R * 1.6, 0.006 + r() * 0.02, 0, TAU)
      g.fill()
    }
  }
  stain(0.25, -1.4, 0.55, 0.24, 14) // dvigatel ostidan
  stain(-0.45, 1.75, 0.3, 0.14, 8)
  stain(3.2, 0.4, 0.55, 0.12, 8) // ish stoli oldi
  stain(2.6, 3.2, 0.28, 0.18, 6) // domkrat yonida
  stain(1.4, -3.9, 0.35, 0.1, 6)
  stain(-2.4, 3.7, 0.4, 0.08, 6)

  // beton plitalar orasidagi kesiklar
  const cuts = [[[0, -D / 2], [0, D / 2]], [[-W / 2, -1.6], [W / 2, -1.6]], [[-W / 2, 1.6], [W / 2, 1.6]]]
  for (const [width, color, off] of [[0.012, 'rgba(38,35,31,0.85)', 0], [0.004, 'rgba(255,255,255,0.18)', 0.009]]) {
    g.lineWidth = width
    g.strokeStyle = color
    for (const [[x0, z0], [x1, z1]] of cuts) {
      g.beginPath()
      g.moveTo(x0 + (x0 === x1 ? off : 0), z0 + (z0 === z1 ? off : 0))
      g.lineTo(x1 + (x0 === x1 ? off : 0), z1 + (z0 === z1 ? off : 0))
      g.stroke()
    }
  }
  g.restore()
  return c
}

// Bo'yalgan beton blok devor (oqish; pastki bo'lak material rangi bilan bo'yaladi)
function blockCanvas() {
  const w = 1024
  const h = 512
  const bw = w / 6
  const bh = h / 6
  const [c, g] = canvas(w, h)
  const r = rng(5)
  g.fillStyle = '#efece6'
  g.fillRect(0, 0, w, h)
  for (let j = 0; j < 6; j++) {
    for (let i = -1; i < 6; i++) {
      const x = i * bw + (j % 2) * (bw / 2)
      const v = (238 + (r() * 12 - 6)) | 0
      g.fillStyle = `rgb(${v},${v - 3},${v - 8})`
      g.fillRect(x + 2, j * bh + 2, bw - 4, bh - 4)
    }
  }
  noise(g, w, h, r, [[12, 0.25], [48, 0.2]])
  grain(g, w, h, r, 0.4)
  // chok (qorishma) ariqchalari: qorong'i chiziq + pastida ingichka yorug' qirra
  for (let j = 0; j <= 6; j++) {
    const y = j * bh
    g.fillStyle = 'rgba(60,54,46,0.24)'
    g.fillRect(0, y - 2.5, w, 5)
    g.fillStyle = 'rgba(255,255,255,0.35)'
    g.fillRect(0, y + 2.5, w, 1.5)
    if (j === 6) break
    for (let i = -1; i <= 6; i++) {
      const x = i * bw + (j % 2) * (bw / 2)
      g.fillStyle = 'rgba(60,54,46,0.24)'
      g.fillRect(x - 2.5, y, 5, bh)
    }
  }
  return c
}

// Rolstavni: gorizontal plastinkalar, har birida soya-yorug'lik
function shutterCanvas() {
  const w = 256
  const h = 1024
  const n = 31
  const sh = h / n
  const [c, g] = canvas(w, h)
  const r = rng(9)
  for (let i = 0; i < n; i++) {
    const y = i * sh
    const gr = g.createLinearGradient(0, y, 0, y + sh)
    gr.addColorStop(0, '#85827c')
    gr.addColorStop(0.1, '#ecebe6')
    gr.addColorStop(0.45, '#d9d6cf')
    gr.addColorStop(0.85, '#b4b1aa')
    gr.addColorStop(1, '#605e5a')
    g.fillStyle = gr
    g.fillRect(0, y, w, sh + 0.5)
  }
  noise(g, w, h, r, [[6, 0.15], [30, 0.12]])
  grain(g, w, h, r, 0.12)
  return c
}

// Asboblar taxtasi (perforatsiyalangan DVP) va unga ilingan asboblar: 2 × 1 m, 512 px/m
function pegboardCanvas() {
  const w = 1024
  const h = 512
  const [c, g] = canvas(w, h)
  const r = rng(3)
  g.fillStyle = '#9d7b53'
  g.fillRect(0, 0, w, h)
  noise(g, w, h, r, [[8, 0.3], [40, 0.25], [160, 0.2]])
  grain(g, w, h, r, 0.25)
  const step = 0.0254 * 512
  g.fillStyle = 'rgba(32,22,12,0.85)'
  for (let y = step / 2; y < h; y += step) {
    for (let x = step / 2; x < w; x += step) {
      g.beginPath()
      g.arc(x, y, 2.4, 0, TAU)
      g.fill()
    }
  }

  g.save()
  g.shadowColor = 'rgba(0,0,0,0.5)'
  g.shadowBlur = 10
  g.shadowOffsetX = 6
  g.shadowOffsetY = 8

  // kalitlar (rojkovo-nakidnoy), kattadan kichikka
  for (let i = 0; i < 7; i++) {
    const L = 160 - i * 12
    const x = 70 + i * 38
    const y = 50
    const hw = L * 0.06
    const R = L * 0.13
    g.fillStyle = metal(g, x - hw, 0, x + hw, 0)
    rrect(g, x - hw, y + R, hw * 2, L - 2 * R, hw)
    g.strokeStyle = '#c4c8cd'
    g.lineWidth = R * 0.55
    g.beginPath()
    g.arc(x, y + R, R * 0.72, -Math.PI / 2 + 0.75, (3 * Math.PI) / 2 - 0.75)
    g.stroke()
    g.lineWidth = R * 0.5
    g.beginPath()
    g.arc(x, y + L - R, R * 0.6, 0, TAU)
    g.stroke()
  }

  // otvyortkalar
  ;['#c62828', '#f9a825', '#212121', '#1565c0', '#c62828', '#2e7d32'].forEach((col, i) => {
    const x = 385 + i * 34
    const y = 60
    const L = 125 + (i % 2) * 30
    g.fillStyle = col
    rrect(g, x - 8, y, 16, 54, 6)
    flat(g, () => {
      g.fillStyle = 'rgba(0,0,0,0.25)'
      for (let j = 0; j < 3; j++) g.fillRect(x - 5 + j * 4, y + 9, 2, 36)
    })
    g.fillStyle = metal(g, x - 3, 0, x + 3, 0)
    g.fillRect(x - 2.5, y + 54, 5, L - 54)
    g.fillRect(x - 3.5, y + L - 6, 7, 6)
  })

  // bolg'a
  {
    const x = 625
    const y = 48
    const wood = g.createLinearGradient(x - 8, 0, x + 8, 0)
    wood.addColorStop(0, '#8a5a2b')
    wood.addColorStop(0.5, '#c58d52')
    wood.addColorStop(1, '#7d5026')
    g.fillStyle = wood
    rrect(g, x - 8, y + 18, 16, 150, 6)
    g.fillStyle = metal(g, 0, y, 0, y + 24, true)
    rrect(g, x - 36, y, 72, 24, 4)
  }

  // qo'l arra (gorizontal)
  {
    const x = 690
    const y = 70
    g.fillStyle = metal(g, 0, y, 0, y + 72)
    g.beginPath()
    g.moveTo(x + 62, y)
    g.lineTo(x + 300, y + 18)
    g.lineTo(x + 300, y + 50)
    g.lineTo(x + 62, y + 72)
    g.closePath()
    g.fill()
    flat(g, () => {
      g.strokeStyle = 'rgba(70,75,80,0.8)'
      g.lineWidth = 2
      g.beginPath()
      for (let t = 0; t <= 1; t += 0.02) {
        const px = x + 62 + 238 * t
        const py = y + 72 - 22 * t
        g.lineTo(px, py + (Math.round(t * 50) % 2 ? 3 : 0))
      }
      g.stroke()
    })
    const wood = g.createLinearGradient(x, 0, x + 70, 0)
    wood.addColorStop(0, '#6d4422')
    wood.addColorStop(1, '#a86f3a')
    g.fillStyle = wood
    rrect(g, x, y - 8, 72, 88, 16)
    flat(g, () => {
      g.fillStyle = '#8f6d47'
      rrect(g, x + 18, y + 14, 34, 44, 10)
    })
  }

  // ombirlar
  for (const [x, y, grip] of [[700, 250, '#d32f2f'], [770, 262, '#1565c0']]) {
    g.save()
    g.translate(x, y)
    for (const s of [-1, 1]) {
      g.save()
      g.rotate(s * 0.13)
      g.fillStyle = metal(g, -5, 0, 5, 0)
      rrect(g, -5, 0, 10, 72, 4)
      g.fillStyle = grip
      rrect(g, -7, 70, 14, 92, 6)
      g.restore()
    }
    g.fillStyle = '#9aa0a6'
    g.beginPath()
    g.arc(0, 40, 9, 0, TAU)
    g.fill()
    g.restore()
  }

  // ruletka
  g.fillStyle = '#f2c230'
  rrect(g, 850, 270, 66, 66, 16)
  flat(g, () => {
    g.fillStyle = '#1d1d1d'
    g.beginPath()
    g.arc(883, 303, 11, 0, TAU)
    g.fill()
    g.fillStyle = '#c9cdd2'
    g.fillRect(910, 322, 14, 8)
  })

  // pastki qator: ikkita katta kalit (gorizontal) va kombinatsiyalangan ombir
  for (let i = 0; i < 2; i++) {
    const y = 380 + i * 52
    const x = 90
    const L = 300 - i * 50
    g.fillStyle = metal(g, 0, y - 9, 0, y + 9)
    rrect(g, x, y - 9, L, 18, 9)
    g.strokeStyle = '#c4c8cd'
    g.lineWidth = 14
    g.beginPath()
    g.arc(x + L, y, 17, Math.PI + 0.8, Math.PI - 0.8 + TAU)
    g.stroke()
  }
  g.restore()
  return c
}

// Asboblar shkafi old yuzi: qizil, tortmalar va kumushrang dastalar (0.68 × 1.0 m)
function chestCanvas() {
  const w = 272
  const h = 400
  const [c, g] = canvas(w, h)
  const base = g.createLinearGradient(0, 0, w, 0)
  base.addColorStop(0, '#a01d19')
  base.addColorStop(0.5, '#c42a24')
  base.addColorStop(1, '#9a1b17')
  g.fillStyle = base
  g.fillRect(0, 0, w, h)
  const rows = [0.08, 0.08, 0.1, 0.1, 0.13, 0.13, 0.22]
  let y = h * 0.04
  for (const f of rows) {
    const dh = f * h
    g.fillStyle = 'rgba(0,0,0,0.55)'
    g.fillRect(6, y, w - 12, 3)
    g.fillStyle = metal(g, 0, y + 9, 0, y + 19)
    rrect(g, w * 0.12, y + 9, w * 0.76, 10, 4)
    y += dh
  }
  g.fillStyle = 'rgba(0,0,0,0.55)'
  g.fillRect(6, y, w - 12, 3)
  g.fillStyle = '#1b1b1c'
  g.fillRect(0, y + 3, w, h - y - 3)
  return c
}

// Yumshoq dumaloq nur (shiftdagi yorug' dog'lar, darvoza ostidan tushgan yorug'lik uchun)
function glowCanvas() {
  const [c, g] = canvas(128, 128)
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(0.4, 'rgba(255,255,255,0.45)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  return c
}

function texture(c, { srgb = true, wrap = false } = {}) {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

// Tekislik, UV metrlarda (blok tekstura hamma devorda bir xil o'lchamda bo'ladi)
function wallGeo(w, h) {
  const geo = new THREE.PlaneGeometry(w, h)
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / BLOCK[0], (uv.getY(i) * h) / BLOCK[1])
  return geo
}

// Shina: ko'ndalang kesim profili aylantiriladi (yotgan holatda, o'qi tik)
function tyreGeo() {
  const pts = []
  const ri = 0.215
  const ro = 0.33
  const hw = 0.105
  const cr = 0.045
  pts.push(new THREE.Vector2(ri, -hw + 0.012))
  for (let i = 0; i <= 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2)
    pts.push(new THREE.Vector2(ro - cr + Math.cos(a) * cr, -hw + cr + Math.sin(a) * cr))
  }
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2)
    pts.push(new THREE.Vector2(ro - cr + Math.cos(a) * cr, hw - cr + Math.sin(a) * cr))
  }
  pts.push(new THREE.Vector2(ri, hw - 0.012))
  pts.push(new THREE.Vector2(ri, -hw + 0.012))
  return new THREE.LatheGeometry(pts, 40)
}

// ── Hamma tekstura, material va geometriya bir joyda (muhit almashganda tozalanadi) ──
function makeAssets({ w: W, d: D, h: H }) {
  const t = {
    floor: texture(concreteCanvas(W, D)),
    block: texture(blockCanvas(), { wrap: true }),
    shutter: texture(shutterCanvas()),
    peg: texture(pegboardCanvas()),
    chest: texture(chestCanvas()),
    glow: texture(glowCanvas()),
  }
  // pol g'adir-budurligi: o'sha rasm, lekin chiziqli (rang emas) — moy dog'lari yaltiroqroq
  t.floorR = t.floor.clone()
  t.floorR.colorSpace = THREE.NoColorSpace

  const std = (o) => new THREE.MeshStandardMaterial(o)
  const basic = (color, k, o = {}) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false, ...o })
  const m = {
    floor: std({ map: t.floor, roughnessMap: t.floorR, roughness: 1.25, metalness: 0 }),
    wall: std({ map: t.block, color: '#ebe6dc', roughness: 0.92 }),
    wallLow: std({ map: t.block, color: '#7c838b', roughness: 0.8 }),
    ceiling: std({ color: '#d6d2ca', roughness: 0.95 }),
    shutter: std({ map: t.shutter, color: '#f4f2ec', roughness: 0.48, metalness: 0.35 }),
    peg: std({ map: t.peg, roughness: 0.85 }),
    chestFront: std({ map: t.chest, roughness: 0.38, metalness: 0.25 }),
    steel: std({ color: '#7c8288', metalness: 0.85, roughness: 0.38 }),
    darkSteel: std({ color: '#2b2e33', metalness: 0.6, roughness: 0.5 }),
    galv: std({ color: '#a9adb1', metalness: 0.85, roughness: 0.45 }),
    blueSteel: std({ color: '#2d4f7c', metalness: 0.5, roughness: 0.45 }),
    whiteMetal: std({ color: '#e6e7e8', metalness: 0.2, roughness: 0.5 }),
    wood: std({ color: '#9b7448', roughness: 0.75 }),
    door: std({ color: '#7b5a3e', roughness: 0.6 }),
    doorPanel: std({ color: '#86654a', roughness: 0.6 }),
    trim: std({ color: '#efefec', roughness: 0.6 }),
    brass: std({ color: '#c9a24a', metalness: 1, roughness: 0.3 }),
    red: std({ color: '#b3201c', roughness: 0.38, metalness: 0.25 }),
    rubber: std({ color: '#19191a', roughness: 0.88 }),
    cardboard: std({ color: '#b48b5a', roughness: 0.95 }),
    cardboard2: std({ color: '#a07a4c', roughness: 0.95 }),
    tape: std({ color: '#c9a56e', roughness: 0.6 }),
    bluePlastic: std({ color: '#2c5d9e', roughness: 0.55 }),
    greyPlastic: std({ color: '#5d6166', roughness: 0.6 }),
    blackPlastic: std({ color: '#1d1e20', roughness: 0.55 }),
    yellow: std({ color: '#e0b322', roughness: 0.5 }),
    bucket: std({ color: '#e8e6e1', roughness: 0.6 }),
    green: std({ color: '#2f4a37', roughness: 0.6 }),
    hose: std({ color: '#3f8a3c', roughness: 0.6 }),
    orange: std({ color: '#e8731c', roughness: 0.6 }),
    alu: std({ color: '#b9bec4', metalness: 0.8, roughness: 0.35 }),
    tube: basic(TUBE, 3.2),
    tubeFlicker: basic(TUBE, 3.2), // bittasi vaqti-vaqti bilan "lip-lip" qiladi
    daylight: basic(DAYLIGHT, 1.7),
    pool: basic(TUBE, 0.22, { map: t.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    leak: basic('#fff1d8', 0.5, { map: t.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  }
  // shkaf: faqat old yuzi (−X, ichkariga qaragan) tortmali
  m.chest = [m.red, m.chestFront, m.red, m.red, m.red, m.red]

  const g = {
    floor: new THREE.PlaneGeometry(W, D),
    ceiling: wallGeo(W, D),
    wallX: wallGeo(D, H),
    wallZ: wallGeo(W, H),
    lowX: wallGeo(D, 1),
    lowZ: wallGeo(W, 1),
    tyre: tyreGeo(),
  }

  return {
    t,
    m,
    g,
    dispose() {
      for (const o of [...Object.values(t), ...Object.values(m), ...Object.values(g)]) o.dispose?.()
    },
  }
}

// ── Oddiy shakllar ───────────────────────────────────────────────────────────

function B({ s, p, r, m }) {
  return (
    <mesh position={p} rotation={r} material={m}>
      <boxGeometry args={s} />
    </mesh>
  )
}

function C({ r: rad, h, p, r2, rot, m, seg = 20 }) {
  return (
    <mesh position={p} rotation={rot} material={m}>
      <cylinderGeometry args={[r2 ?? rad, rad, h, seg]} />
    </mesh>
  )
}

// ── Xona: pol, shift, devorlar ───────────────────────────────────────────────

function Shell({ a, room }) {
  const { w: W, d: D, h: H } = room
  const { g, m } = a
  // devorlar ichkariga qaragan; [geometriya, pozitsiya, Y burilish]
  const walls = [
    [g.wallX, g.lowX, [-W / 2, 0, 0], Math.PI / 2],
    [g.wallX, g.lowX, [W / 2, 0, 0], -Math.PI / 2],
    [g.wallZ, g.lowZ, [0, 0, -D / 2], 0],
    [g.wallZ, g.lowZ, [0, 0, D / 2], Math.PI],
  ]
  return (
    <group>
      <mesh geometry={g.floor} material={m.floor} rotation-x={-Math.PI / 2} receiveShadow />
      <mesh geometry={g.ceiling} material={m.ceiling} rotation-x={Math.PI / 2} position-y={H} />
      {walls.map(([geo, low, [x, , z], ry], i) => {
        const n = [Math.sin(ry), Math.cos(ry)] // ichkariga qaragan normal (x, z)
        return (
          <group key={i}>
            <mesh geometry={geo} material={m.wall} position={[x, H / 2, z]} rotation-y={ry} />
            {/* pastki 1 m — to'qroq bo'yoq (garajlarda ko'p uchraydi) */}
            <mesh geometry={low} material={m.wallLow} position={[x + n[0] * 0.003, 0.5, z + n[1] * 0.003]} rotation-y={ry} />
          </group>
        )
      })}
    </group>
  )
}

// ── +X devor: ish stoli, asboblar taxtasi, shkaf, shinalar, supurgi ─────────────

function WorkWall({ a, W }) {
  const { m, g } = a
  const bx = W / 2 - 0.325
  const bz = 0.5
  return (
    <group>
      {/* ish stoli */}
      <B s={[0.65, 0.05, 2.2]} p={[bx, 0.895, bz]} m={m.wood} />
      {[[-0.27, -1.05], [0.27, -1.05], [-0.27, 1.05], [0.27, 1.05]].map(([dx, dz], i) => (
        <B key={i} s={[0.05, 0.87, 0.05]} p={[bx + dx, 0.435, bz + dz]} m={m.darkSteel} />
      ))}
      <B s={[0.6, 0.03, 2.1]} p={[bx, 0.2, bz]} m={m.wood} />
      <B s={[0.03, 0.09, 2.2]} p={[bx - 0.31, 0.83, bz]} m={m.darkSteel} />
      {/* tiski */}
      <group position={[bx - 0.2, 0.92, bz - 0.8]}>
        <B s={[0.16, 0.06, 0.22]} p={[0, 0.03, 0]} m={m.blueSteel} />
        <B s={[0.12, 0.1, 0.05]} p={[0, 0.11, -0.06]} m={m.blueSteel} />
        <B s={[0.12, 0.1, 0.05]} p={[0, 0.11, 0.05]} m={m.blueSteel} />
        <C r={0.012} h={0.26} p={[0, 0.1, 0.17]} rot={[Math.PI / 2, 0, 0]} m={m.steel} />
      </group>
      {/* stol ustida: asbob qutisi, moy bankalari, sprey */}
      <B s={[0.22, 0.2, 0.5]} p={[bx + 0.05, 1.02, bz + 0.62]} m={m.red} />
      <B s={[0.03, 0.03, 0.3]} p={[bx + 0.05, 1.135, bz + 0.62]} m={m.darkSteel} />
      <C r={0.055} h={0.2} p={[bx + 0.12, 1.02, bz - 0.22]} m={m.yellow} />
      <C r={0.045} h={0.16} p={[bx + 0.16, 1.0, bz - 0.08]} m={m.bluePlastic} />
      <C r={0.03} h={0.19} p={[bx - 0.05, 1.015, bz + 0.1]} m={m.red} />
      <C r={0.03} h={0.19} p={[bx + 0.01, 1.015, bz + 0.18]} m={m.blackPlastic} />
      {/* pastki tokchada */}
      <B s={[0.45, 0.22, 0.6]} p={[bx, 0.325, bz - 0.5]} m={m.greyPlastic} />
      <B s={[0.4, 0.25, 0.4]} p={[bx, 0.34, bz + 0.6]} m={m.cardboard} />
      {/* asboblar taxtasi va ramkasi */}
      <mesh position={[W / 2 - 0.015, 1.58, bz]} rotation-y={-Math.PI / 2} material={m.peg}>
        <planeGeometry args={[2, 1]} />
      </mesh>
      <B s={[0.03, 0.03, 2.06]} p={[W / 2 - 0.02, 2.095, bz]} m={m.wood} />
      <B s={[0.03, 0.03, 2.06]} p={[W / 2 - 0.02, 1.065, bz]} m={m.wood} />
      <B s={[0.03, 1.06, 0.03]} p={[W / 2 - 0.02, 1.58, bz - 1.015]} m={m.wood} />
      <B s={[0.03, 1.06, 0.03]} p={[W / 2 - 0.02, 1.58, bz + 1.015]} m={m.wood} />

      {/* g'ildirakli asboblar shkafi */}
      <group position={[W / 2 - 0.26, 0, 2.45]}>
        <mesh position={[0, 0.58, 0]} material={m.chest}>
          <boxGeometry args={[0.46, 1, 0.68]} />
        </mesh>
        <B s={[0.48, 0.025, 0.7]} p={[0, 1.092, 0]} m={m.rubber} />
        <C r={0.012} h={0.5} p={[-0.05, 0.98, 0.37]} rot={[0, 0, Math.PI / 2]} m={m.steel} />
        {[[-0.18, -0.28], [0.18, -0.28], [-0.18, 0.28], [0.18, 0.28]].map(([dx, dz], i) => (
          <C key={i} r={0.04} h={0.03} p={[dx, 0.04, dz]} rot={[Math.PI / 2, 0, 0]} m={m.rubber} />
        ))}
      </group>

      {/* qishki shinalar taxlami */}
      {[[-1.45, 4], [-2.22, 3]].map(([z, n]) =>
        Array.from({ length: n }, (_, i) => (
          <mesh
            key={`${z}-${i}`}
            geometry={g.tyre}
            material={m.rubber}
            position={[W / 2 - 0.42 + ((i * 7) % 3) * 0.012, 0.105 + i * 0.212, z + ((i * 5) % 3) * 0.01]}
          />
        )),
      )}

      {/* devorga suyangan supurgi */}
      <group position={[W / 2 - 0.3, 0, -3.3]} rotation-z={-0.18}>
        <C r={0.012} h={1.45} p={[0, 0.78, 0]} m={m.wood} />
        <B s={[0.07, 0.06, 0.34]} p={[0, 0.07, 0]} m={m.blackPlastic} />
        <B s={[0.05, 0.05, 0.32]} p={[0, 0.025, 0]} m={m.yellow} />
      </group>
    </group>
  )
}

// ── −Z devor (mashina oldi): metall javon, elektr shkafi ───────────────────────

function ShelfWall({ a, D, H }) {
  const { m } = a
  const ys = [0.1, 0.62, 1.14, 1.66]
  const top = (j, h) => ys[j] + 0.0125 + h / 2
  return (
    <group>
      <group position={[1.5, 0, -D / 2 + 0.25]}>
        {[-0.89, 0.89].flatMap((x) =>
          [-0.21, 0.21].map((z) => <B key={`${x}${z}`} s={[0.035, 1.9, 0.035]} p={[x, 0.95, z]} m={m.galv} />),
        )}
        {ys.map((y) => (
          <B key={y} s={[1.8, 0.025, 0.44]} p={[0, y, 0]} m={m.galv} />
        ))}
        {/* 1-tokcha: bo'yoq chelaklari, akkumulyator, kanistr */}
        <C r={0.15} h={0.22} p={[-0.62, top(0, 0.22), 0]} m={m.bucket} />
        <C r={0.15} h={0.22} p={[-0.28, top(0, 0.22), 0.02]} m={m.bucket} />
        <B s={[0.27, 0.2, 0.17]} p={[0.12, top(0, 0.2), 0]} m={m.blackPlastic} />
        <B s={[0.17, 0.3, 0.36]} p={[0.6, top(0, 0.3), 0]} m={m.red} />
        {/* 2-tokcha: plastik qutilar, moy kanistrlari */}
        <B s={[0.42, 0.26, 0.36]} p={[-0.6, top(1, 0.26), 0]} m={m.bluePlastic} />
        <B s={[0.38, 0.24, 0.36]} p={[-0.14, top(1, 0.24), 0]} m={m.greyPlastic} />
        {[0.28, 0.4, 0.52].map((x) => (
          <B key={x} s={[0.1, 0.26, 0.2]} p={[x, top(1, 0.26), 0]} m={m.yellow} />
        ))}
        <B s={[0.1, 0.26, 0.2]} p={[0.68, top(1, 0.26), 0]} m={m.blackPlastic} />
        {/* 3-tokcha: karton qutilar */}
        <B s={[0.5, 0.32, 0.38]} p={[-0.55, top(2, 0.32), 0]} m={m.cardboard} />
        <B s={[0.5, 0.012, 0.06]} p={[-0.55, top(2, 0.32) + 0.162, 0]} m={m.tape} />
        <B s={[0.36, 0.24, 0.32]} p={[-0.05, top(2, 0.24), 0]} m={m.cardboard2} />
        <B s={[0.4, 0.36, 0.4]} p={[0.5, top(2, 0.36), 0]} m={m.cardboard} />
        {/* 4-tokcha: katta quti, spreylar, shlang */}
        <B s={[0.6, 0.38, 0.42]} p={[-0.5, top(3, 0.38), 0]} m={m.cardboard2} />
        {[m.red, m.bluePlastic, m.yellow, m.blackPlastic, m.whiteMetal].map((mat, i) => (
          <C key={i} r={0.03} h={0.19} p={[0.08 + i * 0.075, top(3, 0.19), -0.05 + (i % 2) * 0.08]} m={mat} />
        ))}
        <mesh position={[0.68, top(3, 0.06), 0]} rotation-x={Math.PI / 2} material={m.hose}>
          <torusGeometry args={[0.14, 0.03, 10, 28]} />
        </mesh>
      </group>
      {/* elektr shkafi va trubka */}
      <B s={[0.4, 0.5, 0.1]} p={[-1.4, 1.75, -D / 2 + 0.05]} m={m.whiteMetal} />
      <B s={[0.36, 0.012, 0.012]} p={[-1.4, 1.62, -D / 2 + 0.105]} m={m.darkSteel} />
      <C r={0.013} h={H - 2} p={[-1.4, (H + 2) / 2, -D / 2 + 0.04]} m={m.galv} />
    </group>
  )
}

// ── −X devor: deraza, uyga kirish eshigi, o't o'chirgich, uzaytirgich ───────────

function HouseWall({ a, W }) {
  const { m } = a
  const x = -W / 2
  return (
    <group>
      {/* deraza — tashqaridan kunduzgi yorug'lik */}
      <group position={[x + 0.02, 1.65, -1.2]} rotation-y={Math.PI / 2}>
        <mesh material={m.daylight}>
          <planeGeometry args={[1.16, 0.86]} />
        </mesh>
        <B s={[1.26, 0.06, 0.06]} p={[0, 0.46, 0.02]} m={m.trim} />
        <B s={[1.26, 0.06, 0.06]} p={[0, -0.46, 0.02]} m={m.trim} />
        <B s={[0.06, 0.98, 0.06]} p={[-0.6, 0, 0.02]} m={m.trim} />
        <B s={[0.06, 0.98, 0.06]} p={[0.6, 0, 0.02]} m={m.trim} />
        <B s={[0.04, 0.86, 0.04]} p={[0, 0, 0.02]} m={m.trim} />
        <B s={[1.32, 0.04, 0.16]} p={[0, -0.5, 0.07]} m={m.trim} />
      </group>

      {/* uyga kirish eshigi, oldida beton zinapoya */}
      <B s={[0.36, 0.18, 1.15]} p={[x + 0.18, 0.09, 2.6]} m={m.wallLow} />
      <group position={[x + 0.02, 0.18, 2.6]} rotation-y={Math.PI / 2}>
        <B s={[0.86, 2.02, 0.04]} p={[0, 1.01, 0.01]} m={m.door} />
        <B s={[0.62, 0.72, 0.012]} p={[0, 0.5, 0.036]} m={m.doorPanel} />
        <B s={[0.62, 0.72, 0.012]} p={[0, 1.46, 0.036]} m={m.doorPanel} />
        <B s={[0.07, 2.1, 0.06]} p={[-0.465, 1.05, 0.02]} m={m.trim} />
        <B s={[0.07, 2.1, 0.06]} p={[0.465, 1.05, 0.02]} m={m.trim} />
        <B s={[1.0, 0.07, 0.06]} p={[0, 2.085, 0.02]} m={m.trim} />
        <mesh position={[0.34, 1.0, 0.065]} material={m.brass}>
          <sphereGeometry args={[0.028, 16, 12]} />
        </mesh>
      </group>
      {/* chiroq o'chirgichi */}
      <B s={[0.02, 0.09, 0.09]} p={[x + 0.01, 1.25, 1.95]} m={m.trim} />

      {/* o't o'chirgich */}
      <group position={[x + 0.1, 0.7, 1.55]}>
        <C r={0.075} h={0.42} p={[0, 0.21, 0]} m={m.red} />
        <C r={0.03} h={0.06} p={[0, 0.45, 0]} m={m.darkSteel} />
        <B s={[0.03, 0.12, 0.012]} p={[0, 0.5, 0.03]} m={m.darkSteel} />
        <C r={0.01} h={0.3} p={[0.03, 0.3, 0.075]} rot={[0, 0, 0.1]} m={m.blackPlastic} />
      </group>

      {/* uzaytirgich g'altagi va bog' shlangi */}
      <mesh position={[x + 0.07, 1.55, -3.0]} rotation-y={Math.PI / 2} material={m.orange}>
        <torusGeometry args={[0.15, 0.045, 10, 28]} />
      </mesh>
      <mesh position={[x + 0.05, 1.35, -2.35]} rotation-y={Math.PI / 2} material={m.hose}>
        <torusGeometry args={[0.2, 0.028, 10, 32]} />
      </mesh>
      <C r={0.01} h={0.12} p={[x + 0.06, 1.72, -3.0]} rot={[0, 0, Math.PI / 2]} m={m.steel} />
      <C r={0.01} h={0.12} p={[x + 0.06, 1.57, -2.35]} rot={[0, 0, Math.PI / 2]} m={m.steel} />
    </group>
  )
}

// ── +Z devor (mashina orqasi): rolstavni darvoza, narvon, axlat qutisi ─────────

function DoorWall({ a, W, D }) {
  const { m } = a
  const z = D / 2
  return (
    <group>
      <mesh position={[0, 1.19, z - 0.045]} rotation-y={Math.PI} material={m.shutter}>
        <planeGeometry args={[4.9, 2.38]} />
      </mesh>
      {/* yo'naltiruvchi relslar, pastki planka, tepadagi o'ram qutisi */}
      <B s={[0.07, 2.42, 0.09]} p={[-2.485, 1.21, z - 0.045]} m={m.galv} />
      <B s={[0.07, 2.42, 0.09]} p={[2.485, 1.21, z - 0.045]} m={m.galv} />
      <B s={[4.92, 0.07, 0.06]} p={[0, 0.035, z - 0.05]} m={m.steel} />
      <B s={[0.16, 0.03, 0.03]} p={[-0.6, 0.11, z - 0.075]} m={m.darkSteel} />
      <B s={[0.16, 0.03, 0.03]} p={[0.6, 0.11, z - 0.075]} m={m.darkSteel} />
      <B s={[5.1, 0.36, 0.34]} p={[0, 2.55, z - 0.17]} m={m.whiteMetal} />
      {/* darvoza ostidan sizgan kunduzgi yorug'lik */}
      <mesh position={[0, 0.004, z - 0.05]} rotation-x={-Math.PI / 2} material={m.leak}>
        <planeGeometry args={[5.4, 0.8]} />
      </mesh>

      {/* devorga suyangan alyumin narvon */}
      <group position={[-3.4, 0, z - 0.55]} rotation-x={0.21}>
        <B s={[0.03, 2.5, 0.07]} p={[-0.21, 1.25, 0]} m={m.alu} />
        <B s={[0.03, 2.5, 0.07]} p={[0.21, 1.25, 0]} m={m.alu} />
        {Array.from({ length: 8 }, (_, i) => (
          <B key={i} s={[0.42, 0.03, 0.04]} p={[0, 0.25 + i * 0.28, 0]} m={m.alu} />
        ))}
      </group>

      {/* g'ildirakli axlat qutisi */}
      <group position={[3.55, 0, z - 0.42]}>
        <B s={[0.58, 0.92, 0.68]} p={[0, 0.5, 0]} m={m.green} />
        <B s={[0.62, 0.05, 0.74]} p={[0, 0.985, 0]} m={m.green} />
        <C r={0.08} h={0.05} p={[-0.27, 0.08, 0.28]} rot={[0, 0, Math.PI / 2]} m={m.rubber} />
        <C r={0.08} h={0.05} p={[0.27, 0.08, 0.28]} rot={[0, 0, Math.PI / 2]} m={m.rubber} />
      </group>
    </group>
  )
}

// ── Shift: lyuminestsent chiroqlar, ular atrofidagi yorug' dog'lar, elektr trubkalari ──

function CeilingLights({ a, W, H }) {
  const { m } = a
  const next = useRef(6 + Math.random() * 8)
  const start = useRef(-10)
  const base = useMemo(() => m.tubeFlicker.color.clone(), [m])

  // Eski lampa: har 10–25 soniyada bir lahza "lip-lip" qiladi
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (t > next.current) {
      start.current = t
      next.current = t + 10 + Math.random() * 15
    }
    const dt = t - start.current
    let k = 1
    if (dt < 0.9) {
      const step = Math.floor(dt * 22)
      k = (step * 2654435761) % 7 < 3 ? 0.12 : 1
    }
    m.tubeFlicker.color.copy(base).multiplyScalar(k)
  })

  return (
    <group>
      {FIXTURES.map(([x, z], i) => (
        <group key={i} position={[x, H, z]}>
          <B s={[0.2, 0.07, 1.3]} p={[0, -0.33, 0]} m={m.whiteMetal} />
          {[-0.05, 0.05].map((dx) => (
            <C key={dx} r={0.016} h={1.22} p={[dx, -0.385, 0]} rot={[Math.PI / 2, 0, 0]} m={i === 3 ? m.tubeFlicker : m.tube} seg={12} />
          ))}
          {[-0.5, 0.5].map((dz) => (
            <C key={dz} r={0.004} h={0.3} p={[0, -0.15, dz]} m={m.steel} seg={6} />
          ))}
          <mesh position-y={-0.004} rotation-x={Math.PI / 2} material={m.pool}>
            <planeGeometry args={[2.2, 3.2]} />
          </mesh>
        </group>
      ))}
      {[-1.5, 1.5].map((z) => (
        <C key={z} r={0.012} h={W / 2 + 1.35} p={[(-W / 2 + 1.35) / 2, H - 0.015, z]} rot={[0, 0, Math.PI / 2]} m={m.galv} seg={8} />
      ))}
    </group>
  )
}

// ── Environment (kuzovdagi aks) uchun xona yorug'liklari ──────────────────────
// Kamera garaj ichida: aksda chiroqlar, devorlar, deraza va darvoza ko'rinadi
export function RoomLights({ room }) {
  const { w: W, d: D, h: H } = room
  const wall = '#e9e3d6'
  return (
    <>
      {FIXTURES.map(([x, z], i) => (
        <Lightformer key={i} intensity={14} color={TUBE} rotation-x={Math.PI / 2} position={[x, H - 0.38, z]} scale={[0.14, 1.25, 1]} />
      ))}
      <Lightformer intensity={0.45} color={wall} rotation-y={Math.PI / 2} position={[-W / 2, H / 2, 0]} scale={[D, H, 1]} />
      <Lightformer intensity={0.45} color={wall} rotation-y={-Math.PI / 2} position={[W / 2, H / 2, 0]} scale={[D, H, 1]} />
      <Lightformer intensity={0.4} color={wall} position={[0, H / 2, -D / 2]} scale={[W, H, 1]} />
      <Lightformer intensity={0.55} color="#e4e2dc" rotation-y={Math.PI} position={[0, H / 2, D / 2]} scale={[W, H, 1]} />
      <Lightformer intensity={0.4} color="#dcd8d0" rotation-x={Math.PI / 2} position={[0, H, 0]} scale={[W, D, 1]} />
      <Lightformer intensity={0.18} color="#8f8b84" rotation-x={-Math.PI / 2} position={[0, -0.5, 0]} scale={[W * 2, D * 2, 1]} />
      <Lightformer intensity={3} color={DAYLIGHT} rotation-y={Math.PI / 2} position={[-W / 2 + 0.05, 1.65, -1.2]} scale={[1.2, 0.9, 1]} />
    </>
  )
}

// ── Butun garaj ──────────────────────────────────────────────────────────────

export function HomeGarage({ room }) {
  const a = useMemo(() => makeAssets(room), [room])
  useEffect(() => () => a.dispose(), [a])
  const { w: W, d: D, h: H } = room
  const px = useRef()
  const nx = useRef()
  const pz = useRef()
  const nz = useRef()
  const top = useRef()

  // Kamera devorga juda yaqin yoki undan tashqarida bo'lsa — o'sha devordagi buyumlar yashiriladi
  useFrame(({ camera }) => {
    const p = camera.position
    px.current.visible = p.x < W / 2 - 0.75
    nx.current.visible = p.x > -W / 2 + 0.35
    pz.current.visible = p.z < D / 2 - 0.65
    nz.current.visible = p.z > -D / 2 + 0.5
    top.current.visible = p.y < H - 0.4
  })

  return (
    <group>
      <Shell a={a} room={room} />
      <group ref={px}>
        <WorkWall a={a} W={W} />
      </group>
      <group ref={nx}>
        <HouseWall a={a} W={W} />
      </group>
      <group ref={pz}>
        <DoorWall a={a} W={W} D={D} />
      </group>
      <group ref={nz}>
        <ShelfWall a={a} D={D} H={H} />
      </group>
      <group ref={top}>
        <CeilingLights a={a} W={W} H={H} />
      </group>
      <FloorJack a={a} />
    </group>
  )
}

// Polda turgan domkrat (ish stoli va shkaf yonida)
function FloorJack({ a }) {
  const { m } = a
  return (
    <group position={[2.75, 0, 3.4]} rotation-y={0.5}>
      <B s={[0.28, 0.12, 0.62]} p={[0, 0.1, 0]} m={m.red} />
      <B s={[0.18, 0.05, 0.4]} p={[0, 0.185, -0.12]} m={m.red} />
      <C r={0.06} h={0.03} p={[0, 0.22, -0.3]} m={m.darkSteel} />
      {[[-0.15, -0.25], [0.15, -0.25], [-0.15, 0.25], [0.15, 0.25]].map(([dx, dz], i) => (
        <C key={i} r={0.045} h={0.03} p={[dx, 0.045, dz]} rot={[0, 0, Math.PI / 2]} m={m.darkSteel} />
      ))}
      <C r={0.014} h={1.05} p={[0, 0.45, 0.72]} rot={[0.9, 0, 0]} m={m.darkSteel} />
    </group>
  )
}
