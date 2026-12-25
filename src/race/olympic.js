import * as THREE from 'three'
import { grain, rng, texture } from '../scene/NightStreet'
import { rise, skin, sunny } from './day'
import plan from './yangi.json'

// ─────────────────────────────────────────────────────────────────────────────
//  "Yangi O'zbekiston yo'li" yonidagi binolar, kunduzi: Mustaqillik monumenti, Olimpiya shaharchasi (stadion, velotrek,
//  sport saroylari, mash'ala), universitet, ko'rgazma markazi. O'rni va o'lchami — yangi.json (OpenStreetMap, tools/magistral.mjs).
//  Shakl va ranglar noldan kodda chizilgan: fotosurat ishlatilmagan, belgi va yozuvlar (olimpiya halqalari ham) qo'yilmagan.
// ─────────────────────────────────────────────────────────────────────────────

const { PI, cos, sin, abs, min, max, sign } = Math
const mix = (a, b, t) => a + (b - a) * t
const smooth = (t) => { const k = min(1, max(0, t)); return k * k * (3 - 2 * k) }
// jadval bo'yicha silliq egri chiziq: rows = [[t, qiymat…]]
const curve = (rows) => (t) => {
  const i = max(1, rows.findIndex((q) => q[0] >= t))
  const [a, b] = [rows[i - 1], rows[i]]
  const k = smooth((t - a[0]) / (b[0] - a[0]))
  return a.slice(1).map((v, j) => mix(v, b[j + 1], k))
}

/* ── Teksturalar ── */

// Velotrek devori: qavat-qavat yog'och rangli taxtalar (butun balandlik bitta tekstura)
const slats = () =>
  texture(1024, 512, (g, w, h) => {
    const r = rng(5)
    g.fillStyle = '#5a3a22'
    g.fillRect(0, 0, w, h)
    const n = 17
    for (let i = 0; i < n; i++) {
      const y = (i * h) / n
      const gr = g.createLinearGradient(0, y, 0, y + h / n)
      gr.addColorStop(0, '#d39a5c')
      gr.addColorStop(0.6, '#b97c43')
      gr.addColorStop(0.62, '#6b4526')
      gr.addColorStop(1, '#4a2f1b')
      g.fillStyle = gr
      g.fillRect(0, y, w, h / n)
      for (let x = 0; x < w; x += 16) {
        g.fillStyle = `rgba(${r() < 0.5 ? '255,220,170' : '60,34,16'},${r() * 0.16})`
        g.fillRect(x, y, 16, (h / n) * 0.62)
      }
    }
  }, true)

// Oq qobiqlar: gorizontal ingichka lamellar, tik choklar
const shell = () =>
  texture(1024, 1024, (g, S) => {
    g.fillStyle = '#f2f3f3'
    g.fillRect(0, 0, S, S)
    for (let y = 0; y < S; y += 32) {
      g.fillStyle = 'rgba(96,108,122,0.5)'
      g.fillRect(0, y, S, 6)
      g.fillStyle = 'rgba(255,255,255,0.8)'
      g.fillRect(0, y + 6, S, 5)
    }
    g.fillStyle = 'rgba(120,132,146,0.35)'
    for (let x = 0; x < S; x += 64) g.fillRect(x, 0, 3, S)
  }, true)

// Tomlar: oq membrana, radial choklar
const roof = () =>
  texture(1024, 256, (g, w, h) => {
    g.fillStyle = '#efefec'
    g.fillRect(0, 0, w, h)
    grain(g, w, h, 5000, 6, 0.06, 4)
    g.fillStyle = 'rgba(120,128,138,0.55)'
    for (let x = 0; x < w; x += 128) g.fillRect(x, 0, 5, h)
    g.fillStyle = 'rgba(120,128,138,0.22)'
    for (let x = 64; x < w; x += 128) g.fillRect(x, 0, 3, h)
  }, true)

