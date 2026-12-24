import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Lightformer, MeshReflectorMaterial } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { grain, rng, stains, street, texture } from './NightStreet'

// ─────────────────────────────────────────────────────────────────────────────
//  "Tashkent City": savdo markazi oldidagi tungi maydon. Orqada yoritilgan bino va minora, yonlarda ikkita
//  ustaxona (chapda oq, o'ngda binafsha chiroqlar), o'rtada LED halqali aylanma platforma, pol — ho'l granit.
//  Hammasi kodda chiziladi. Fon "Tungi ko'cha" kabi kamera bilan buriladi (StreetYaw): asosiy tomoni −Z.
//
//  Yorug'lik uch qatlam: devordagi nur dog'lari teksturada, buyumlar va yerniki vertex rangida (LAMPS),
//  kuzovdagi akslar MallLights da. Rangi 1 dan yuqori yuzalar Bloom bilan nurlanadi.
// ─────────────────────────────────────────────────────────────────────────────

const TAU = Math.PI * 2
const WARM = '#ffc98a'
const BLUE = '#2f6bff'
const VIOLET = '#a535ff'

const mtx = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)
// Har birida: x — devor bo'ylab, y — yuqoriga, z — devordan tashqariga
const LEFT = { pos: [-18.25, 0, -1.33], ry: 0.773, len: 16 } // uzoq uchi x = 16 da
const RIGHT = { pos: [7.2, 0, -12], ry: -0.7, len: 16 } // uzoq uchi x = 0 da
const MALL = { pos: [1, 0, -47], ry: -0.2 }
for (const w of [LEFT, RIGHT, MALL]) w.m = mtx(...w.pos, w.ry)
const at = (w, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(w.m)

const WALL_H = 3.7
const L_LAMPS = Array.from({ length: 9 }, (_, i) => 14 - i * 1.6)
const R_LAMPS = [2.1, 4.3, 6.5, 8.7, 10.9]
const L_TUBE = 15.35
const R_TUBE = 0.6

// ── Teksturalar ──────────────────────────────────────────────────────────────
const lin = (g, x0, y0, x1, y1, stops) => {
  const gr = g.createLinearGradient(x0, y0, x1, y1)
  stops.forEach(([o, c]) => gr.addColorStop(o, c))
  return gr
}
const glow = (g, x, y, R, col, a, sy = 1) => {
  g.save()
  g.translate(x, y)
  g.scale(1, sy)
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, R)
  gr.addColorStop(0, `rgba(${col},${a})`)
  gr.addColorStop(0.35, `rgba(${col},${a * 0.45})`)
  gr.addColorStop(1, `rgba(${col},0)`)
  g.fillStyle = gr
  g.fillRect(-R, -R, R * 2, R * 2)
  g.restore()
}

// Birinchi qavat vitrinalari (16 × 3.6 m)
const shops = () =>
  texture(2048, 460, (g, w, h) => {
    const r = rng(3)
    const n = 8
    const c = w / n
    for (let i = 0; i < n; i++) {
      const x = i * c
      g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#ffdca4'], [0.35, '#e0a05a'], [0.8, '#a8672f'], [1, '#6a3c1c']])
      g.fillRect(x, 0, c, h)
      // ichkari: javonlar va orqa devor
      for (let k = 0; k < 7; k++) {
        const [bx, bw, bh] = [x + r() * c, 18 + r() * 50, h * (0.2 + r() * 0.4)]
        g.fillStyle = r() > 0.45 ? `rgba(70,34,14,${0.25 + r() * 0.4})` : `rgba(255,236,200,${0.2 + r() * 0.4})`
        g.fillRect(bx, h * 0.92 - bh, bw, bh)
      }
      for (let k = 0; k < 5; k++) glow(g, x + (k + 0.5) * (c / 5), h * 0.12, 40, '255,246,220', 0.95, 0.6)
      // odamlar
      for (let k = 0; k < 2; k++) {
        const [px, ph] = [x + 20 + r() * (c - 40), h * (0.4 + r() * 0.06)]
        g.fillStyle = 'rgba(28,16,12,0.8)'
        g.beginPath()
        g.ellipse(px, h * 0.96 - ph, 9, 12, 0, 0, TAU)
        g.ellipse(px, h * 0.96 - ph * 0.62, 17, ph * 0.3, 0, 0, TAU)
        g.fill()
        g.fillRect(px - 11, h * 0.96 - ph * 0.45, 9, ph * 0.45)
        g.fillRect(px + 2, h * 0.96 - ph * 0.45, 9, ph * 0.45)
      }
    }
    // romlar
    g.fillStyle = '#17120f'
    for (let i = 0; i <= n * 3; i++) g.fillRect((i * c) / 3 - (i % 3 ? 2 : 7), 0, i % 3 ? 4 : 14, h)
    g.fillRect(0, h * 0.24, w, 6)
    g.fillRect(0, 0, w, 12)
    g.fillRect(0, h - 14, w, 14)
  }, true)

