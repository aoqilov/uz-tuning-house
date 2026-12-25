import * as THREE from 'three'
import { grain, rng, texture } from '../scene/NightStreet'
import { NOON } from './moods'
import plan from './yangi.json'

// ─────────────────────────────────────────────────────────────────────────────
//  Kunduzgi trassalar uchun asosiy narsalar: quyosh, yorug'likni vertex rangiga yozish, yer balandligi, sirt yasash.
//  "Yangi O'zbekiston yo'li" (Highway.jsx, olympic.js) va "Qamchiq dovoni" (Pass.jsx) shundan foydalanadi.
// ─────────────────────────────────────────────────────────────────────────────

/* ── Quyosh ── kartalarniki moods.js da. Ertalabkisi: start tomonida, chapda, haydovchiga qaragan devorlar yorug' */
export const sunOf = (mood) => new THREE.Vector3(...mood.sun).normalize()
export const SUN = sunOf(NOON)
let now = { ...NOON, dir: SUN }
/** make() ichida yasalgan hamma narsa shu yorug'likda bo'yaladi (sunny) */
export function under(mood, make) {
  const was = now
  now = { ...mood, dir: sunOf(mood) }
  try { return make() } finally { now = was }
}

const _c = new THREE.Color()
/** Vertex rangi = rang × (osmon + quyosh). color — rang yoki (x, y, z) → rang; k — umumiy ko'paytma; flat — burchakka qaramaydi */
export function sunny(geo, color, k = 1, even = null) {
  const { dir, sky, bounce, rays } = now
  const p = geo.attributes.position
  const n = geo.attributes.normal
  const out = new Float32Array(p.count * 3)
  const fn = typeof color === 'function' ? color : null
  if (!fn) _c.set(color)
  for (let i = 0; i < p.count; i++) {
    if (fn) _c.set(fn(p.getX(i), p.getY(i), p.getZ(i)))
    const up = 0.5 + 0.5 * n.getY(i)
    const d = Math.max(0, n.getX(i) * dir.x + n.getY(i) * dir.y + n.getZ(i) * dir.z)
    for (let j = 0; j < 3; j++) out[i * 3 + j] = (j ? (j > 1 ? _c.b : _c.g) : _c.r) * k * (even ?? sky[j] * up + bounce[j] * (1 - up) + rays[j] * d)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3))
  return geo
}

/* ── Yer balandligi ── O'yinda yo'l tekis turadi, tunnel oldida va ortida atrofdagi yer ko'tariladi:
   haydovchiga yo'l pastga tushib, tunnelga kirayotgandek ko'rinadi. Haqiqiysi: jami 468 m, yopiq qismi ~90 m */
export const [T_IN, T_OUT] = plan.tunnel // yopiq qismining boshi va oxiri (z)
const RAMP = 188
export const TOP = 7 // tunnel tomining usti
export const rise = (z) => {
  const d = z > T_IN ? z - T_IN : z < T_OUT ? T_OUT - z : 0
  const t = Math.max(0, 1 - d / RAMP)
  return TOP * t * t * (3 - 2 * t)
}
/** 0 — ochiq havo, 1 — tunnel ichi */
export const roofed = (z) => Math.min(1, Math.max(0, Math.min(T_IN - z, z - T_OUT) / 9 + 0.35))

/* ── Geometriya ── */

/** Yer bo'lagi: yer balandligiga yotadi. uv — metrda (tekstura 1 birlikda takrorlanadi) */
export function lay(x0, x1, z0, z1, { y = 0, nx = 1, dz = 12, level = rise, tile = 10 } = {}) {
  const g = new THREE.PlaneGeometry(x1 - x0, z0 - z1, nx, Math.max(1, Math.round((z0 - z1) / dz))).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2)
  const [p, uv] = [g.attributes.position, g.attributes.uv]
  for (let i = 0; i < p.count; i++) {
    p.setY(i, y + level(p.getZ(i)))
    uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile)
  }
  return g.toNonIndexed()
}