const pane = (g, x, y, w, h, r, base) => {
  const k = 0.8 + r() * 0.45
  const gr = g.createLinearGradient(0, y, 0, y + h)
  gr.addColorStop(0, `rgb(${base.map((c) => c * k * 1.5)})`)
  gr.addColorStop(1, `rgb(${base.map((c) => c * k)})`)
  g.fillStyle = gr
  g.fillRect(x, y, w, h)
}
// Oddiy bino: och devor, 16 × 16 deraza
const windows = () =>
  texture(1024, 1024, (g, S) => {
    const r = rng(17)
    const c = S / 16
    g.fillStyle = '#ece6da'
    g.fillRect(0, 0, S, S)
    grain(g, S, S, 9000, 18, 0.06)
    for (let y = 0; y < 16; y++) {
      g.fillStyle = 'rgba(120,108,92,0.35)'
      g.fillRect(0, y * c, S, 3)
      for (let x = 0; x < 16; x++) {
        g.fillStyle = '#fbf8f2'
        g.fillRect(x * c + 10, y * c + 13, c - 20, c - 24)
        pane(g, x * c + 14, y * c + 17, c - 28, c - 32, r, [48, 66, 88])
        g.fillStyle = '#fbf8f2'
        g.fillRect(x * c + c / 2 - 1.5, y * c + 17, 3, c - 32)
      }
    }
  }, true)

// Universitet: baland oq ustunlar orasida to'q yashil-ko'k shisha (butun balandlik, eniga 8 oraliq)
const columns = () =>
  texture(1024, 512, (g, w, h) => {
    const r = rng(27)
    const c = w / 8
    for (let i = 0; i < 8; i++) {
      for (let y = 0; y < 4; y++) for (let k = 0; k < 2; k++) pane(g, i * c + (k * c) / 2, (y * h) / 4, c / 2, h / 4, r, [24, 58, 66])
      g.fillStyle = 'rgba(225,232,232,0.75)'
      for (let y = 1; y < 4; y++) g.fillRect(i * c, (y * h) / 4 - 3, c, 6)
      g.fillRect(i * c + c / 2 - 2, 0, 4, h)
      g.fillStyle = '#f1ece0'
      g.fillRect(i * c, 0, 22, h)
      g.fillStyle = 'rgba(20,30,40,0.35)'
      g.fillRect(i * c + 22, 0, 9, h)
    }
  }, true)

// Ko'rgazma markazi: to'q sariq devor, katta ravoqlar (butun balandlik, eniga 4 ravoq)
const arcade = () =>
  texture(1024, 512, (g, w, h) => {
    const c = w / 4
    g.fillStyle = '#dd7440'
    g.fillRect(0, 0, w, h)
    grain(g, w, h, 9000, 31, 0.07)
    for (let i = 0; i < 4; i++) {
      const [x0, x1, m] = [i * c + 34, (i + 1) * c - 34, (i + 0.5) * c]
      for (const [d, col] of [[0, '#c55c2c'], [14, '#3b2a26']]) {
        g.fillStyle = col
        g.beginPath()
        g.moveTo(x0 + d, h)
        g.lineTo(x0 + d, h * 0.52)
        g.quadraticCurveTo(x0 + d, h * 0.22 + d, m, h * 0.16 + d * 1.4)
        g.quadraticCurveTo(x1 - d, h * 0.22 + d, x1 - d, h * 0.52)
        g.lineTo(x1 - d, h)
        g.fill()
      }
      g.fillStyle = 'rgba(150,190,205,0.4)'
      for (let k = 1; k < 5; k++) g.fillRect(x0 + (k * (x1 - x0)) / 5, h * 0.4, 4, h)
      g.fillStyle = '#f0a274'
      g.fillRect(i * c, 0, 20, h)
    }
    g.fillStyle = '#f0a274'
    g.fillRect(0, 0, w, 24)
  }, true)

export const DAY_FACADES = { slats, shell, roof, windows, columns, arcade }

/* ── Yordamchi qismlar ── */

