import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Lightformer, MeshReflectorMaterial } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// ─────────────────────────────────────────────────────────────────────────────
//  "Tungi ko'cha": 2000-yillar poyga o'yinlaridagi tuning ustaxonasi hovlisi. Qizil g'ishtli bino va
//  neon chiziq (o'ngda), garaj va devor chirog'i (chapda), tor ko'cha va shahar (orqada), sariq-qora podium.
//  Hammasi kodda yasaladi, o'yindan hech qanday fayl olinmagan.
//
//  Fon kamera bilan birga buriladi (StreetYaw): ekranda ko'cha joyida turadi, mashina esa podiumda aylangandek
//  ko'rinadi. Shuning uchun asosiy tomoni bitta — kamera +Z da, −Z ga qaraydi.
//
//  Yorug'lik "bake" qilingan: har bir vertex rangi LAMPS dan hisoblanadi (light()), sahnaga chiroq qo'shilmaydi.
// ─────────────────────────────────────────────────────────────────────────────

const FLOOR = -0.3 // ko'cha podium yuzasidan past; mashina y = 0 da
const TAU = Math.PI * 2

// Ko'chaning hozirgi burilishi. Asosiy yorug'lik (KeyLight) ham shunga ergashadi
export const street = { yaw: 0, group: null }

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

export function StreetYaw({ on, inside }) {
  const follow = useRef(1)
  const ready = useRef(false)
  const scene = useThree((s) => s.scene)
  useFrame(({ camera, controls }, dt) => {
    if (!on) {
      if (ready.current) scene.environmentRotation.y = 0
      ready.current = false
      return
    }
    const t = controls?.target
    const want = Math.atan2(camera.position.x - (t?.x ?? 0), camera.position.z - (t?.z ?? 0))
    if (!ready.current) {
      street.yaw = want
      ready.current = true
    }
    // salon ichida ko'cha qotib turadi (atrofga qarash mumkin), chiqqanda silliq yetib oladi
    if (inside) follow.current = 0
    else {
      follow.current = Math.min(1, follow.current + dt * 0.7)
      const k = follow.current
      street.yaw += wrap(want - street.yaw) * (k >= 1 ? 1 : 1 - Math.exp(-dt * 12 * k * k))
    }
    if (street.group) street.group.rotation.y = street.yaw
    scene.environmentRotation.y = street.yaw // kuzovdagi aks ham ko'cha bilan birga
  })
  return null
}

export function rng(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── Teksturalar ──────────────────────────────────────────────────────────────
export function texture(w, h, draw, repeat) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

export const grain = (g, w, h, n, seed, alpha, size = 3) => {
  const r = rng(seed)
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() > 0.5 ? `rgba(255,255,255,${alpha * r()})` : `rgba(0,0,0,${alpha * 1.5 * r()})`
    const s = 1 + r() * size
    g.fillRect(r() * w, r() * h, s, s)
  }
}

// Kir dog'lari (chetlari tekis ulanadi)
export const stains = (g, S, n, seed, col, max = 0.3) => {
  const r = rng(seed)
  for (let i = 0; i < n; i++) {
    const [x, y, R] = [r() * S, r() * S, S * (0.04 + r() * 0.16)]
    for (const dx of [-S, 0, S])
      for (const dy of [-S, 0, S]) {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R)
        gr.addColorStop(0, `rgba(${col},${max * (0.4 + r() * 0.6)})`)
        gr.addColorStop(1, `rgba(${col},0)`)
        g.fillStyle = gr
        g.fillRect(0, 0, S, S)
      }
  }
}

// G'isht: 1 tekstura = 2 × 2 m
const brick = ([R, G, B], seed) =>
  texture(1024, 1024, (g, S) => {
    const r = rng(seed)
    g.fillStyle = `rgb(${R * 0.42},${G * 0.45},${B * 0.48})`
    g.fillRect(0, 0, S, S)
    const rows = 26
    const cols = 9
    const [w, h] = [S / cols, S / rows]
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const k = 0.72 + r() * 0.4
        g.fillStyle = `rgb(${R * k},${G * k},${B * k})`
        const px = x * w + (y % 2 ? w / 2 : 0)
        for (const o of [0, -S]) g.fillRect(px + o + 3, y * h + 3, w - 5, h - 5)
        g.fillStyle = 'rgba(255,255,255,0.09)'
        for (const o of [0, -S]) g.fillRect(px + o + 3, y * h + 3, w - 5, 3)
      }
    stains(g, S, 9, seed + 1, '6,6,10', 0.4)
    grain(g, S, S, 9000, seed + 2, 0.12)
  }, true)

// Uzoqdagi binolar: 1 tekstura = 2.4 × 3 m, o'rtasida bitta qorong'i deraza
const FACADE = { w: 2.4, h: 3, win: [1.15, 1.55], y: 1.55 }
const facade = () =>
  texture(256, 320, (g, w, h) => {
    g.fillStyle = '#7d8088'
    g.fillRect(0, 0, w, h)
    const r = rng(4)
    for (let y = 0; y < 40; y++)
      for (let x = 0; x < 12; x++) {
        g.fillStyle = `rgba(20,20,28,${r() * 0.35})`
        g.fillRect(x * (w / 12) + (y % 2 ? 10 : 0), y * 8, w / 12 - 2, 6)
      }
    const [ww, wh] = [(FACADE.win[0] / FACADE.w) * w, (FACADE.win[1] / FACADE.h) * h]
    const [x, y] = [(w - ww) / 2, h - (FACADE.y / FACADE.h) * h - wh / 2]
    g.fillStyle = '#aeb0b4'
    g.fillRect(x - 10, y + wh, ww + 20, 9)
    g.fillStyle = '#1a1d25'
    g.fillRect(x, y, ww, wh)
    g.strokeStyle = '#565b66'
    g.lineWidth = 5
    g.strokeRect(x, y, ww, wh)
    g.strokeRect(x, y + wh / 2, ww, 1)
    g.fillStyle = 'rgba(15,15,20,0.5)'
    g.fillRect(0, h - 8, w, 8)
  }, true)