/** Silliq sirt: f(u, v) → [x, y, z], u va v — 0…1. ring — u bo'yicha yopiq (aylana). Normal tashqariga qaraydi (flip — teskarisi) */
export function skin(nu, nv, f, { ring = false, flip = false } = {}) {
  const pos = []
  const uv = []
  const idx = []
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      pos.push(...f(i / nu, j / nv))
      uv.push(i / nu, j / nv)
    }
  const at = (i, j) => j * (nu + 1) + i
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
      idx.push(...(flip ? [a, b, c, a, c, d] : [a, c, b, a, d, c]))
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  if (ring) {
    // choc joyi bilinmasin: birinchi va oxirgi ustun normali o'rtachalanadi
    const n = g.attributes.normal
    const v = new THREE.Vector3()
    for (let j = 0; j <= nv; j++) {
      const [a, b] = [at(0, j), at(nu, j)]
      v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
      n.setXYZ(a, v.x, v.y, v.z)
      n.setXYZ(b, v.x, v.y, v.z)
    }
  }
  return g.toNonIndexed()
}

/* ── Osmon ── to'q ko'k, ufqda oqarib boradi, oq to'p bulutlar. Aylana bo'ylab bir marta o'raladi */
export const HAZE = NOON.haze // ufq va tuman rangi
export const skyTexture = () =>
  texture(4096, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h)
    for (const [t, c] of [[0, '#174b98'], [0.5, '#2c69b8'], [0.74, '#4f8ed0'], [0.87, '#86b6e0'], [0.96, HAZE], [1, HAZE]]) gr.addColorStop(t, c)
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    const r = rng(14)
    const puff = (x, y, R, col, a) => {
      for (const dx of [-w, 0, w]) {
        if (x + dx < -R || x + dx > w + R) continue
        const q = g.createRadialGradient(x + dx, y, 0, x + dx, y, R)
        q.addColorStop(0, `rgba(${col},${a})`)
        q.addColorStop(0.55, `rgba(${col},${a * 0.72})`)
        q.addColorStop(1, `rgba(${col},0)`)
        g.fillStyle = q
        g.fillRect(x + dx - R, y - R, R * 2, R * 2)
      }
    }
    // ufqqa yaqin bulutlar kichik va zich, tepadagilari katta va siyrak
    for (let i = 0; i < 84; i++) {
      const t = r()
      const y = h * (0.42 + 0.49 * t ** 0.62)
      const size = (1 - t ** 0.62) * 105 + 11
      const x = r() * w
      const list = Array.from({ length: 34 }, () => {
        const u = (r() + r() - 1) * 0.88
        const top = 1 - u * u
        return [x + u * size * 2.1, y - r() * size * 0.85 * top, size * (0.16 + r() * 0.26) * (0.74 + 0.42 * top)]
      })
      for (const [a, b, R] of list) puff(a, b + R * 0.35, R, '168,188,212', 0.3) // tagidagi soya
      for (const [a, b, R] of list) puff(a, b - R * 0.12, R * 0.92, '255,255,255', 0.46)
    }
    // uzoqdagi shahar va daraxtlar chizig'i: ko'kimtir tumanda
    const line = (col, base, amp, step, seed) => {
      const q = rng(seed)
      g.fillStyle = col
      g.beginPath()
      g.moveTo(0, h)
      const first = base - q() * amp
      g.lineTo(0, first)
      for (let x = step; x < w; x += step) g.lineTo(x, base - q() * amp)
      g.lineTo(w, first)
      g.lineTo(w, h)
      g.fill()
    }
    g.fillStyle = '#aebfce'
    for (let i = 0; i < 230; i++) {
      const [x, W, H] = [r() * w, 5 + r() * 13, 4 + r() * (r() < 0.12 ? 19 : 10)]
      g.fillRect(x, h * 0.984 - H, W, H + 20)
    }
    line('#93a998', h * 0.982, 7, 7, 3)
    line('#7d9a80', h * 0.99, 6, 5, 4)
  })

/** Mayda donador yer teksturasi: rangni vertex beradi */
export const turfTexture = () =>
  texture(1024, 1024, (g, S) => {
    g.fillStyle = '#eeeeee'
    g.fillRect(0, 0, S, S)
    grain(g, S, S, 60000, 5, 0.3, 3)
    const r = rng(8)
    for (let i = 0; i < 60; i++) {
      const [x, y, R] = [r() * S, r() * S, S * (0.04 + r() * 0.1)]
      const dark = r() < 0.5
      for (const dx of [-S, 0, S])
        for (const dy of [-S, 0, S]) {
          const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R)
          q.addColorStop(0, dark ? 'rgba(70,70,70,0.2)' : 'rgba(255,255,255,0.22)')
          q.addColorStop(1, dark ? 'rgba(70,70,70,0)' : 'rgba(255,255,255,0)')
          g.fillStyle = q
          g.fillRect(x + dx - R, y + dy - R, R * 2, R * 2)
        }
    }
  }, true)