// Travertin devor va yoritilgan uchburchaklar (28 × 7.6 m)
const triangles = () =>
  texture(2048, 556, (g, w, h) => {
    const r = rng(7)
    g.fillStyle = '#a89c8c'
    g.fillRect(0, 0, w, h)
    const s = 46
    const th = 40
    for (let y = 0; y * th < h; y++)
      for (let x = -1; x * s < w; x++) {
        const px = x * s + (y % 2 ? s / 2 : 0)
        const py = y * th
        for (const up of [0, 1]) {
          g.beginPath()
          if (up) (g.moveTo(px, py + th), g.lineTo(px + s, py + th), g.lineTo(px + s / 2, py))
          else (g.moveTo(px + s / 2, py), g.lineTo(px + s * 1.5, py), g.lineTo(px + s, py + th))
          g.closePath()
          const near = Math.sin(px * 0.011 + 1) * Math.cos(py * 0.012 + px * 0.004) > -0.15
          const k = r()
          g.fillStyle = near && k < 0.2 ? '#fff0d2' : near && k < 0.38 ? '#4f4238' : `rgba(${k > 0.7 ? '255,236,205' : '60,46,36'},${r() * 0.12})`
          g.fill()
          g.strokeStyle = 'rgba(50,38,30,0.3)'
          g.lineWidth = 1
          g.stroke()
        }
      }
    // pastdan va tepadan yuvuvchi nur
    g.globalCompositeOperation = 'multiply'
    g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#d6cbbb'], [0.45, '#9a9188'], [1, '#ffeed6']])
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 14; i++) glow(g, ((i + 0.5) * w) / 14, h, 130, '255,200,135', 0.3, 1.9)
    g.globalCompositeOperation = 'source-over'
    grain(g, w, h, 9000, 8, 0.06, 2)
  })

// O'ng qanot: vertikal plitalar va qiya nur tirqishlari (30 × 12 m)
const wedges = () =>
  texture(2048, 820, (g, w, h) => {
    const r = rng(13)
    const n = 44
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 4; k++) {
        const v = 0.86 + r() * 0.2
        g.fillStyle = `rgb(${168 * v},${155 * v},${140 * v})`
        g.fillRect((i * w) / n, (k * h) / 4, w / n - 2, h / 4 - 2)
      }
    g.globalCompositeOperation = 'multiply'
    g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#ddd0c0'], [0.5, '#a79c92'], [1, '#f0d6b4']])
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 16; i++) {
      const [x, y, H, lean] = [((i + 0.2 + r() * 0.6) * w) / 16, h * (0.06 + r() * 0.5), h * (0.18 + r() * 0.22), (r() - 0.35) * 60]
      glow(g, x, y + H * 0.7, H * 0.7, '255,190,115', 0.5)
      g.fillStyle = lin(g, 0, y, 0, y + H, [[0, 'rgba(255,205,140,0.25)'], [1, '#fff3da']])
      g.beginPath()
      g.moveTo(x + lean, y)
      g.lineTo(x + 20, y + H)
      g.lineTo(x - 16, y + H * 0.94)
      g.fill()
    }
    for (let i = 0; i < 12; i++) glow(g, ((i + 0.5) * w) / 12, h, 150, '255,185,105', 0.4, 1.6)
    g.globalCompositeOperation = 'source-over'
    grain(g, w, h, 9000, 14, 0.06, 2)
  })