// Yorug' deraza: ichkaridan nur, parda, romlar
const litWindow = () =>
  texture(128, 176, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h)
    gr.addColorStop(0, '#fff')
    gr.addColorStop(1, '#8a8a8a')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    g.fillStyle = 'rgba(0,0,0,0.35)'
    g.fillRect(0, 0, w * 0.2, h)
    g.fillRect(w * 0.82, 0, w * 0.18, h)
    g.fillStyle = '#0a0a0c'
    g.fillRect(0, h / 2 - 3, w, 6)
    g.fillRect(w / 2 - 2, 0, 4, h)
  })

// Temir panjarali katta deraza
const barredWindow = () =>
  texture(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h)
    gr.addColorStop(0, '#5c6172')
    gr.addColorStop(0.45, '#2a2d38')
    gr.addColorStop(0.55, '#4a4e5e')
    gr.addColorStop(1, '#20222b')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    const r = rng(12)
    for (let x = 0; x < 9; x++)
      for (let y = 0; y < 4; y++) {
        g.fillStyle = `rgba(${r() > 0.5 ? '200,205,225' : '0,0,0'},${r() * 0.2})`
        g.fillRect((x * w) / 9, (y * h) / 4, w / 9, h / 4)
      }
    g.fillStyle = '#9a9aa2'
    for (let x = 0; x <= 9; x++) g.fillRect((x * w) / 9 - 3, 0, 6, h)
    for (let y = 0; y <= 4; y++) g.fillRect(0, (y * h) / 4 - 3, w, 6)
  })

// Rolstavni: gorizontal plastinkalar
const shutter = () =>
  texture(512, 512, (g, w, h) => {
    const n = 22
    for (let i = 0; i < n; i++) {
      const y = (i * h) / n
      const gr = g.createLinearGradient(0, y, 0, y + h / n)
      gr.addColorStop(0, '#d4cfcf')
      gr.addColorStop(0.75, '#938d8f')
      gr.addColorStop(1, '#3b383c')
      g.fillStyle = gr
      g.fillRect(0, y, w, h / n + 1)
    }
    stains(g, w, 10, 31, '20,14,14', 0.35)
    g.fillStyle = 'rgba(30,28,32,0.8)'
    g.fillRect(w / 2 - 34, h - 38, 68, 12)
    grain(g, w, h, 2500, 32, 0.1)
  })

// Panelli garaj eshigi: xira oynali kataklar
const garageDoor = () =>
  texture(512, 512, (g, w, h) => {
    g.fillStyle = '#7e8791'
    g.fillRect(0, 0, w, h)
    const [nx, ny] = [4, 5]
    for (let x = 0; x < nx; x++)
      for (let y = 0; y < ny; y++) {
        const [px, py] = [(x * w) / nx + 9, (y * h) / ny + 8]
        const [pw, ph] = [w / nx - 18, h / ny - 16]
        const glass = y === 1 || y === 2
        const gr = g.createLinearGradient(px, py, px + pw, py + ph)
        gr.addColorStop(0, glass ? '#b9cbd6' : '#8b949e')
        gr.addColorStop(1, glass ? '#5e7484' : '#6b747e')
        g.fillStyle = gr
        g.fillRect(px, py, pw, ph)
        g.strokeStyle = 'rgba(15,18,24,0.55)'
        g.lineWidth = 3
        g.strokeRect(px, py, pw, ph)
      }
    g.fillStyle = 'rgba(10,12,16,0.8)'
    for (let y = 1; y < ny; y++) g.fillRect(0, (y * h) / ny - 2, w, 4)
    stains(g, w, 8, 77, '15,15,20', 0.35)
    grain(g, w, h, 2500, 33, 0.1)
  })

// Graffiti: qalin harflar, qora kontur, oqib tushgan bo'yoq (shaffof fon)
const graffiti = (lines, colors, seed) =>
  texture(512, 512, (g, w, h) => {
    const r = rng(seed)
    g.lineJoin = 'round'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (let i = 0; i < 9; i++) {
      g.fillStyle = colors[i % colors.length]
      g.globalAlpha = 0.25
      g.beginPath()
      g.ellipse(w * (0.2 + r() * 0.6), h * (0.2 + r() * 0.6), 40 + r() * 80, 30 + r() * 50, r() * 3, 0, TAU)
      g.fill()
    }
    g.globalAlpha = 1
    lines.forEach((line, k) => {
      const y = (h * (k + 1)) / (lines.length + 1)
      const size = Math.min(230, 620 / line.length)
      ;[...line].forEach((ch, i) => {
        g.save()
        g.translate(w / 2 + (i - (line.length - 1) / 2) * size * 0.66, y + (r() - 0.5) * 34)
        g.rotate((r() - 0.5) * 0.35)
        g.transform(1, 0, -0.2, 1.15, 0, 0)
        g.font = `900 ${size}px "Arial Black", Impact, Arial, sans-serif`
        g.strokeStyle = '#08080a'
        g.lineWidth = size * 0.2
        g.strokeText(ch, 5, 7)
        g.strokeStyle = '#e8e6e0'
        g.lineWidth = size * 0.08
        g.strokeText(ch, 0, 0)
        const gr = g.createLinearGradient(0, -size / 2, 0, size / 2)
        gr.addColorStop(0, colors[(i + k) % colors.length])
        gr.addColorStop(1, colors[(i + k + 1) % colors.length])
        g.fillStyle = gr
        g.fillText(ch, 0, 0)
        g.restore()
      })
    })
    for (let i = 0; i < 12; i++) {
      g.fillStyle = colors[i % colors.length]
      g.fillRect(w * (0.15 + r() * 0.7), h * (0.4 + r() * 0.3), 3, 30 + r() * 90)
    }
    // devorga singib ketgandek: mayda teshiklar
    g.globalCompositeOperation = 'destination-out'
    grain(g, w, h, 16000, seed + 5, 0.9, 7)
    g.globalCompositeOperation = 'source-over'
  })