/** o = [x, z, bo'yi, eni, burchak°] atrofida ishlaydi: mahalliy (a, y, b) nuqtani dunyo koordinatasiga o'tkazadi */
function placer([x, z, w = 0, d = 0, deg = 0], base = rise(z)) {
  const [c, s] = [cos((deg * PI) / 180), sin((deg * PI) / 180)]
  return { base, w: w / 2, d: d / 2, at: (a, y, b) => [x + a * c - b * s, base + y, z + a * s + b * c] }
}
// superellips: n = 2 — ellips, kattasi — burchaklari yumaloq to'rtburchak
const oval = (u, n = 2) => {
  const [c, s] = [cos(u * 2 * PI), sin(u * 2 * PI)]
  return [sign(c) * abs(c) ** (2 / n), sign(s) * abs(s) ** (2 / n)]
}
const tileUv = (g, ku, kv) => {
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ku, uv.getY(i) * kv)
  return g
}
const prism = (p, y0, y1, repeatU, out, { k = 1, tint = '#fff', top = '#d8d5cc', eave = 0 }, add) => {
  // devorlar: uv.x — metr / repeatU, uv.y — 0…1 butun balandlik
  const area = p.reduce((s, [x, z], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * z }, 0)
  const ring = area > 0 ? p : [...p].reverse()
  let run = 0
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length]
    const l = Math.hypot(bx - ax, bz - az)
    if (l < 0.2) return
    const g = skin(1, 1, (u, v) => [mix(ax, bx, u), mix(y0, y1, v), mix(az, bz, u)], { flip: false })
    const uv = g.attributes.uv
    const n = max(1, Math.round(l / repeatU.w)) * repeatU.n
    for (let q = 0; q < uv.count; q++) uv.setXY(q, run + uv.getX(q) * n, uv.getY(q) * repeatU.v)
    out.push(sunny(g, tint, k))
  })
  const shape = new THREE.ShapeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))))
  add(shape.rotateX(-PI / 2).translate(0, y1 + (eave ? 1.4 : 0), 0), top)
  if (eave) {
    const [cx, cz] = [0, 1].map((k) => ring.reduce((s, q) => s + q[k], 0) / ring.length)
    const wide = ring.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz); return [x + ((x - cx) / l) * eave, z + ((z - cz) / l) * eave] })
    const band = new THREE.ExtrudeGeometry(new THREE.Shape(wide.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: 1.4, bevelEnabled: false })
    add(band.rotateX(-PI / 2).translate(0, y1, 0), top)
  }
}

/* ── Olimpiya stadioni ── oval oq qobiq, tepasi egar shaklida: ikki yonida baland, uchlarida past */
function stadium({ shell, roof }, add, { o }) {
  const { at, w, d } = placer(o)
  const lift = (u) => cos(u * 4 * PI) * 0.5 + 0.5 // uchlarida 1 emas, yonlarida
  const rim = (u) => 15.5 + 10 * (1 - lift(u))
  // tashqi devor: pastdan qiya kengayib chiqadi, keyin yumaloq qayriladi
  const side = curve([[0, 0.86, 5], [0.45, 0.975, 9.5], [0.78, 1, 13], [1, 0.965, 16]])
  const wall = skin(96, 12, (u, v) => { const [a, b] = oval(u, 2.15); const [k, y] = side(v); return at(a * w * k, y + 2 * v * (1 - lift(u)), b * d * k) }, { ring: true })
  shell.push(sunny(tileUv(wall, 40, 0.5), '#ffffff'))
  const cap = skin(96, 10, (u, v) => {
    const [a, b] = oval(u, 2.15)
    const k = mix(0.965, 0.6, v)
    return at(a * w * k, mix(16 + 2 * (1 - lift(u)), rim(u), smooth(v ** 0.7)) + 1.6 * sin(v * PI), b * d * k)
  }, { ring: true })
  roof.push(sunny(tileUv(cap, 12, 1), '#ffffff'))
  // ichki tomoni: soyadagi tom osti va moviy-yashil o'rindiqlar
  add(skin(72, 3, (u, v) => { const [a, b] = oval(u, 2.15); return at(a * w * mix(0.6, 0.78, v), mix(rim(u) - 0.4, 12, v), b * d * mix(0.6, 0.78, v)) }, { ring: true, flip: true }), '#8d949c')
  add(skin(72, 6, (u, v) => { const [a, b] = oval(u, 2.15); const k = mix(0.8, 0.42, v); return at(a * w * k, mix(14, 1, v), b * d * k) }, { ring: true, flip: true }), (x, y) => (Math.round(y * 2.2) % 4 ? '#2fa7a0' : '#2f6fb8'))
  // pastdagi to'q shisha qavat va qiya ustunlar
  add(skin(72, 1, (u, v) => { const [a, b] = oval(u, 2.15); return at(a * w * 0.8, v * 7, b * d * 0.8) }, { ring: true }), '#3c4852')
  for (let i = 0; i < 44; i++) {
    const [a, b] = oval((i + 0.5) / 44, 2.15)
    const g = skin(1, 1, (u, v) => { const k = mix(0.8, 0.93, v); const e = (u - 0.5) * 1.5; return at(a * w * k - b * e, v * 7.4, b * d * k + a * e) })
    add(g, '#f1f1ee')
  }
}