// Ko'k media-fasad (21 × 4.4 m)
const media = () =>
  texture(2048, 430, (g, w, h) => {
    g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#3b4dff'], [0.2, '#2333c4'], [0.7, '#141f6e'], [1, '#2a2350']])
    g.fillRect(0, 0, w, h)
    const r = rng(19)
    for (let x = 0; x < 42; x++)
      for (let y = 0; y < 9; y++) {
        g.fillStyle = `rgba(${r() > 0.5 ? '120,150,255' : '0,0,20'},${r() * 0.24})`
        g.fillRect((x * w) / 42, (y * h) / 9, w / 42, h / 9)
      }
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 21; i++) glow(g, ((i + 0.5) * w) / 21, h, 70, '255,170,90', 0.5, 1.1)
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(150,180,255,${r() * 0.55})`
      g.fillRect(r() * w, r() ** 2 * h * 0.8, 2, 2)
    }
    g.globalCompositeOperation = 'source-over'
    g.fillStyle = 'rgba(6,8,26,0.75)'
    for (let x = 0; x <= 42; x++) g.fillRect((x * w) / 42 - 1.5, 0, 3, h)
    for (let y = 0; y <= 9; y++) g.fillRect(0, (y * h) / 9 - 1, w, 2)
  })

// Yozuv va favvora-daraxt belgisi (additive: qora joy ko'rinmaydi)
const mallSign = () =>
  texture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = g.fillStyle = '#fff'
    g.shadowColor = '#4f86ff'
    g.lineCap = 'round'
    g.lineWidth = 30
    for (const pass of [40, 12]) {
      g.shadowBlur = pass
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(w / 2 + s * 24, 560)
        g.lineTo(w / 2 + s * 24, 250)
        g.bezierCurveTo(w / 2 + s * 28, 80, w / 2 + s * 190, 60, w / 2 + s * 205, 190)
        g.stroke()
        g.beginPath()
        g.moveTo(w / 2 + s * 60, 190)
        g.quadraticCurveTo(w / 2 + s * 110, 130, w / 2 + s * 140, 215)
        g.stroke()
      }
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = '700 150px "Segoe UI", Arial, sans-serif'
      g.fillText('TASHKENT', w / 2, 700, 900)
      g.fillText('CITY MALL', w / 2, 870, 900)
    }
  })

// Rangli mural
const mural = () =>
  texture(512, 900, (g, w, h) => {
    const r = rng(29)
    const cols = ['#e2562c', '#f0a531', '#2a62c9', '#7a2fa8', '#e9dcc4', '#1b2350', '#c72f58', '#29a3a8', '#3a1c4c']
    g.fillStyle = '#2a1f4a'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 230; i++) {
      const [x, y, s, a] = [r() * w, r() * h, 24 + r() * 90, r() * TAU]
      g.fillStyle = cols[(r() * cols.length) | 0]
      g.globalAlpha = 0.55 + r() * 0.45
      g.beginPath()
      for (let k = 0; k < 3 + (i % 2); k++) {
        const b = a + (k * TAU) / (3 + (i % 2)) + r() * 0.5
        g.lineTo(x + Math.cos(b) * s * 0.7, y + Math.sin(b) * s * 1.3)
      }
      g.fill()
    }
    g.globalAlpha = 1
    g.globalCompositeOperation = 'multiply'
    g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#ffffff'], [0.6, '#a8a0b0'], [1, '#d8c0b0']])
    g.fillRect(0, 0, w, h)
  })

// Yoritilgan shisha qovurg'alar (tom ustida): oq-kulrang, rangi materialdan
const fins = () =>
  texture(1024, 160, (g, w, h) => {
    g.fillStyle = '#1c2226'
    g.fillRect(0, 0, w, h)
    const n = 32
    for (let i = 0; i < n; i++) {
      const x = (i * w) / n
      g.fillStyle = lin(g, x, 0, x + w / n, 0, [[0, '#fff'], [0.16, '#b5bcc0'], [0.3, '#5d666b'], [1, '#30383d']])
      g.fillRect(x, 0, w / n - 3, h)
    }
    g.globalCompositeOperation = 'multiply'
    g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#8a8a8a'], [1, '#ffffff']])
    g.fillRect(0, 0, w, h)
  }, true)

// Ochiq ayvon va yuqori qavat: iliq shift, chiroqlar, ustunlar
const terrace = () =>
  texture(2048, 300, (g, w, h) => {
    const r = rng(37)
    g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#d99a58'], [0.3, '#b06f35'], [0.32, '#8a5327'], [1, '#54301a']])
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 40; i++) glow(g, ((i + 0.5) * w) / 40, h * (i % 2 ? 0.1 : 0.2), 34, '255,240,205', 1, 0.45)
    for (let i = 0; i < 60; i++) {
      g.fillStyle = r() > 0.5 ? `rgba(255,205,140,${0.2 + r() * 0.5})` : `rgba(30,16,10,${0.2 + r() * 0.4})`
      const bh = h * (0.15 + r() * 0.35)
      g.fillRect(r() * w, h - bh, 12 + r() * 46, bh)
    }
    for (let i = 0; i < 46; i++) {
      g.fillStyle = `rgba(${30 + r() * 30},${46 + r() * 34},22,0.9)`
      g.beginPath()
      g.ellipse(r() * w, h - r() * 22, 18 + r() * 26, 16 + r() * 30, 0, 0, TAU)
      g.fill()
    }
    g.fillStyle = 'rgba(24,16,12,0.85)'
    for (let i = 0; i <= 20; i++) g.fillRect((i * w) / 20 - 3, 0, 6, h)
  })

// Minora: derazalar va ko'k LED chiziqlar
const tower = () =>
  texture(1024, 2048, (g, w, h) => {
    const r = rng(43)
    g.fillStyle = '#0b1630'
    g.fillRect(0, 0, w, h)
    const [nx, ny] = [26, 52]
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const k = r()
        g.fillStyle = k < 0.34 ? `rgba(255,${200 + r() * 40},${130 + r() * 60},${0.45 + r() * 0.55})` : `rgba(60,110,200,${0.1 + r() * 0.25})`
        g.fillRect((x * w) / nx + 5, (y * h) / ny + 9, w / nx - 10, h / ny - 16)
      }
      g.fillStyle = `rgba(50,120,255,${0.45 + r() * 0.5})`
      g.fillRect(0, (y * h) / ny, w, 4)
    }
    g.fillStyle = '#4f9bff'
    for (const x of [0, 0.31, 0.62, 0.985]) g.fillRect(x * w, 0, 14, h)
  })

// Osmon va uzoqdagi shahar: silindr bo'ylab ikki marta takrorlanadi
const sky = () =>
  texture(4096, 1024, (g, w, h) => {
    g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#040714'], [0.5, '#0a1230'], [0.85, '#1b2750'], [1, '#2c3155']])
    g.fillRect(0, 0, w, h)
    const r = rng(47)
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(210,225,255,${r() * 0.6})`
      g.fillRect(r() * w, r() * h * 0.6, 2, 2)
    }
    for (let i = 0; i < 130; i++) {
      const [x, y, R] = [r() * w, h * (0.15 + r() * 0.6), 60 + r() * 260]
      for (const o of [-w, 0, w]) glow(g, x + o, y, R, r() > 0.5 ? '70,86,140' : '30,40,80', 0.13, 0.16)
    }
    for (let i = 0; i < 110; i++) {
      const [x, W, H] = [(i / 110) * w, 24 + r() * 46, h * (0.03 + r() ** 2.4 * 0.17)]
      const y0 = h * 0.97 - H
      g.fillStyle = `rgb(${12 + r() * 10},${17 + r() * 12},${36 + r() * 16})`
      g.fillRect(x, y0, W, h)
      for (let y = y0 + 4; y < h * 0.96; y += 7)
        for (let xx = x + 3; xx < x + W - 4; xx += 6)
          if (r() < 0.3) {
            g.fillStyle = r() < 0.7 ? `rgba(255,206,140,${0.25 + r() * 0.6})` : `rgba(130,175,255,${0.25 + r() * 0.6})`
            g.fillRect(xx, y, 3, 3)
          }
    }
  }, true)