const closedSign = () =>
  texture(512, 320, (g, w, h) => {
    g.fillStyle = '#d98a2b'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#1b1510'
    g.lineWidth = 12
    g.strokeRect(16, 16, w - 32, h - 32)
    g.fillStyle = '#1b1510'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '900 116px "Arial Narrow", Arial, sans-serif'
    g.fillText("YO'L", w / 2, h * 0.31)
    g.fillText('YOPIQ', w / 2, h * 0.7)
    stains(g, w, 6, 51, '40,20,5', 0.4)
    grain(g, w, h, 3000, 52, 0.2)
  })

const chainLink = () =>
  texture(128, 128, (g, S) => {
    g.strokeStyle = '#fff'
    g.lineWidth = 7
    g.beginPath()
    for (const o of [-S, 0, S]) {
      g.moveTo(o, 0)
      g.lineTo(o + S, S)
      g.moveTo(o + S, 0)
      g.lineTo(o, S)
    }
    g.stroke()
  }, true)

// Neon lavha (qo'shuvchi material: qora joy ko'rinmaydi)
const neonSign = () =>
  texture(1024, 512, (g, w, h) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    const tube = (col, draw) => {
      for (const [lw, blur, a, c] of [[16, 46, 0.55, col], [9, 14, 0.9, col], [4, 0, 1, '#ffffff']]) {
        g.strokeStyle = c
        g.shadowColor = col
        g.lineWidth = lw
        g.shadowBlur = blur
        g.globalAlpha = a
        draw()
      }
    }
    g.setTransform(1, -0.07, -0.18, 1, 50, 36)
    g.font = 'italic 900 210px "Arial Black", Arial, sans-serif'
    tube('#5fb4ff', () => g.strokeText('UZ', w * 0.5, h * 0.32))
    g.font = 'italic 900 148px "Arial Black", Arial, sans-serif'
    tube('#ff3b46', () => g.strokeText('TUNING', w * 0.5, h * 0.7))
    tube('#ff3b46', () => {
      g.beginPath()
      g.moveTo(w * 0.14, h * 0.89)
      g.lineTo(w * 0.88, h * 0.89)
      g.stroke()
    })
  })

// Uzoqdagi shahar: osmon, tuman nuri va osmono'par binolar
const skyline = () =>
  texture(2048, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h)
    gr.addColorStop(0, '#0c1120')
    gr.addColorStop(0.55, '#1f2740')
    gr.addColorStop(1, '#4a4a62')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    const r = rng(99)
    for (const [n, shade, top, bw] of [[46, [40, 46, 70], 0.42, 70], [34, [24, 28, 44], 0.55, 90]])
      for (let i = 0; i < n; i++) {
        const x = (i / n) * w + (r() - 0.5) * 40
        const W = bw * (0.5 + r() * 0.8)
        const T = h * (top + r() * 0.3)
        g.fillStyle = `rgb(${shade})`
        g.fillRect(x, T, W, h - T)
        for (let yy = T + 8; yy < h; yy += 11)
          for (let xx = x + 5; xx < x + W - 6; xx += 9)
            if (r() < 0.34) {
              g.fillStyle = r() < 0.75 ? `rgba(255,${205 + r() * 40},${130 + r() * 70},${0.3 + r() * 0.7})` : `rgba(170,215,255,${0.3 + r() * 0.6})`
              g.fillRect(xx, yy, 4, 5)
            }
      }
    // yoritilgan minoralar: pog'onali tepa va nayza
    for (const [x, T, W, col] of [[905, 190, 92, '#bfe6cf'], [1105, 275, 74, '#ffb9a0'], [560, 330, 84, '#cfe0ff'], [1500, 300, 88, '#ffe3ad']]) {
      g.fillStyle = '#2b3350'
      g.fillRect(x - W / 2, T + 90, W, h)
      g.fillRect(x - W / 3, T + 40, W / 1.5, 60)
      g.fillStyle = col
      g.shadowColor = col
      g.shadowBlur = 26
      g.fillRect(x - 2, T - 70, 4, 74)
      g.beginPath()
      g.moveTo(x - W / 5, T + 40)
      g.lineTo(x, T - 8)
      g.lineTo(x + W / 5, T + 40)
      g.fill()
      g.fillRect(x - W / 3, T + 40, W / 1.5, 4)
      g.fillRect(x - W / 2, T + 90, W, 5)
      g.shadowBlur = 0
      for (let yy = T + 104; yy < h; yy += 11)
        for (let xx = x - W / 2 + 6; xx < x + W / 2 - 6; xx += 9)
          if (r() < 0.6) {
            g.globalAlpha = 0.35 + r() * 0.65
            g.fillRect(xx, yy, 4, 6)
          }
      g.globalAlpha = 1
    }
    const fog = g.createLinearGradient(0, h * 0.62, 0, h)
    fog.addColorStop(0, 'rgba(70,74,104,0)')
    fog.addColorStop(1, 'rgba(70,72,98,0.85)')
    g.fillStyle = fog
    g.fillRect(0, h * 0.62, w, h * 0.38)
  })

// Nam asfalt: 1 tekstura = 6 × 6 m
const asphalt = () =>
  texture(1024, 1024, (g, S) => {
    g.fillStyle = '#8a8a92'
    g.fillRect(0, 0, S, S)
    grain(g, S, S, 60000, 61, 0.28, 3)
    stains(g, S, 16, 62, '18,18,26', 0.6)
    const r = rng(63)
    g.strokeStyle = 'rgba(12,12,18,0.6)'
    for (let i = 0; i < 7; i++) {
      g.lineWidth = 1 + r() * 2.5
      g.beginPath()
      let [x, y, a] = [r() * S, r() * S, r() * TAU]
      g.moveTo(x, y)
      for (let k = 0; k < 14; k++) {
        a += (r() - 0.5) * 1.1
        x += Math.cos(a) * 26
        y += Math.sin(a) * 26
        g.lineTo(x, y)
      }
      g.stroke()
    }
  }, true)