/* ── Velotrek ── yog'och rangli "qayiq": devori yuqoriga kengayadi, oq tomi egar bo'lib egilgan */
function velodrome({ slats: wood, roof }, add, { o }) {
  const { at, w, d } = placer(o)
  const rim = (a) => 12 + 14 * abs(a) ** 2.2
  const wall = skin(120, 10, (u, v) => {
    const [a, b] = oval(u, 2.1)
    const k = mix(0.8, 1, smooth(v) * 0.35 + v * 0.65)
    return at(a * w * k, mix(4.2, rim(a), v), b * d * k)
  }, { ring: true })
  wood.push(sunny(tileUv(wall, 14, 1), '#ffffff', 1.12))
  // tomi: o'rtasi past, ikki uchi baland; chetida oq hoshiya
  const top = skin(84, 12, (u, v) => {
    const [a, b] = oval(u, 2.1)
    const k = mix(1.015, 0, v)
    return at(a * w * k, 12.2 + 14 * abs(a * k) ** 2.2 + 3.4 * (1 - k * k), b * d * k)
  }, { ring: true })
  const uv = top.attributes.uv
  const p = top.attributes.position
  // choklar eniga: tekstura uzun o'q bo'yicha yotadi
  const [c, s] = [cos((o[4] * PI) / 180), sin((o[4] * PI) / 180)]
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ((p.getX(i) - o[0]) * c + (p.getZ(i) - o[1]) * s) / 42, ((p.getZ(i) - o[1]) * c - (p.getX(i) - o[0]) * s) / 60)
  roof.push(sunny(top, '#ffffff', 0.98))
  for (const b of [-0.12, 0.12]) // tom ustidagi yorug'lik tuynuklari
    for (let i = -3; i <= 3; i++) add(skin(1, 1, (u, v) => { const a = (i + (u - 0.5) * 0.62) * 0.16; return at(a * w, 12.7 + 14 * abs(a) ** 2.2 + 3.4 * (1 - a * a - b * b), (b + (v - 0.5) * 0.05) * d) }), '#75818d')
  add(skin(80, 1, (u, v) => { const [a, b] = oval(u, 2.1); return at(a * w * 0.77, v * 5, b * d * 0.77) }, { ring: true }), '#2c3a44')
  for (let i = 0; i < 40; i++) {
    const [a, b] = oval((i + 0.5) / 40, 2.1)
    add(skin(1, 1, (u, v) => { const k = mix(0.76, 0.84, v); const e = (u - 0.5) * 1.3; return at(a * w * k - b * e, v * 5.4, b * d * k + a * e) }), '#e9e6df')
  }
}