// Chap ustaxona devori: qora metall panellar, har chiroq ostida nur dog'i
const leftWall = () =>
  texture(3072, 710, (g, w, h) => {
    const m = w / LEFT.len
    const r = rng(53)
    g.fillStyle = '#4c4e55'
    g.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += 12) {
      g.fillStyle = x % 24 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.03)'
      g.fillRect(x, 0, 5, h)
    }
    for (let i = 0; i < 16; i++)
      for (let k = 0; k < 4; k++) {
        g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.08})`
        g.fillRect(i * m, (k * h) / 4, m, h / 4)
        g.strokeStyle = 'rgba(0,0,0,0.6)'
        g.lineWidth = 3
        g.strokeRect(i * m, (k * h) / 4, m, h / 4)
      }
    stains(g, w, 10, 54, '8,8,12', 0.3)
    grain(g, w, h, 16000, 55, 0.12)
    g.globalCompositeOperation = 'multiply'
    g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#d0d0d4'], [0.6, '#85868f'], [1, '#4c4e5a']])
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'lighter'
    for (const x of L_LAMPS) {
      glow(g, x * m, h * 0.04, m * 0.75, '255,228,196', 0.62, 1.5)
      glow(g, x * m, h * 0.08, m * 1.25, '220,190,160', 0.3, 2.3)
    }
    g.globalCompositeOperation = 'color-dodge'
    glow(g, L_TUBE * m, h * 0.5, m * 2.2, '40,100,255', 0.75, 1.3)
    g.globalCompositeOperation = 'source-over'
  })

// O'ng ustaxona: rolstavni, tepadan binafsha nur
const rightWall = () =>
  texture(3072, 710, (g, w, h) => {
    const m = w / RIGHT.len
    g.fillStyle = '#3a3a44'
    g.fillRect(0, 0, w, h)
    for (const x0 of [1.3, 8.3]) {
      const [x, W, top] = [x0 * m, 6 * m, h * 0.14]
      const n = 24
      for (let i = 0; i < n; i++) {
        const y = top + (i * (h - top)) / n
        const s = (h - top) / n
        g.fillStyle = lin(g, 0, y, 0, y + s, [[0, '#8a8a96'], [0.3, '#5c5c68'], [0.8, '#33333d'], [1, '#0c0c10']])
        g.fillRect(x, y, W, s + 1)
      }
      g.fillStyle = '#17171c'
      g.fillRect(x - 16, top - 14, W + 32, 16)
      g.fillRect(x - 16, top, 16, h)
      g.fillRect(x + W, top, 16, h)
      g.fillRect(x + W / 2 - 40, h - 34, 80, 10)
    }
    stains(g, w, 8, 57, '8,6,14', 0.3)
    grain(g, w, h, 14000, 58, 0.1)
    g.globalCompositeOperation = 'multiply'
    g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#d0b8e8'], [0.5, '#76688c'], [1, '#40405a']])
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'color-dodge'
    for (const x of R_LAMPS) glow(g, x * m, 0, m * 1.9, '165,60,255', 0.85, 1.3)
    glow(g, R_TUBE * m, h * 0.5, m * 1.9, '40,100,255', 0.75, 1.3)
    g.globalCompositeOperation = 'source-over'
  })

// Asboblar shkafi (old tomoni)
const chest = () =>
  texture(256, 320, (g, w, h) => {
    g.fillStyle = '#b3131c'
    g.fillRect(0, 0, w, h)
    const rows = [0.04, 0.17, 0.3, 0.43, 0.58, 0.76, 0.96]
    for (let i = 0; i < 6; i++) {
      const [y, H] = [rows[i] * h, (rows[i + 1] - rows[i]) * h - 5]
      g.fillStyle = lin(g, 0, y, 0, y + H, [[0, '#e8303a'], [0.2, '#c21a24'], [1, '#7c0c12']])
      g.fillRect(12, y, w - 24, H)
      g.fillStyle = '#d9dbe0'
      g.fillRect(40, y + 8, w - 80, 7)
      g.fillStyle = 'rgba(0,0,0,0.5)'
      g.fillRect(40, y + 15, w - 80, 4)
    }
  })

// Archa: pastdan iliq yoritilgan
const conifer = () =>
  texture(256, 512, (g, w, h) => {
    const r = rng(61)
    g.fillStyle = '#2a1a10'
    g.fillRect(w / 2 - 5, h * 0.9, 10, h * 0.1)
    for (let i = 0; i < 5200; i++) {
      const t = Math.sqrt(r())
      const y = h * (0.02 + t * 0.92)
      const tier = 0.72 + 0.28 * ((t * 11) % 1)
      const dx = (r() * 2 - 1) * w * 0.44 * t * tier
      const side = 1 - Math.abs(dx) / (w * 0.5)
      const k = 0.35 + r() * 0.75
      const up = t ** 3
      g.strokeStyle = `rgb(${(22 + 80 * up * side) * k},${(48 + 62 * up * side) * k},${(30 + 8 * up) * k})`
      g.lineWidth = 1.6
      g.beginPath()
      g.moveTo(w / 2 + dx, y)
      g.lineTo(w / 2 + dx + Math.sign(dx) * (4 + r() * 8), y + 5 + r() * 9)
      g.stroke()
    }
  })

// Ho'l granit: rang va g'adir-budurlik bitta plitka to'rida (8 × 8 m, plitka 1 m)
const SLABS = 8
const slab = (g, S, base, spread, joint, seed) => {
  const r = rng(seed)
  const c = S / SLABS
  for (let i = 0; i < SLABS; i++)
    for (let j = 0; j < SLABS; j++) {
      const v = base + r() * spread
      g.fillStyle = `rgb(${v},${v},${v * 1.03})`
      g.fillRect(i * c, j * c, c, c)
    }
  g.fillStyle = joint
  for (let i = 0; i < SLABS; i++) {
    g.fillRect(i * c - 2, 0, 4, S)
    g.fillRect(0, i * c - 2, S, 4)
  }
}
const granite = () =>
  texture(2048, 2048, (g, S) => {
    slab(g, S, 128, 36, '#26262c', 67)
    grain(g, S, S, 90000, 68, 0.22, 3)
    stains(g, S, 14, 69, '16,16,24', 0.5)
  }, true)
const wetness = () => {
  const t = texture(1024, 1024, (g, S) => {
    slab(g, S, 150, 40, '#ffffff', 67)
    grain(g, S, S, 40000, 70, 0.35, 2)
    stains(g, S, 18, 71, '40,40,40', 0.85) // ko'lmaklar: silliqroq
  }, true)
  t.colorSpace = THREE.NoColorSpace
  return t
}

// ── Vertex yorug'ligi ────────────────────────────────────────────────────────
const LAMPS = [
  ...L_LAMPS.map((x) => [at(LEFT, x, 3.4, 0.7), [2.6, 2.3, 1.9], 0.6]),
  ...R_LAMPS.map((x) => [at(RIGHT, x, 3.3, 0.8), [2.2, 0.5, 4], 0.6]),
  ...[0.8, 1.7, 2.6].flatMap((y) => [[at(LEFT, L_TUBE, y, 0.6), [0.14, 0.42, 1.8], 0.5], [at(RIGHT, R_TUBE, y, 0.6), [0.14, 0.42, 1.8], 0.5]]),
  ...Array.from({ length: 12 }, (_, i) => [at(MALL, -33 + i * 6.4, 3, 3.5), [15, 9.5, 5], 5]),
]
const _l = new THREE.Vector3()
function bake(geo, color = '#ffffff', gain = 1, amb = [0.05, 0.06, 0.1]) {
  const c = new THREE.Color(color)
  const { position: P, normal: N } = geo.attributes
  const col = new Float32Array(P.count * 3)
  const [p, n] = [new THREE.Vector3(), new THREE.Vector3()]
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i)
    n.fromBufferAttribute(N, i)
    const s = 0.75 + 0.25 * n.y
    const o = amb.map((a) => a * s)
    for (const [q, e, soft] of LAMPS) {
      _l.subVectors(q, p)
      const d2 = _l.lengthSq()
      const k = Math.max(0, (_l.dot(n) / Math.sqrt(d2)) * 0.85 + 0.15) / (d2 + soft)
      for (let j = 0; j < 3; j++) o[j] += e[j] * k
    }
    col.set([c.r * o[0] * gain, c.g * o[1] * gain, c.b * o[2] * gain], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return geo
}

const TREES = [-33, -29.5, -25, -21.5, -16, -12.5, -9.5, 14.5, 17.5, 22, 25.5, 30]

function build() {
  const solid = []
  const lamps = {} // nurlanuvchi geometriya: rang → ro'yxat
  const local = (w, x, y, z, rot = [0, 0, 0]) => w.m.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(x, y, z))
  const put = (geo, m, color, gain) => solid.push(bake(geo.applyMatrix4(m), color, gain))
  const seg = (v) => Math.min(24, Math.max(1, Math.ceil(v / 0.5)))
  const box = (w, x, y, z, a, b, c, color, rot, gain) => put(new THREE.BoxGeometry(a, b, c, seg(a), seg(b), seg(c)), local(w, x, y, z, rot), color, gain)
  const cyl = (w, x, y, z, r, h, color, r2 = r, gain) => put(new THREE.CylinderGeometry(r2, r, h, 28, 4), local(w, x, y, z), color, gain)
  const lamp = (key, w, x, y, z, a, b, c) => (lamps[key] ??= []).push(new THREE.BoxGeometry(a, b, c).applyMatrix4(local(w, x, y, z)))
  const tires = (w, x, z, n) => {
    for (let i = 0; i < n; i++) {
      put(new THREE.TorusGeometry(0.235, 0.115, 14, 36), local(w, x + (i % 2) * 0.04, 0.12 + i * 0.23, z, [Math.PI / 2, 0, 0]), '#3c3c44', 1.1)
      put(new THREE.TorusGeometry(0.335, 0.02, 6, 36), local(w, x + (i % 2) * 0.04, 0.12 + i * 0.23, z, [Math.PI / 2, 0, 0]), '#24242a')
    }
  }
  const barrel = (w, x, z, color) => {
    cyl(w, x, 0.45, z, 0.29, 0.9, color)
    for (const y of [0.03, 0.31, 0.6, 0.88]) cyl(w, x, y, z, 0.305, 0.035, color, 0.305, 1.5)
  }

  // ── ustaxonalar: hajm, bo'g'ot, ustun ──
  for (const [w, end, pier] of [[LEFT, 16, 15.35], [RIGHT, 0, 0.6]]) {
    const s = w === LEFT ? 1 : -1
    box(w, 8, WALL_H / 2, -3.05, 16, WALL_H, 6, '#4a4c56')
    box(w, pier, WALL_H / 2, 0.14, 1.1, WALL_H, 0.3, '#565862')
    box(w, 8 + s * 0.3, WALL_H + 0.1, -2.2, 16.6, 0.2, 7.6, '#50535e')
    box(w, 8 + s * 0.3, WALL_H + 0.14, 1.62, 16.6, 0.42, 0.1, '#6a6e7a')
    box(w, 8 + s * 0.3, WALL_H + 0.4, 1.3, 16.6, 0.1, 0.8, '#3c3f48')
    box(w, 8, 0.09, 0.1, 16, 0.18, 0.2, '#50525c')
    for (let i = 1; i < 6; i++) box(w, end - s * i * 2.9, WALL_H - 0.12, 0.8, 0.12, 0.18, 1.6, '#50535e')
  }
  for (const x of L_LAMPS) lamp('white', LEFT, x, WALL_H - 0.04, 0.75, 0.46, 0.05, 0.2)
  for (const x of R_LAMPS) lamp('violet', RIGHT, x, WALL_H - 0.05, 0.85, 1.05, 0.06, 0.09)
  for (const [w, x] of [[LEFT, L_TUBE], [RIGHT, R_TUBE]]) {
    box(w, x, 1.75, 0.31, 0.2, 2.5, 0.05, '#22242c')
    lamp('blue', w, x, 1.75, 0.36, 0.08, 2.35, 0.05)
  }

  // ── buyumlar ──
  box(LEFT, 11.1, 0.62, 0.55, 0.92, 1.1, 0.56, '#a51720')
  box(LEFT, 11.1, 1.19, 0.55, 0.96, 0.05, 0.6, '#3a3c44')
  tires(LEFT, 12.4, 0.6, 4)
  tires(LEFT, 13.25, 0.65, 3)
  tires(LEFT, 9.6, 0.6, 5)
  barrel(RIGHT, -0.75, 0.3, '#aab4c4')
  barrel(RIGHT, -0.05, 0.75, '#b81f28')
  barrel(RIGHT, -1.45, -0.1, '#b81f28')
  tires(RIGHT, 1.0, 0.85, 4)
  tires(RIGHT, 4.9, 0.7, 4)
  // panjara: ustaxona yonidan maydon ichkarisiga
  for (const [w, x0, dir] of [[LEFT, 16.1, 1], [RIGHT, -1.9, -1]]) {
    for (let i = 0; i < 17; i++) box(w, x0 + dir * i * 0.13, 0.85, -0.6, 0.025, 1.6, 0.025, '#4a4d58')
    for (const y of [0.15, 1.6]) box(w, x0 + dir * 1.04, y, -0.6, 2.2, 0.05, 0.05, '#4a4d58')
  }

  // ── savdo markazi: hajmlar ──
  const STONE = '#b8a48c'
  box(MALL, -23, 3.75, 0.25, 28.4, 0.3, 0.8, STONE)
  box(MALL, -23, 11.5, 0.1, 28.4, 0.35, 0.5, STONE)
  box(MALL, 3.5, 12.1, 1.2, 27, 1.1, 7, '#6d6660') // katta soyabon
  box(MALL, 3.5, 11.52, 1.2, 26.4, 0.06, 6.6, '#e0b684', undefined, 1.8)
  box(MALL, 3, 3.75, 0.2, 24, 0.4, 1.2, '#a8967f')
  box(MALL, 3, 8.45, 0.2, 24, 0.3, 1.2, '#a8967f')
  box(MALL, 17.3, 6, 1.6, 1.4, 12.2, 5.6, '#8e8478')
  box(MALL, 33.5, 12.2, 0.1, 32, 0.4, 0.6, STONE)
  for (const x of [-8.3, -4.8, 12.2, 16]) cyl(MALL, x, 5.8, 3.4, 0.42, 11.6, '#d8bd9a', 0.42, 1.5)
  for (let i = 0; i < 9; i++) cyl(MALL, -8 + i * 3, 1.85, 1, 0.2, 3.7, '#c7ab88')
  for (let i = 0; i < 26; i++) lamp('warm', MALL, -8.6 + i * 0.97, 11.46, i % 2 ? 0.6 : 3, 0.28, 0.05, 0.28)
  lamp('warm', MALL, 3, 3.5, 0.85, 24, 0.05, 0.05)
  lamp('warm', MALL, -23, 3.55, 0.6, 28, 0.05, 0.05)
  // gulzor, butalar, yo'lak chiroqlari
  const r = rng(73)
  for (const [x, len] of [[-22.5, 28], [23.5, 21]]) {
    box(MALL, x, 0.22, 9, len, 0.44, 4, '#7d756c')
    for (let i = 0; i < len * 2.2; i++) {
      const s = 0.4 + r() * 0.4
      put(new THREE.IcosahedronGeometry(s, 1), local(MALL, x + (r() - 0.5) * (len - 1), 0.55, 9 + (r() - 0.5) * 2.8), r() > 0.5 ? '#3f6a30' : '#56793a')
    }
  }
  for (let i = 0; i < 24; i++) {
    const x = -36 + i * 3
    cyl(MALL, x, 0.4, 11.6, 0.09, 0.8, '#3a3c42')
    lamp('white', MALL, x, 0.86, 11.6, 0.2, 0.14, 0.2)
  }

  // yer: markazga yaqin to'r zichroq
  const ground = new THREE.PlaneGeometry(2, 2, 150, 150).rotateX(-Math.PI / 2)
  const { position: P, uv } = ground.attributes
  const warp = (v) => Math.sign(v) * (Math.abs(v) * 14 + Math.abs(v) ** 3 * 78)
  for (let i = 0; i < P.count; i++) {
    P.setXYZ(i, warp(P.getX(i)), 0, warp(P.getZ(i)))
    uv.setXY(i, P.getX(i) / SLABS, P.getZ(i) / SLABS)
  }
  bake(ground, '#ffffff', 1.5, [0.36, 0.34, 0.36]) // betaraf: aks (reflector) shu rangga ko'paytiriladi
  ground.rotateX(Math.PI / 2) // MeshReflectorMaterial tekislik normalini +Z deb hisoblaydi

  const out = { solid: mergeGeometries(solid.map((g) => (g.index ? g.toNonIndexed() : g))), ground }
  for (const [k, list] of Object.entries(lamps)) out[k] = mergeGeometries(list)
  return out
}

const GLOW = { white: ['#fff0d8', 4], warm: [WARM, 2.6], violet: ['#a23cff', 4], blue: ['#2c6cff', 4] }

function makeAssets() {
  const tex = {
    shops: shops(), triangles: triangles(), wedges: wedges(), media: media(), sign: mallSign(), mural: mural(), fins: fins(), terrace: terrace(),
    tower: tower(), sky: sky(), left: leftWall(), right: rightWall(), chest: chest(), tree: conifer(), granite: granite(), wet: wetness(),
  }
  tex.sky.repeat.set(2, 1)
  const mat = { solid: new THREE.MeshBasicMaterial({ vertexColors: true }) }
  for (const [k, [c, i]] of Object.entries(GLOW)) mat[k] = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), toneMapped: false })
  return { tex, mat, geo: build() }
}

// Teksturali yuza: x0…x1, y0…y1 (devor koordinatasida), i — yorqinlik, rep — gorizontal takror
function Panel({ map, x, y, z = 0, i = 1, color = '#fff', rep, ...rest }) {
  const c = useMemo(() => new THREE.Color(color).multiplyScalar(i), [color, i])
  const [w, h] = [x[1] - x[0], y[1] - y[0]]
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(w, h)
    if (rep) for (let k = 0; k < 4; k++) g.attributes.uv.setX(k, g.attributes.uv.getX(k) * rep)
    return g
  }, [w, h, rep])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} position={[(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, z]}>
      <meshBasicMaterial map={map} color={c} toneMapped={false} {...rest} />
    </mesh>
  )
}

// Yozuv: muhit ochilganda lip-lip qilib yonadi, keyin sekin "nafas oladi"
const IGNITE = [[0, 0], [0.4, 0.9], [0.48, 0.1], [0.7, 0.8], [0.78, 0.2], [0.95, 1]]
function Sign({ map }) {
  const mat = useRef()
  const t0 = useRef(null)
  useFrame(({ clock }) => {
    t0.current ??= clock.elapsedTime
    const t = clock.elapsedTime - t0.current
    let k = 1
    for (const [a, v] of IGNITE) if (t >= a) k = v
    mat.current.color.setRGB(1.5, 1.75, 2.4).multiplyScalar(k * (0.94 + 0.06 * Math.sin(t * 1.3)))
  })
  return (
    <mesh position={[2.6, 6.35, 0.75]}>
      <planeGeometry args={[4.6, 4.6]} />
      <meshBasicMaterial ref={mat} map={map} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} />
    </mesh>
  )
}

// ── LED halqa: ekranga nisbatan qotib turadi (chapda ko'k, o'ngda binafsha), bo'ylab nur yuguradi ──
const RING = 3.95
const LEDS = 36
const _c = new THREE.Color()
function LedRing() {
  const ref = useRef()
  const rim = useMemo(() => new THREE.LatheGeometry([[3.74, 0.002], [3.76, 0.045], [3.88, 0.05], [3.89, 0.032], [4.01, 0.032], [4.02, 0.05], [4.14, 0.045], [4.24, 0.002]].map((p) => new THREE.Vector2(...p)), 160), [])
  const led = useMemo(() => new THREE.RingGeometry(RING - 0.028, RING + 0.028, 10, 1, 0, (TAU / LEDS) * 0.9).rotateX(-Math.PI / 2), [])
  const base = useMemo(() => Array.from({ length: LEDS }, (_, i) => {
    const t = THREE.MathUtils.smoothstep(Math.cos(((i + 0.45) / LEDS) * TAU), -0.1, 0.9)
    return new THREE.Color('#1f5cff').lerp(new THREE.Color('#8f2bff'), t)
  }), [])
  useEffect(() => () => [rim, led].forEach((g) => g.dispose()), [rim, led])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    for (let i = 0; i < LEDS; i++) {
      ref.current.setMatrixAt(i, m.makeRotationY((i / LEDS) * TAU).setPosition(0, 0.036, 0))
      ref.current.setColorAt(i, base[i])
    }
    ref.current.instanceMatrix.needsUpdate = true
  }, [base])
  useFrame(({ clock }) => {
    const head = (clock.elapsedTime * 0.09) % 1
    for (let i = 0; i < LEDS; i++) {
      const d = (((i / LEDS - head) % 1) + 1) % 1
      const k = 1.9 + 3 * Math.max(0, 1 - Math.min(d, 1 - d) * 9)
      ref.current.setColorAt(i, _c.copy(base[i]).multiplyScalar(k))
    }
    ref.current.instanceColor.needsUpdate = true
  })
  return (
    <group>
      <mesh geometry={rim}>
        <meshStandardMaterial color="#15161b" roughness={0.32} metalness={0.75} side={THREE.DoubleSide} />
      </mesh>
      <instancedMesh ref={ref} args={[led, undefined, LEDS]} frustumCulled={false}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  )
}

// Platforma usti: faqat choklar (shaffof), mashina bilan aylanadi — ostidagi ho'l pol aksi ko'rinib turadi
const joints = () =>
  texture(1024, 1024, (g, S) => {
    const c = S / 2
    g.strokeStyle = '#000'
    g.lineWidth = 3
    for (const k of [0.36, 0.7, 0.985]) {
      g.beginPath()
      g.arc(c, c, c * k, 0, TAU)
      g.stroke()
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU
      const r0 = i % 4 === 0 ? 0 : i % 2 === 0 ? 0.36 : 0.7
      g.beginPath()
      g.moveTo(c + Math.cos(a) * c * r0, c + Math.sin(a) * c * r0)
      g.lineTo(c + Math.cos(a) * c * 0.985, c + Math.sin(a) * c * 0.985)
      g.stroke()
    }
  })
export function MallPodium() {
  const map = useMemo(joints, [])
  useEffect(() => () => map.dispose(), [map])
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.001} renderOrder={1}>
      <circleGeometry args={[3.74, 96]} />
      <meshBasicMaterial map={map} transparent opacity={0.75} depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  )
}

export function CityMall({ m }) {
  const { tex, mat, geo } = useMemo(makeAssets, [])
  const ref = useRef()
  useEffect(() => () => [tex, mat, geo].forEach((set) => Object.values(set).forEach((x) => x.dispose())), [tex, mat, geo])
  useLayoutEffect(() => {
    street.group = ref.current
    ref.current.rotation.y = street.yaw
    return () => {
      street.group = null
    }
  }, [])

  return (
    <group ref={ref}>
      <mesh geometry={geo.ground} rotation-x={-Math.PI / 2} position-y={-0.004} receiveShadow>
        <MeshReflectorMaterial
          map={tex.granite}
          roughnessMap={tex.wet}
          vertexColors
          blur={[180, 420]}
          resolution={1024}
          mixBlur={1.25}
          mixStrength={m.reflect}
          mirror={0.8}
          roughness={1}
          metalness={0.25}
          color={m.floor}
        />
      </mesh>
      {Object.keys(mat).map((k) => (
        <mesh key={k} geometry={geo[k]} material={mat[k]} />
      ))}
      <LedRing />

      <mesh position-y={27}>
        <cylinderGeometry args={[92, 92, 56, 64, 1, true]} />
        <meshBasicMaterial map={tex.sky} side={THREE.BackSide} fog={false} />
      </mesh>

      <group position={LEFT.pos} rotation-y={LEFT.ry}>
        <Panel map={tex.left} x={[0, 16]} y={[0, WALL_H]} z={0.01} i={1.1} />
        <Panel map={tex.chest} x={[10.66, 11.54]} y={[0.1, 1.16]} z={0.84} i={0.75} />
      </group>
      <group position={RIGHT.pos} rotation-y={RIGHT.ry}>
        <Panel map={tex.right} x={[0, 16]} y={[0, WALL_H]} z={0.01} i={1.1} />
      </group>

      <group position={MALL.pos} rotation-y={MALL.ry}>
        {/* chap qanot */}
        <Panel map={tex.shops} x={[-37, -9]} y={[0, 3.6]} i={1.5} rep={1.75} />
        <Panel map={tex.triangles} x={[-37, -9]} y={[3.9, 11.4]} i={1.15} />
        <Panel map={tex.fins} x={[-37, -13]} y={[11.6, 14.4]} z={-1.5} i={1.5} color="#4fd8e8" rep={1.4} />
        {/* markaz */}
        <Panel map={tex.shops} x={[-9, 17]} y={[0, 3.6]} i={1.7} rep={1.625} />
        <Panel map={tex.media} x={[-9, 12]} y={[3.95, 8.35]} z={0.5} i={1.35} />
        <Panel map={tex.mural} x={[12.2, 16.6]} y={[3.95, 11.4]} z={0.9} i={1.15} />
        <Panel map={tex.terrace} x={[-9, 17]} y={[8.6, 11.5]} z={-2} i={1.5} />
        <Panel map={tex.terrace} x={[0, 17]} y={[12.6, 15]} z={-2.5} i={1.3} />
        <Sign map={tex.sign} />
        {/* o'ng qanot */}
        <Panel map={tex.wedges} x={[18, 48]} y={[0, 12]} i={1.15} />
        <Panel map={tex.fins} x={[19, 44]} y={[12.4, 15.6]} z={-1.5} i={1.1} color="#c4dcf0" rep={1.4} />
        {/* minora */}
        <group position={[2, 0, -22]} rotation-y={0.2}>
          <Panel map={tex.tower} x={[-8, 8]} y={[0, 40]} i={1.25} fog={false} />
        </group>
        {TREES.map((x, i) => {
          const h = 4.4 + ((i * 7) % 5) * 0.35
          return <Panel key={x} map={tex.tree} x={[x - h * 0.25, x + h * 0.25]} y={[0.4, 0.4 + h]} z={9.5 + (i % 3) * 0.4} i={1.3} transparent depthWrite={false} />
        })}
      </group>
    </group>
  )
}

// Kuzovdagi aks: sahnadagi chiroqlar bilan bir xil joyda, environmentRotation bilan birga buriladi
export function MallLights() {
  const look = (s) => s.lookAt(0, 0.6, 0)
  return (
    <>
      <Lightformer intensity={0.45} color="#5a6a9c" rotation-x={Math.PI / 2} position={[0, 14, 0]} scale={[60, 60, 1]} />
      <Lightformer intensity={0.1} color="#6a6a80" rotation-x={-Math.PI / 2} position={[0, -1, 0]} scale={[60, 60, 1]} />
      {/* kamera tomondagi yumshoq projektorlar: kuzov chiziqlarini ochadi */}
      <Lightformer intensity={4.6} color="#f2f4ff" position={[-5, 7, 5]} scale={[8, 1, 1]} onUpdate={look} />
      <Lightformer intensity={3} color="#eef0ff" position={[4.5, 7.5, 3]} scale={[6, 0.8, 1]} onUpdate={look} />
      <Lightformer intensity={0.7} color="#8f9cc4" position={[0, 3, 14]} scale={[30, 6, 1]} rotation-y={Math.PI} />
      {/* savdo markazi: vitrinalar, ko'k ekran, iliq devor */}
      <Lightformer intensity={3} color={WARM} position={[0, 1.2, -30]} scale={[46, 2.4, 1]} />
      <Lightformer intensity={2.4} color={BLUE} position={[1, 4.2, -30]} scale={[14, 2.8, 1]} />
      <Lightformer intensity={0.9} color="#c99a68" position={[0, 6, -31]} scale={[50, 6, 1]} />
      {/* chap ustaxona chiroqlari va ko'k naycha, o'ngda binafsha */}
      <Lightformer intensity={5} color="#fff0d8" position={[-9.5, 3.6, -7]} scale={[11, 0.3, 1]} onUpdate={look} />
      <Lightformer intensity={16} color={BLUE} position={[-6.2, 1.8, -11]} scale={[0.35, 3, 1]} onUpdate={look} />
      <Lightformer intensity={16} color={BLUE} position={[7, 1.8, -10.6]} scale={[0.35, 3, 1]} onUpdate={look} />
      <Lightformer intensity={9} color={VIOLET} position={[10.5, 3.4, -5.5]} scale={[10, 0.35, 1]} onUpdate={look} />
      <Lightformer intensity={1.6} color={VIOLET} position={[11, 1.6, -4]} scale={[9, 3, 1]} onUpdate={look} />
    </>
  )
}