const softDot = () =>
  texture(128, 128, (g, S) => {
    const r = rng(8)
    for (let i = 0; i < 26; i++) {
      const [x, y, R] = [S * (0.32 + r() * 0.36), S * (0.32 + r() * 0.36), S * (0.12 + r() * 0.18)]
      const gr = g.createRadialGradient(x, y, 0, x, y, R)
      gr.addColorStop(0, 'rgba(255,255,255,0.16)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = gr
      g.fillRect(0, 0, S, S)
    }
  })

// ── Joylashuv. Ko'cha yuzasi y = 0 (guruh FLOOR ga tushiriladi) ─────────────────────────────
const mtx = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)
// Devorlar: x — devor bo'ylab, y — yuqoriga, z — devordan tashqariga
const RIGHT = { m: mtx(2.6, 0, -9.5, -0.607), len: 15, h: 6.8 }
const RIGHT_ALLEY = { m: mtx(2.6, 0, -18.5, -Math.PI / 2), len: 9, h: 6.8 }
const LEFT = { m: mtx(-12.5, 0, -4.2, 0.527), len: 9.14, h: 7.4 }
const LEFT_ALLEY = { m: mtx(-4.6, 0, -8.8, Math.PI / 2), len: 9, h: 7.4 }
const NEON_Y = 3.42