/* ── Suv sporti va yakkakurash saroylari ── yumaloq burchakli oq "tosh" */
function hall({ shell, roof }, add, { o, h }) {
  const { at, w, d } = placer(o)
  const H = max(h, 13)
  const side = curve([[0, 0.9, 0.16], [0.35, 0.98, 0.36], [0.62, 1, 0.56], [1, 0.955, 0.8]])
  shell.push(sunny(tileUv(skin(84, 8, (u, v) => { const [a, b] = oval(u, 3); const [k, y] = side(v); return at(a * w * k, y * H, b * d * k) }, { ring: true }), 24, 0.32), '#ffffff'))
  roof.push(sunny(tileUv(skin(84, 6, (u, v) => { const [a, b] = oval(u, 3); const k = mix(0.955, 0, v); return at(a * w * k, H * (0.8 + 0.2 * smooth(v * 1.6)), b * d * k) }, { ring: true }), 10, 1), '#ffffff', 0.97))
  add(skin(64, 1, (u, v) => { const [a, b] = oval(u, 3); return at(a * w * 0.89, v * H * 0.24, b * d * 0.89) }, { ring: true }), '#34424d')
}

/* ── Olimpiya mash'alasi ── burama kosa, tepasida alanga; oldida favvorali hovuz */
function flame(sets, add, { o }) {
  const { at } = placer(o)
  const H = 32
  const cup = curve([[0, 3.3], [0.38, 2], [0.62, 2.5], [1, 5]])
  for (let i = 0; i < 12; i++) {
    const col = ['#4f463c', '#c9a052', '#8f9297'][i % 3]
    add(skin(2, 22, (u, v) => { const a = ((i + u) / 12) * 2 * PI + v * 2.1; const [k] = cup(v); const q = k * (1 + 0.07 * sin(u * PI)); return at(cos(a) * q, 2 + v * H, sin(a) * q) }), col)
  }
  for (const [R, y, h, col] of [[2.6, 0, 8.5, '#ff9a2e'], [1.6, 0.6, 5.2, '#ffe08a']]) add(new THREE.ConeGeometry(R, h, 10).translate(...at(0, 2 + H + y + h / 2 - 1, 0)), col, 1, 1.25)
  add(skin(48, 2, (u, v) => { const [a, b] = oval(u); const k = mix(17, 5, v); return at(a * k, 2.4 * smooth(v), b * k) }, { ring: true }), '#e8e8e4')
  // hovuz va favvora
  add(new THREE.CircleGeometry(30, 40).rotateX(-PI / 2).translate(...at(24, 0.35, -34)), '#3f8fc0', 1.1)
  add(new THREE.TorusGeometry(30, 0.5, 4, 48).rotateX(PI / 2).translate(...at(24, 0.4, -34)), '#dcdcd6')
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * 2 * PI
    const [R, h] = i < 8 ? [9, 7.5] : [0, 15]
    add(new THREE.ConeGeometry(i < 8 ? 0.22 : 0.45, h, 5, 1, true).translate(...at(24 + cos(a) * R, 0.3 + h / 2, -34 + sin(a) * R)), '#f4faff', 1, 0.95)
  }
}