const at = (wall, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(wall.m)
const LAMP = at(LEFT, 8.1, 3.95, 0.75)
const STEAM = [new THREE.Vector3(-5.3, 0, -5.9), new THREE.Vector3(-0.6, 0, -15.5)]

// Yorug'lik manbalari: [joyi, rangi (chiziqli), yumshatish]
const LAMPS = [
  [LAMP.clone().setY(3.6), [9, 8.8, 8], 0.8],
  [new THREE.Vector3(-3, 7.5, 5), [21, 22, 27], 8],
  [new THREE.Vector3(0.6, 4.4, -21), [16, 11, 6], 1.5],
  [new THREE.Vector3(-1.4, 5, -35), [22, 14, 7], 2],
  ...Array.from({ length: 13 }, (_, i) => [at(RIGHT, i * 1.15, NEON_Y - 0.15, 0.75), [1.15, 0.27, 0.31], 0.6]),
  ...Array.from({ length: 5 }, (_, i) => [at(RIGHT_ALLEY, 9 - i * 1.6, NEON_Y - 0.15, 0.75), [0.9, 0.2, 0.24], 0.6]),
]

const _l = new THREE.Vector3()
function light(p, n, out) {
  const sky = 0.75 + 0.25 * n.y
  out[0] = 0.085 * sky
  out[1] = 0.1 * sky
  out[2] = 0.155 * sky
  for (const [q, c, soft] of LAMPS) {
    _l.subVectors(q, p)
    const d2 = _l.lengthSq()
    const k = Math.max(0, (_l.dot(n) / Math.sqrt(d2)) * 0.85 + 0.15) / (d2 + soft)
    for (let i = 0; i < 3; i++) out[i] += c[i] * k
  }
  return out
}

function bake(geo, color = '#ffffff', gain = 1) {
  const c = new THREE.Color(color)
  const { position: P, normal: N } = geo.attributes
  const col = new Float32Array(P.count * 3)
  const [p, n, o] = [new THREE.Vector3(), new THREE.Vector3(), [0, 0, 0]]
  for (let i = 0; i < P.count; i++) {
    light(p.fromBufferAttribute(P, i), n.fromBufferAttribute(N, i), o)
    const ao = gain * (0.55 + 0.45 * Math.min(1, p.y / 0.7)) // yerga yaqin joy qorong'iroq
    col[i * 3] = c.r * o[0] * ao
    col[i * 3 + 1] = c.g * o[1] * ao
    col[i * 3 + 2] = c.b * o[2] * ao
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return geo
}

function build() {
  const sets = {}
  const put = (set, geo, m, color, gain) => {
    if (m) geo.applyMatrix4(m)
    ;(sets[set] ??= []).push(bake(geo, color, gain))
  }
  const local = (wall, x, y, z, rot = [0, 0, 0]) =>
    wall.m.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(x, y, z))
  const I = { m: new THREE.Matrix4() }
  // tekstura metrda takrorlanadigan devor
  const wall = (set, W, tile, color) => {
    const g = new THREE.PlaneGeometry(W.len, W.h, Math.ceil(W.len / 0.3), Math.ceil(W.h / 0.3))
    const { uv } = g.attributes
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * W.len) / tile, (uv.getY(i) * W.h) / tile)
    put(set, g, local(W, W.len / 2, W.h / 2, 0), color)
  }
  const box = (W, x, y, z, w, h, d, color, rot) => put('plain', new THREE.BoxGeometry(w, h, d, Math.ceil(w / 0.6), Math.ceil(h / 0.6), 1), local(W, x, y, z, rot), color)
  const cyl = (W, x, y, z, r, h, color, r2 = r, rot) => put('plain', new THREE.CylinderGeometry(r2, r, h, 20, 2), local(W, x, y, z, rot), color)
  const panel = (set, W, x, y, z, w, h, color, gain) => put(set, new THREE.PlaneGeometry(w, h, Math.ceil(w / 0.3), Math.ceil(h / 0.3)), local(W, x, y, z), color, gain)
  const frame = (W, x, y, w, h, t, color, d = 0.14) => {
    box(W, x - w / 2 - t / 2, y, d / 2, t, h + t * 2, d, color)
    box(W, x + w / 2 + t / 2, y, d / 2, t, h + t * 2, d, color)
    box(W, x, y + h / 2 + t / 2, d / 2, w, t, d, color)
    box(W, x, y - h / 2 - t / 2, d / 2 + 0.04, w + t * 2, t, d + 0.08, color)
  }

  // ── o'ng: qizil g'ishtli ustaxona ──
  wall('brickR', RIGHT, 2)
  wall('brickR', RIGHT_ALLEY, 2)
  panel('shutter', RIGHT, 2.5, 1.45, 0.03, 3.3, 2.9)
  frame(RIGHT, 2.5, 1.5, 3.3, 2.8, 0.18, '#8d6f6a')
  box(RIGHT, 5.35, 1.6, 0.12, 1.3, 3.2, 0.24, '#a08a84')
  panel('graffitiR', RIGHT, 5.35, 1.6, 0.25, 1.25, 2.5, '#a8a4a0', 1.1)
  for (const [x, w] of [[8.3, 3], [12.4, 3]]) {
    panel('bars', RIGHT, x, 2.0, 0.03, w, 1.5)
    frame(RIGHT, x, 2.0, w, 1.5, 0.1, '#a58c88')
  }
  box(RIGHT, 10.4, 0.3, 0.08, 9, 0.6, 0.16, '#8a7472')
  box(RIGHT, 7.5, NEON_Y + 0.22, 0.2, 15, 0.16, 0.44, '#6f6062') // neon ustidagi tokcha
  box(RIGHT_ALLEY, 4.5, NEON_Y + 0.22, 0.2, 9, 0.16, 0.44, '#6f6062')
  for (const x of [2.4, 6.4, 10.4]) {
    panel('bars', RIGHT, x, 5.1, 0.03, 2.1, 1.35, '#b8c4ff', 1.6)
    frame(RIGHT, x, 5.1, 2.1, 1.35, 0.1, '#8f8f9c')
    box(RIGHT, x, 5.98, 0.3, 2.5, 0.12, 0.6, '#9aa0ae')
  }
  box(RIGHT, 7.5, 6.85, 0.12, 15.3, 0.3, 0.4, '#77727c')
  box(RIGHT_ALLEY, 4.5, 6.85, 0.12, 9.2, 0.3, 0.4, '#77727c')
  cyl(RIGHT, 0.32, 3.3, 0.12, 0.07, 6.6, '#7a6a68') // tarnov
  box(RIGHT, 0.62, 2.45, 0.14, 0.26, 0.4, 0.24, '#b5342c') // qo'ng'iroq qutisi
  // shiftdagi quvur va konditsioner
  box(RIGHT, 4.4, 4.55, 0.35, 0.9, 0.62, 0.6, '#9ba1a8')
  cyl(RIGHT, 4.4, 4.55, 0.66, 0.24, 0.02, '#3b3f46', 0.24, [Math.PI / 2, 0, 0])

  // ── chap: garaj ──
  wall('brickB', LEFT, 2)
  wall('brickB', LEFT_ALLEY, 2)
  panel('door', LEFT, 2.9, 1.6, 0.03, 3.8, 3.2)
  frame(LEFT, 2.9, 1.65, 3.8, 3.1, 0.22, '#6d7480', 0.2)
  box(LEFT, 2.9, 4.1, 0.1, 4.6, 0.9, 0.2, '#59606c')
  box(LEFT, 5.55, 0.3, 0.55, 1.2, 0.6, 1.1, '#c9cbd2') // beton blok
  panel('graffitiL', LEFT, 6.75, 2.0, 0.02, 2.1, 3.0, '#9a9a96', 1)
  box(LEFT, 9.05, 3.6, 0.05, 0.4, 7.2, 0.5, '#8d8f97')
  box(LEFT, 4.6, 5.0, 0.12, 9.2, 0.22, 0.34, '#80848e')
  for (const x of [1.6, 4.6, 7.4]) {
    panel('bars', LEFT, x, 6.15, 0.03, 1.7, 1.3, '#b8c4ff', 1.6)
    frame(LEFT, x, 6.15, 1.7, 1.3, 0.1, '#7e828c')
  }
  box(LEFT, 4.6, 7.45, 0.12, 9.4, 0.28, 0.44, '#6c7079')
  cyl(LEFT, 5.0, 3.6, 0.12, 0.06, 7.2, '#777b84')
  // g'oz bo'yin chiroq
  cyl(LEFT, 8.1, 4.42, 0.32, 0.03, 0.66, '#5b5f66', 0.03, [Math.PI / 2, 0, 0])
  cyl(LEFT, 8.1, 4.25, 0.7, 0.03, 0.36, '#5b5f66')
  cyl(LEFT, 8.1, 4.05, 0.72, 0.26, 0.16, '#747a80', 0.07)

  // ── buyumlar ──
  cyl(I, -4.25, 0.45, -7.0, 0.27, 0.9, '#aab0b6', 0.32) // axlat chelagi
  cyl(I, -4.25, 0.92, -7.0, 0.35, 0.05, '#d4d8dc')
  for (const [x, z, s, y, ry] of [[-3.25, -8.3, 0.75, 0, 0.3], [-3.2, -8.35, 0.6, 0.75, 0.1], [-2.35, -8.9, 0.7, 0, -0.2], [-3.9, -9.5, 0.95, 0, 0.1]]) {
    box(I, x, y + s / 2, z, s, s, s, '#83684c', [0, ry, 0])
    for (const k of [0.12, 0.88]) box(I, x, y + s * k, z, s + 0.05, s * 0.12, s + 0.05, '#a3835f', [0, ry, 0])
  }
  // narvon
  for (const dx of [-0.2, 0.2]) box(I, -3.95 + dx, 1.7, -8.75, 0.05, 3.5, 0.07, '#9a8f80', [-0.16, 0, 0])
  for (let i = 0; i < 10; i++) box(I, -3.95, 0.3 + i * 0.33, -8.53 - i * 0.053, 0.4, 0.035, 0.035, '#9a8f80')
  // shinalar uyumi (rolstavni yonida)
  const tire = (m) => put('plain', new THREE.TorusGeometry(0.235, 0.11, 12, 28), m, '#4b4b52', 1.3)
  for (let i = 0; i < 4; i++) tire(local(RIGHT, 6.25 + (i % 2) * 0.05, 0.12 + i * 0.225, 0.5, [Math.PI / 2, 0, i]))
  for (let i = 0; i < 2; i++) tire(local(RIGHT, 6.95, 0.12 + i * 0.225, 0.55, [Math.PI / 2, 0, i]))
  // "YO'L YOPIQ" to'sig'i
  const SIGN = { m: mtx(3.55, 0, -7.35, -0.3) }
  for (const x of [-0.52, 0.52]) {
    box(SIGN, x, 0.62, 0.14, 0.06, 1.3, 0.05, '#c9c2b4', [-0.18, 0, 0])
    box(SIGN, x, 0.62, -0.12, 0.06, 1.3, 0.05, '#c9c2b4', [0.2, 0, 0])
  }
  put('sign', new THREE.PlaneGeometry(1.24, 0.78, 6, 4), local(SIGN, 0, 0.82, 0.13, [-0.18, 0, 0]), '#ffffff', 2.4)
  cyl(SIGN, -0.45, 1.3, 0.03, 0.09, 0.05, '#2c2c2c')
  // panjara
  const fence = new THREE.PlaneGeometry(7.2, 2.3, 20, 6)
  const { uv } = fence.attributes
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 60, uv.getY(i) * 19)
  put('fence', fence, mtx(-1, 1.2, -13), '#b9bfca', 1.6)
  for (let i = 0; i <= 4; i++) cyl(I, -4.6 + i * 1.8, 1.25, -13, 0.035, 2.5, '#a9afb8')
  for (const y of [0.1, 2.38]) box(I, -1, y, -13, 7.2, 0.05, 0.05, '#a9afb8')
  // simyog'och va simlar
  const poles = [[1.35, -14.5], [1.5, -29]]
  for (const [x, z] of poles) {
    cyl(I, x, 4.2, z, 0.13, 8.4, '#7b6a5c', 0.1)
    for (const y of [7.3, 7.9]) box(I, x, y, z, 2.1, 0.1, 0.1, '#7b6a5c')
    cyl(I, x + 0.28, 6.4, z + 0.1, 0.2, 0.7, '#8b9098')
  }
  const wire = (a, b, sag) => {
    const mid = a.clone().add(b).multiplyScalar(0.5)
    mid.y -= sag
    put('plain', new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 14, 0.014, 4), null, '#30323a')
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  for (const dx of [-0.95, 0, 0.95]) {
    wire(V(1.35 + dx, 7.95, -14.5), V(1.5 + dx, 7.95, -29), 0.7)
    wire(V(1.35 + dx, 7.95, -14.5), at(LEFT, 6 + dx, 7.6, 0), 0.8)
  }
  wire(V(0.4, 7.35, -14.5), at(RIGHT, 5, 6.9, 0), 0.6)
  // lyuk qopqog'i
  cyl(I, STEAM[0].x, 0.012, STEAM[0].z, 0.42, 0.02, '#55565c')

  // ── orqa va uzoqdagi binolar: [x, z (markaz), eni, chuqurligi, balandligi, rang] ──
  const r = rng(17)
  const T = FACADE
  const cells = (len) => Math.max(1, Math.round(len / T.w))
  for (const [x, z, cx, cz, floors, color] of [
    [-10.6, -23.5, 4, 5, 3, '#7a7078'], [-12.4, -36, 5, 5, 5, '#667084'], [10.2, -25, 4, 4, 3, '#80635c'], [12.4, -37, 5, 5, 4, '#6f7486'],
    [-17, -17, 4, 6, 4, '#5d6474'], [17, -19, 5, 6, 4, '#6a5a62'], [-17, -47, 5, 4, 6, '#525c74'], [18, -48, 5, 4, 5, '#5c5f76'],
    // kamera orqasi va yonlari: salon ichidan qaralganda ko'rinadi
    [-19, 3, 3, 6, 3, '#5d6474'], [21, 6, 3, 7, 3, '#6a5a62'], [-9, 21, 7, 3, 3, '#6b6470'], [9.5, 21, 7, 3, 4, '#59627a'],
  ]) {
    const [w, d, h] = [cells(cx * T.w) * T.w, cells(cz * T.w) * T.w, floors * T.h]
    for (const [px, pz, ry, len] of [[0, d / 2, 0, w], [0, -d / 2, Math.PI, w], [w / 2, 0, Math.PI / 2, d], [-w / 2, 0, -Math.PI / 2, d]]) {
      const g = new THREE.PlaneGeometry(len, h, Math.ceil(len / 0.8), Math.ceil(h / 0.8))
      for (let i = 0; i < g.attributes.uv.count; i++) g.attributes.uv.setXY(i, (g.attributes.uv.getX(i) * len) / T.w, (g.attributes.uv.getY(i) * h) / T.h)
      const side = { m: mtx(x + px, 0, z + pz, ry) }
      put('facade', g, local(side, 0, h / 2, 0), color, 1.25)
      box(side, 0, h + 0.12, 0, len + 0.3, 0.3, 0.3, color)
      for (let i = 0; i < Math.round(len / T.w); i++)
        for (let k = 0; k < floors; k++) {
          if (r() > 0.27) continue
          const lit = new THREE.PlaneGeometry(...T.win)
          lit.applyMatrix4(local(side, (i + 0.5) * T.w - len / 2, k * T.h + T.y, 0.03))
          const c = new THREE.Color(r() < 0.75 ? '#ffb765' : r() < 0.5 ? '#ffe2b0' : '#9fc6ff').multiplyScalar(0.35 + r() * 0.75)
          lit.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: lit.attributes.position.count }, () => [c.r, c.g, c.b]).flat()), 3))
          ;(sets.lit ??= []).push(lit)
        }
    }
    put('plain', new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mtx(x, h, z), '#30323a')
  }

  // yer: yorug'lik vertex rangida
  const ground = new THREE.PlaneGeometry(64, 76, 128, 152).rotateX(-Math.PI / 2).translate(0, 0, -13)
  for (let i = 0; i < ground.attributes.uv.count; i++) ground.attributes.uv.setXY(i, ground.attributes.position.getX(i) / 6, ground.attributes.position.getZ(i) / 6)
  bake(ground, '#ffffff', 3)
  ground.rotateX(Math.PI / 2) // MeshReflectorMaterial tekislik normalini +Z deb hisoblaydi

  // neon naycha: ko'cha tomonda va tor ko'chaga burilgan
  const path = new THREE.CurvePath()
  const pts = [at(RIGHT_ALLEY, 0, NEON_Y, 0.4), at(RIGHT_ALLEY, 8.9, NEON_Y, 0.4), at(RIGHT, 0.05, NEON_Y, 0.46), at(RIGHT, 15, NEON_Y, 0.46)]
  for (let i = 0; i < 3; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]))
  const neon = new THREE.TubeGeometry(path, 90, 0.035, 8)

  const geo = Object.fromEntries(Object.entries(sets).map(([k, list]) => [k, mergeGeometries(list)]))
  Object.values(sets).flat().forEach((g) => g.dispose())
  return { ...geo, ground, neon }
}

function makeAssets() {
  const tex = {
    brickR: brick([172, 104, 96], 1), brickB: brick([128, 128, 142], 2), facade: facade(), lit: litWindow(), bars: barredWindow(),
    shutter: shutter(), door: garageDoor(), graffitiR: graffiti(['UZ', 'GT'], ['#e3342b', '#f2a21d', '#f4ece0'], 5),
    graffitiL: graffiti(['TEZ', 'KOR'], ['#2fae4c', '#d8342e', '#e9d23a'], 9), sign: closedSign(), fence: chainLink(),
    neonSign: neonSign(), sky: skyline(), asphalt: asphalt(), dot: softDot(),
  }
  const basic = (o) => new THREE.MeshBasicMaterial(o)
  const mat = { plain: basic({ vertexColors: true }) }
  for (const k of ['brickR', 'brickB', 'facade', 'lit', 'bars', 'shutter', 'door', 'sign']) mat[k] = basic({ map: tex[k], vertexColors: true })
  for (const k of ['graffitiR', 'graffitiL']) mat[k] = basic({ map: tex[k], vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false })
  mat.fence = basic({ map: tex.fence, vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false })
  mat.neon = basic({ color: new THREE.Color('#ff7a80').multiplyScalar(4), toneMapped: false })
  return { tex, mat, geo: build() }
}