/* ── Mustaqillik monumenti, 60 m ── uch egri "oyoq" tepaga torayib, uch qanot bo'lib ochiladi; ustunda Humo qushi */
function monument({ roof }, add, { o }) {
  const { at } = placer(o)
  // old tomoni yo'lga (startdan kelayotgan haydovchiga) qaraydi
  const face = Math.atan2(-o[1] - 60, -o[0])
  const prof = curve([[0, 23, 11], [0.1, 19, 8], [0.24, 14.6, 5.6], [0.45, 10, 3.9], [0.7, 6.2, 2.9], [1, 4.2, 2.4]]) // [balandlik ulushi, qirra radiusi, botiq radiusi]
  const R = (u, v) => { const [out, inn] = prof(v); return mix(inn, out, (0.5 + 0.5 * cos(3 * u * 2 * PI)) ** 1.35) }
  const ang = (u) => face + PI / 3 + u * 2 * PI // qirralar yo'nalishi: old tomonda botiq turadi
  const body = skin(96, 30, (u, v) => { const r = R(u, v); return at(cos(ang(u)) * r, v * 30, sin(ang(u)) * r) }, { ring: true })
  const uv = body.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.02, uv.getY(i) * 0.02)
  roof.push(sunny(body, '#f6f0e2', 1.05))
  // qirralar ustidan o'tgan to'q naqshli hoshiya va tepada ochiladigan uch qanot
  ;[41, 45, 38].forEach((top, i) => {
    const a = face + PI / 3 + (i * 2 * PI) / 3
    const [c, s] = [cos(a), sin(a)]
    const blade = (v) => { const y = 24 + (top - 24) * v; return [y, 4.4 + 0.2 * v + 2.4 * v ** 3, mix(3.4, 1.9, v)] }
    for (const [k, col] of [[0, '#f6f0e2'], [-0.75, '#d9c9a6']])
      add(skin(4, 14, (u, v) => { const [y, r, e] = blade(v); const q = (u - 0.5) * 2 * e; const rr = r + k - abs(q) * 0.35; return at(c * rr - s * q, y + (1 - abs(u - 0.5) * 2) * 1.2 * v, s * rr + c * q) }, { flip: k < 0 }), col, 1.04)
    add(skin(1, 30, (u, v) => { const r = prof(v)[0] + 0.12; const q = (u - 0.5) * 1.5; return at(c * r - s * q, v * 30, s * r + c * q) }), (x, y) => (Math.round(y * 1.3) % 2 ? '#6d5a45' : '#a58c68'), 1)
  })
  // old tomoni: tillarang tokcha, ko'k qovurg'ali gumbaz, bronza bo'rtma devor
  const [c, s] = [cos(face), sin(face)]
  const front = (a, y, b) => at(c * b - s * a, y, s * b + c * a)
  add(skin(12, 18, (u, v) => { const e = (u - 0.5) * 2; const y = 5 + v * 23; const [out, inn] = prof(y / 30); return front(e * 0.8 * out, y, mix(inn, out * 0.5, abs(e) ** 1.3) + 0.5) }), (x, y) => (Math.round(y * 0.8) % 3 ? '#caa14e' : '#a37b34'), 1.1)
  add(skin(40, 12, (u, v) => { const a = u * 2 * PI; const r = 4.6 * (v < 0.3 ? 1 + 0.05 * sin((v / 0.3) * PI) : Math.sqrt(max(0, 1 - ((v - 0.3) / 0.7) ** 2.2))) * (1 + 0.045 * cos(a * 20)); return front(cos(a) * r, 7 + v * 8.6, 8.4 + sin(a) * r) }, { ring: true, flip: true }), '#4a93cf', 1.12)
  add(skin(24, 3, (u, v) => { const e = (u - 0.5) * 2; return front(e * 17, v * 6.2, 16.5 - e * e * 4.5 + v * 0.8) }), (x, y) => (Math.round((x + y) * 1.7) % 3 ? '#8a6a3c' : '#5d4a2c'), 1.05)
  add(skin(24, 1, (u, v) => { const e = (u - 0.5) * 2; return front(e * 19.5, 6.2 + v * 1.3 - e * e * 1.2, 19 - e * e * 5 - v * 6) }), '#f6f0e2')
  // panjara ustun
  add(skin(24, 20, (u, v) => { const a = u * 2 * PI + v * 1.4; const r = 0.5 + 2.1 * sin(PI * min(1, 0.12 + v * 0.88)) ** 0.8; return at(cos(a) * r, 27 + v * 25, sin(a) * r) }, { ring: true }), (x, y, z) => (Math.round(y * 1.6) % 2 ^ (Math.round(Math.atan2(z - o[1], x - o[0]) * 6) & 1) ? '#cfd5da' : '#54493f'), 1.05)
  // Humo: halqa bo'lib ko'tarilgan qanotlar, bosh va gavda
  const wing = (a, r, y = 55.2) => front(cos(a) * r, y + sin(a) * r, 0)
  for (let i = 0; i <= 46; i++) {
    const a = mix(-0.32 * PI, 1.32 * PI, i / 46)
    const long = 1.4 + 1.9 * sin((i / 46) * PI * 2 - PI / 2) ** 2
    add(skin(1, 2, (u, v) => wing(a + (u - 0.5) * 0.085 - v * 0.12 * sign(cos(a)), 4.3 + v * long)), i % 2 ? '#e9edf0' : '#b9c2c9', 1.12, 0.9)
  }
  add(skin(44, 1, (u, v) => wing(mix(-0.36 * PI, 1.36 * PI, u), 3.95 + v * 0.5)), '#f3f5f6', 1, 0.95)
  add(new THREE.ConeGeometry(1.15, 5, 8).rotateX(PI).translate(...at(0, 51.6, 0)), '#aeb6bc')
  add(new THREE.SphereGeometry(0.8, 8, 6).translate(...at(0, 54.4, 0)), '#d5dade')
  add(new THREE.ConeGeometry(0.3, 1.6, 6).rotateZ(PI / 2).translate(...at(-1.3, 54.5, 0.3)), '#c9a052')
}

/* ── Ko'rgazma markazi (Central Asian Expo) ── past ravoqli qanotlar, oralab oldinga chiqqan baland bloklar: har birida bitta ulkan ravoq */
function expo(p, y, h, { arcade }, add) {
  prism(p, y, y + h * 0.74, { w: 9, n: 0.25, v: 1 }, arcade, { top: '#e8dccb', k: 1.05 }, add)
  p.forEach(([ax, az], i) => {
    const [bx, bz] = p[(i + 1) % p.length]
    const l = Math.hypot(bx - ax, bz - az)
    if (l < 34) return
    const [dx, dz] = [(bx - ax) / l, (bz - az) / l]
    const n = max(1, Math.round(l / 46))
    for (let k = 0; k <= n; k++) {
      const t = mix(9, l - 9, k / n)
      const [cx, cz, H] = [ax + dx * t, az + dz * t, h * (k % 2 ? 1.12 : 0.98)]
      const at = (u, v) => [cx + dx * u - dz * v, cz + dz * u + dx * v]
      prism([at(-9, -7), at(9, -7), at(9, 7), at(-9, 7)], y, y + H, { w: 18, n: 0.25, v: 1 }, arcade, { top: '#d9743f', k: 1.08 }, add)
    }
  })
}

/* ── Hammasi birga ── */

/**
 * Teksturali qismlar: { nom: [geometriya…] }. Teksturasizlari add(geo, rang, k, even) orqali umumiy to'plamga qo'shiladi.
 * Maydonchalar (yerdagi) — Highway.jsx da.
 */
export function buildPlaces(add) {
  const sets = Object.fromEntries(Object.keys(DAY_FACADES).map((k) => [k, []]))
  const make = { stadion: stadium, velotrek: velodrome, saroy: hall, olov: flame, monument }
  for (const q of plan.joylar) {
    const { kind, h, o, p } = q
    if (make[kind]) make[kind](sets, add, q)
    else if (p) {
      const y = rise(o[1])
      if (kind === 'expo') expo(p, y, h, sets, add)
      else if (kind === 'kutubxona' || /asosiy/i.test(q.name)) prism(p, y, y + h, { w: 6, n: 0.125, v: 1 }, sets.columns, { top: '#e6dfce', eave: 4 }, add)
      else prism(p, y, y + h, { w: 3.4, n: 1 / 16, v: Math.round(h / 3.5) / 16 }, sets.windows, { top: '#cfc9bc', tint: kind === 'bino' ? '#f3e6d2' : '#ffffff' }, add)
    }
  }
  return sets
}