// Lyukdan ko'tariladigan bug'
const PUFFS = 11
function Steam({ position, map, scale = 1 }) {
  const ref = useRef()
  const seeds = useMemo(() => Array.from({ length: PUFFS }, (_, i) => [i / PUFFS, (i * 2.4) % TAU, 0.7 + ((i * 7) % 5) / 8]), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ref.current.children.forEach((s, i) => {
      const [o, a, k] = seeds[i]
      const life = (t * 0.13 + o) % 1
      const size = scale * k * (0.5 + life * 2)
      s.position.set((Math.sin(a) * 0.16 + life * 0.5 * Math.sin(a + t * 0.12)) * scale, life * 2.7 * scale, Math.cos(a) * 0.15)
      s.scale.set(size, size, 1)
      s.material.rotation = a + t * 0.07 * (i % 2 ? 1 : -1)
      s.material.opacity = 0.6 * Math.min(1, life * 6) * (1 - life) ** 1.4
    })
  })
  return (
    <group ref={ref} position={position}>
      {seeds.map((_, i) => (
        <sprite key={i}>
          <spriteMaterial map={map} color="#aab4c8" transparent opacity={0} depthWrite={false} />
        </sprite>
      ))}
    </group>
  )
}

// To'siqdagi sariq miltillovchi chiroq
function Beacon() {
  const ref = useRef()
  useFrame(({ clock }) => ref.current.color.set('#ff8a1c').multiplyScalar(clock.elapsedTime % 1.2 < 0.6 ? 3 : 0.45))
  return (
    <mesh position={[3.13, 1.4, -7.45]}>
      <sphereGeometry args={[0.085, 16, 12]} />
      <meshBasicMaterial ref={ref} toneMapped={false} />
    </mesh>
  )
}

const coneTexture = () =>
  texture(8, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h)
    gr.addColorStop(0, 'rgba(255,255,255,0.5)')
    gr.addColorStop(0.4, 'rgba(255,255,255,0.12)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
  })

export function NightStreet({ m }) {
  const { tex, mat, geo } = useMemo(makeAssets, [])
  const cone = useMemo(coneTexture, [])
  const ref = useRef()
  useEffect(() => () => [tex, mat, geo, { cone }].forEach((set) => Object.values(set).forEach((x) => x.dispose())), [tex, mat, geo, cone])
  useLayoutEffect(() => {
    street.group = ref.current
    ref.current.rotation.y = street.yaw
    return () => {
      street.group = null
    }
  }, [])
  const sign = at(RIGHT, 1.7, 4.75, 1.15)

  return (
    <group ref={ref}>
      <group position-y={FLOOR}>
        <mesh geometry={geo.ground} rotation-x={-Math.PI / 2}>
          <MeshReflectorMaterial
            map={tex.asphalt}
            vertexColors
            blur={[260, 70]}
            resolution={1024}
            mixBlur={0.9}
            mixStrength={m.reflect}
            mirror={0.75}
            roughness={0.55}
            metalness={0.3}
            color={m.floor}
          />
        </mesh>
        {Object.keys(mat).map((k) => (
          <mesh key={k} geometry={geo[k]} material={mat[k]} renderOrder={mat[k].transparent ? 1 : 0} />
        ))}
        {/* shahar manzarasi: to'liq aylana emas, faqat ko'cha oxiri; qolgan tomon — osmon rangi */}
        <mesh position={[-1, 15, -62]}>
          <planeGeometry args={[96, 48]} />
          <meshBasicMaterial map={tex.sky} color="#a8a4b0" fog={false} />
        </mesh>
        <mesh position={sign} rotation-y={-0.12}>
          <planeGeometry args={[2.5, 1.25]} />
          <meshBasicMaterial map={tex.neonSign} color={[1.7, 1.7, 1.7]} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[LAMP.x, 3.96, LAMP.z]}>
          <sphereGeometry args={[0.11, 16, 12]} />
          <meshBasicMaterial color={[4, 4, 3.7]} toneMapped={false} />
        </mesh>
        <mesh position={[LAMP.x, 2.85, LAMP.z]} renderOrder={2}>
          <cylinderGeometry args={[0.16, 1.25, 2.2, 32, 1, true]} />
          <meshBasicMaterial map={cone} color="#e8f0f4" transparent opacity={0.45} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} fog={false} />
        </mesh>
        <Beacon />
        <Steam position={STEAM[0]} map={tex.dot} />
        <Steam position={STEAM[1]} map={tex.dot} scale={1.7} />
      </group>
    </group>
  )
}

// ── Podium: ustida beton plitalar, qiya chetida sariq-qora chiziqlar. Mashina bilan birga aylanadi ──
const PODIUM_R = 3.72

const hazard = () => {
  const t = texture(512, 128, (g, w, h) => {
    g.fillStyle = '#17171a'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#c08f1c'
    g.beginPath()
    g.moveTo(40, h)
    g.lineTo(270, h)
    g.lineTo(350, 0)
    g.lineTo(120, 0)
    g.fill()
    // yemirilgan bo'yoq
    const r = rng(23)
    for (let i = 0; i < 700; i++) {
      g.fillStyle = `rgba(28,26,26,${0.25 + r() * 0.5})`
      g.fillRect(r() * w, r() * h, 1 + r() * 7, 1 + r() * 2.5)
    }
    grain(g, w, h, 3000, 24, 0.2)
  }, true)
  t.repeat.set(12, 1)
  return t
}

const slabs = () =>
  texture(2048, 2048, (g, S) => {
    const r = rng(41)
    const n = 7
    const c = S / n
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const v = 116 + r() * 26
        g.fillStyle = `rgb(${v},${v * 0.97},${v * 0.94})`
        g.fillRect(i * c, j * c, c, c)
        g.strokeStyle = 'rgba(20,18,20,0.75)'
        g.lineWidth = 5
        g.strokeRect(i * c, j * c, c, c)
        g.strokeStyle = 'rgba(255,255,255,0.12)'
        g.lineWidth = 2
        g.strokeRect(i * c + 5, j * c + 5, c - 10, c - 10)
      }
    stains(g, S, 14, 42, '20,18,20', 0.4)
    // shina izlari
    g.strokeStyle = 'rgba(18,17,18,0.16)'
    g.lineWidth = 58
    for (const x of [-0.105, 0.105]) {
      g.beginPath()
      g.moveTo(S * (0.5 + x), 0)
      g.lineTo(S * (0.5 + x), S)
      g.stroke()
    }
    grain(g, S, S, 60000, 43, 0.16)
  })

export function StreetPodium() {
  const [edge, top] = useMemo(() => [hazard(), slabs()], [])
  useEffect(() => () => [edge, top].forEach((t) => t.dispose()), [edge, top])
  const y = -0.004
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={y} receiveShadow>
        <circleGeometry args={[PODIUM_R, 128]} />
        <meshStandardMaterial map={top} color="#a5a09d" roughness={0.6} />
      </mesh>
      <mesh position-y={y - 0.11}>
        <cylinderGeometry args={[PODIUM_R, PODIUM_R + 0.24, 0.22, 128, 1, true]} />
        <meshStandardMaterial map={edge} roughness={0.5} metalness={0.1} />
      </mesh>
      <mesh position-y={y - 0.26}>
        <cylinderGeometry args={[PODIUM_R + 0.24, PODIUM_R + 0.33, 0.08, 128, 1, true]} />
        <meshStandardMaterial color="#1c1c20" roughness={0.6} />
      </mesh>
    </group>
  )
}

// Kuzovdagi aks (Environment): ko'cha bilan bir xil yo'nalishda, environmentRotation bilan buriladi
export function StreetLights() {
  return (
    <>
      <Lightformer intensity={0.8} color="#7f88a4" rotation-x={Math.PI / 2} position={[0, 12, 0]} scale={[60, 60, 1]} />
      <Lightformer intensity={0.16} color="#8a8690" rotation-x={-Math.PI / 2} position={[0, -1, 0]} scale={[60, 60, 1]} />
      {/* ustaxona projektorlari: kamera tomonda, tepada */}
      <Lightformer intensity={5} color="#eef3ff" position={[-5, 7, 5]} scale={[7, 1.1, 1]} onUpdate={(s) => s.lookAt(0, 0, 0)} />
      <Lightformer intensity={3.4} color="#f4f2ff" position={[4.5, 7.5, 3]} scale={[6, 0.9, 1]} onUpdate={(s) => s.lookAt(0, 0, 0)} />
      <Lightformer intensity={2.6} color="#dfe6ff" position={[0, 8, -4]} scale={[9, 0.8, 1]} onUpdate={(s) => s.lookAt(0, 0, 0)} />
      <Lightformer intensity={0.9} color="#a4aabf" position={[0, 3, 14]} scale={[30, 7, 1]} rotation-y={Math.PI} />
      {/* chapda devor chirog'i, o'ngda qizil neon va g'isht */}
      <Lightformer form="circle" intensity={14} color="#fff6e4" position={[-5.4, 3.4, -7]} scale={0.8} onUpdate={(s) => s.lookAt(0, 0, 0)} />
      <Lightformer intensity={0.55} color="#7f88a0" position={[-9, 2.6, -5]} scale={[10, 6, 1]} onUpdate={(s) => s.lookAt(0, 1, 0)} />
      <Lightformer intensity={7} color="#ff3a48" position={[8, 3.2, -5.6]} rotation-y={-0.607} scale={[14, 0.16, 1]} />
      <Lightformer intensity={0.45} color="#b8605e" position={[8.4, 2, -5.8]} rotation-y={-0.607} scale={[14, 5, 1]} />
      <Lightformer intensity={0.8} color="#c79a70" position={[-1, 3, -30]} scale={[9, 8, 1]} />
    </>
  )
}
