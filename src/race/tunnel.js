import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { grain, rng, stains, texture } from '../scene/NightStreet'
import { skin, sunny } from './day'
import plan from './qamchiq.json'
import { box, flat } from './Track'

// ─────────────────────────────────────────────────────────────────────────────
//  Qamchiq tunneli, haqiqiy suratlarga qarab (foydalanuvchi bergan ikki kadr):
//   tashqarisi — oq suvoqli devor, tepasida ko'k hoshiya, ikki ravoq atrofida mayda kafel, o'rtada bayroqli baland qism va qorovulxona;
//   ichi — metall listli shift, po'lat ramalar, ikki yonda quvur va kabellar, oq panelli devor, pastida qiya beton to'siq.
//  Ichida hech narsa soya bermaydi: yorug'lik vertex rangiga yozilgan (har 12 m da chiroq + og'izdan kirgan kun yorug'i).
// ─────────────────────────────────────────────────────────────────────────────

const { min, max, abs, round, sin, cos, exp, sqrt, PI } = Math
const smooth = (a, b, t) => { const k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }

export const [T_IN, T_OUT] = plan.tunnel
export const WAY = [-40.9, -26.1] // qarshi yo'l chetlari: ikki tunnel orasida keng ajratuvchi yer bor
export const [L0, R0] = [WAY[0] - 1.2, 19.6] // yo'l uchun kesilgan joy
export const HEAD = 11.4 // tunnel og'zi ustidagi yer balandligi
const MAIN = { cx: 0.35, half: 12.85, wall: 3.4, crown: 8.9 } // poyga tunneli
const SIDE = { cx: (WAY[0] + WAY[1]) / 2, half: 6.7, wall: 2.9, crown: 7.4 } // qarshi yo'lniki

const LAMPS = 12 // chiroqlar oralig'i, m
export const pool = (z) => 0.8 + 0.2 * cos((z * 2 * PI) / LAMPS)
const inside = (z) => min(T_IN - z, z - T_OUT)

/* ── Teksturalar ── */

// Shift: g'ijimlangan ruxlangan list. 1 tekstura = 6 m (yo'l bo'ylab) × 1/4 ravoq
export const vaultTexture = () =>
  texture(1024, 1024, (g, S) => {
    g.fillStyle = '#5b5e61'
    g.fillRect(0, 0, S, S)
    const r = rng(41)
    const W = S / 6
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 3; j++) {
        const [x, y, h] = [i * W, (j * S) / 3, S / 3]
        const k = r()
        g.fillStyle = k < 0.5 ? `rgba(20,22,25,${0.1 + k * 0.5})` : `rgba(205,210,214,${(k - 0.5) * 0.3})`
        g.fillRect(x, y, W, h)
        g.save()
        g.beginPath()
        g.rect(x, y, W, h)
        g.clip()
        // g'ijimlar: yorug' va qorong'i qirralar yonma-yon
        for (let n = 0; n < 26; n++) {
          const [px, py, a, l, w] = [x + r() * W, y + r() * h, 1.57 + (r() - 0.5) * 1.5, 24 + r() * 120, 3 + r() * 15]
          g.save()
          g.translate(px, py)
          g.rotate(a)
          const q = g.createLinearGradient(0, -w, 0, w)
          const hot = r() < 0.24
          q.addColorStop(0, 'rgba(12,13,15,0)')
          q.addColorStop(0.35, `rgba(12,13,15,${0.3 + r() * 0.3})`)
          q.addColorStop(0.55, `rgba(238,242,246,${hot ? 0.85 : 0.12 + r() * 0.24})`)
          q.addColorStop(1, 'rgba(238,242,246,0)')
          g.fillStyle = q
          g.beginPath()
          g.ellipse(0, 0, l, w, 0, 0, 6.29)
          g.fill()
          g.restore()
        }
        g.restore()
        g.fillStyle = 'rgba(10,11,12,0.75)'
        g.fillRect(x, y, 5, h)
        g.fillRect(x, y, W, 4)
        g.fillStyle = 'rgba(226,230,234,0.4)'
        g.fillRect(x + 5, y, 3, h)
        g.fillStyle = 'rgba(8,8,9,0.7)'
        for (let n = 0; n < 9; n++) g.fillRect(x + 12, y + 16 + (n * h) / 9, 4, 4)
      }
    grain(g, S, S, 26000, 14, 0.16, 3)
  }, true)

// Devor: oq panellar, ikki qator. 1 tekstura = 16 × 2.7 m
export const panelTexture = () =>
  texture(2048, 512, (g, w, h) => {
    g.fillStyle = '#e6e8e8'
    g.fillRect(0, 0, w, h)
    const r = rng(23)
    const [N, split] = [10, h * 0.44]
    const W = w / N
    for (let i = 0; i < N; i++)
      for (const [y, d] of [[0, split], [split, h - split]]) {
        const k = r()
        const x = i * W
        const q = g.createLinearGradient(x, y, x + W * (0.4 + r()), y + d)
        q.addColorStop(0, `rgba(255,255,255,${0.2 + r() * 0.5})`)
        q.addColorStop(1, `rgba(120,126,132,${0.1 + k * k * 0.5})`)
        g.fillStyle = q
        g.fillRect(x, y, W, d)
      }
    // tuynuklar: ustunlar va kabel uchun kesilgan tor joylar
    for (const [i, u, v, a, b] of [[2, 0.42, 0.5, 0.15, 0.32], [5, 0.7, 0.16, 0.12, 0.3], [7, 0.36, 0.46, 0.2, 0.34]]) {
      g.fillStyle = '#17191c'
      g.fillRect((i + u) * W, v * h, a * W, b * h)
      g.strokeStyle = 'rgba(120,126,130,0.8)'
      g.lineWidth = 3
      g.strokeRect((i + u) * W, v * h, a * W, b * h)
    }
    g.fillStyle = 'rgba(30,33,37,0.85)'
    for (let i = 0; i < N; i++) g.fillRect(i * W - 2, 0, i % 5 ? 4 : 9, h)
    g.fillRect(0, split - 2, w, 4)
    // pastida kuya va loy sachrashi
    const q = g.createLinearGradient(0, h * 0.5, 0, h)
    q.addColorStop(0, 'rgba(66,58,50,0)')
    q.addColorStop(1, 'rgba(66,58,50,0.5)')
    g.fillStyle = q
    g.fillRect(0, h * 0.5, w, h * 0.5)
    for (let i = 0; i < 90; i++) {
      const [x, y, l] = [r() * w, r() * h * 0.7, 40 + r() * 200]
      const d = g.createLinearGradient(0, y, 0, y + l)
      d.addColorStop(0, `rgba(74,66,58,${0.08 + r() * 0.14})`)
      d.addColorStop(1, 'rgba(74,66,58,0)')
      g.fillStyle = d
      g.fillRect(x, y, 2 + r() * 9, l)
    }
  }, true)

// Tashqi oq suvoq. 1 tekstura = 12 × 12 m
export const plasterTexture = () =>
  texture(1024, 1024, (g, S) => {
    g.fillStyle = '#f6f7f8'
    g.fillRect(0, 0, S, S)
    stains(g, S, 26, 6, '120,124,134', 0.07)
    const r = rng(57)
    for (let i = 0; i < 46; i++) {
      const [x, y, l] = [r() * S, r() * S * 0.7, 90 + r() * 330]
      const q = g.createLinearGradient(0, y, 0, y + l)
      q.addColorStop(0, `rgba(96,92,88,${0.03 + r() * 0.07})`)
      q.addColorStop(1, 'rgba(96,92,88,0)')
      g.fillStyle = q
      g.fillRect(x, y, 3 + r() * 14, l)
    }
    grain(g, S, S, 16000, 8, 0.05, 3)
  }, true)

// Ravoq atrofidagi mayda kafel. 1 tekstura = 3 × 3 m
export const tileTexture = () =>
  texture(512, 512, (g, S) => {
    g.fillStyle = '#e4e7ee'
    g.fillRect(0, 0, S, S)
    const r = rng(9)
    const n = 10
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const k = r() * 16
        g.fillStyle = `rgb(${158 + k},${168 + k},${192 + k})`
        g.fillRect((i * S) / n + 3, (j * S) / n + 3, S / n - 6, S / n - 6)
      }
  }, true)

// Yo'l belgilari: 0 — quvib o'tish taqiqlangan, 1 — to'xtash taqiqlangan, 2 — to'g'riga, 3 — o'ngdan aylanib o'ting, 4 — "250 m" taxtachasi
const MARKS = 5
export const marksTexture = () =>
  texture(256 * MARKS, 256, (g) => {
    const disc = (i, ...rings) => { for (const [R, c] of rings) { g.fillStyle = c; g.beginPath(); g.arc(i * 256 + 128, 128, R, 0, 6.29); g.fill() } }
    const line = (x0, y0, x1, y1, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke() }
    disc(0, [127, '#c8202a'], [97, '#f6f6f4'])
    for (const [x, c] of [[62, '#c8202a'], [134, '#16181c']]) {
      g.fillStyle = c
      g.fillRect(x, 124, 60, 26)
      g.fillRect(x + 11, 100, 38, 26)
      for (const q of [10, 42]) g.fillRect(x + q, 148, 10, 12)
    }
    disc(1, [127, '#c8202a'], [100, '#1c4fa8'])
    line(256 + 58, 58, 256 + 198, 198, 25, '#c8202a')
    line(256 + 198, 58, 256 + 58, 198, 25, '#c8202a')
    for (const [i, a] of [[2, 0], [3, 2.36]]) {
      disc(i, [127, '#f4f5f6'], [120, '#1f6fd0'])
      g.save()
      g.translate(i * 256 + 128, 128)
      g.rotate(a)
      g.fillStyle = '#ffffff'
      g.fillRect(-13, -40, 26, 118)
      g.beginPath()
      g.moveTo(0, -88)
      g.lineTo(46, -28)
      g.lineTo(-46, -28)
      g.fill()
      g.restore()
    }
    g.fillStyle = '#f5f5f2'
    g.fillRect(4 * 256, 0, 256, 256)
    g.strokeStyle = '#15171c'
    g.lineWidth = 9
    g.strokeRect(4 * 256 + 12, 66, 232, 124)
    g.fillStyle = '#15171c'
    g.font = '800 92px Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('250 m', 4 * 256 + 128, 132, 210)
  })
const mark = (geo, i) => {
  const uv = geo.attributes.uv
  for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / MARKS)
  return geo
}

/* ── Shakllar ── */

// ravoq konturi: u 0…1 chapdan o'ngga, pastdan tepaga va yana pastga
const arch = ({ cx, half, wall, crown }, grow = 0) => (u) => {
  const a = PI * (1 - u)
  return [cx + cos(a) * (half + grow), wall + sin(a) * (crown - wall + grow)]
}
// ravoqqacha bo'lgan balandlik, markazdan d metr yonda
const under = ({ half, wall, crown }, d) => wall + (crown - wall) * sqrt(max(0, 1 - (d / half) ** 2))

const _c = new THREE.Color()
/** Tunnel ichidagi yorug'lik: sovuqroq oq chiroq + og'izdan kirgan kun yorug'i (reach — necha metrgacha yetadi) */
const lit = (hex, k = 1, reach = 17) => (x, y, z) => {
  const day = exp(-max(0, inside(z)) / reach)
  const p = pool(z) * (1 - day * 0.5)
  _c.set(hex)
  return _c.setRGB(_c.r * k * (0.6 * p + 0.62 * day), _c.g * k * (0.58 * p + 0.62 * day), _c.b * k * (0.53 * p + 0.64 * day))
}

/** Po'lat rama: ravoq bo'ylab qovurg'a; tie — tepasida ko'ndalang to'sin va osma ustunchalar. z = 0 atrofida, joyi va yorug'ligi har nusxada */
function frameGeometry(tie) {
  const list = []
  const [a, b] = [arch(MAIN, -0.04), arch(MAIN, -0.3)]
  const shade = (g, k) => list.push(sunny(flat(g), (x, y) => _c.set('#8c9196').multiplyScalar(k * (0.55 + 0.5 * smooth(8.6, 4, y))), 1, 1))
  shade(skin(30, 1, (u, v) => [...b(u), (v - 0.5) * 0.24]), 0.8)
  for (const s of [-1, 1]) shade(skin(30, 1, (u, v) => [...(v ? b(u) : a(u)), s * 0.12]), s > 0 ? 1.25 : 0.5)
  const bar = (p, q, w, k = 1) => {
    const [m, n] = [new THREE.Vector3(...p, 0), new THREE.Vector3(...q, 0)]
    const g = new THREE.BoxGeometry(w, m.distanceTo(n), w * 0.8)
    g.applyMatrix4(new THREE.Matrix4().compose(m.clone().add(n).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n.sub(m).normalize()), new THREE.Vector3(1, 1, 1)))
    shade(g, k)
  }
  const { cx, half } = MAIN
  for (const s of [-1, 1]) {
    // quvurlar turadigan tirgak
    bar([cx + s * (half - 0.2), 3.95], [cx + s * (half - 2.9), 5.95], 0.1, 1.1)
    bar([cx + s * (half - 2.9), 5.95], [cx + s * (half - 2.9), under(MAIN, half - 2.9) - 0.1], 0.08)
  }
  if (tie) {
    bar([cx - 9.2, 7.05], [cx + 9.2, 7.05], 0.17, 1.35)
    for (const d of [-6.4, -2.2, 2.2, 6.4]) bar([cx + d, 7.05], [cx + d, under(MAIN, d) - 0.1], 0.08)
    for (const s of [-1, 1]) bar([cx + s * 9.2, 7.05], [cx + s * 10.9, 5.1], 0.14, 1.2)
  }
  for (const g of list) for (const k of ['normal', 'uv']) g.deleteAttribute(k)
  const g = mergeGeometries(list)
  list.forEach((x) => x.dispose())
  return g
}

/**
 * sets — material bo'yicha yig'iladigan bo'laklar: vault, panel, plaster, tile, marks, concrete; add(geo, rang, k, even) — rangli bo'lak.
 * land(x, z) — yer balandligi. Qaytadi: chiroqlar, chiqish belgilari va ramalar (nusxa ko'chiriladigan narsalar).
 */
export function buildTunnel(sets, add, land) {
  const put = (set, g, col, k = 1, even) => sets[set].push(sunny(flat(g), col, k, even))
  const metres = (g, tile, f = (x, y, z) => [x + z, y]) => {
    const [p, uv] = [g.attributes.position, g.attributes.uv]
    for (let i = 0; i < p.count; i++) uv.setXY(i, ...f(p.getX(i), p.getY(i), p.getZ(i)).map((v) => v / tile))
    return g
  }

  /* ichi */
  const run = (o, z0, z1, k, reach) => {
    const seg = max(2, round((z0 - z1) / 3))
    const Z = (v) => z0 + (z1 - z0) * v
    const bow = arch(o)
    const vault = skin(24, seg, (u, v) => { const [x, y] = bow(u); return [x, y, Z(v)] })
    const [p, uv] = [vault.attributes.position, vault.attributes.uv]
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) / 6, uv.getX(i) * 4)
    // chiroqlar ikki yonda: shiftning o'rtasi qorong'i
    const metal = lit('#c3c7ca', k, reach)
    put('vault', vault, (x, y, z) => metal(x, y, z).multiplyScalar(0.62 + 1.25 * exp(-(((abs(x - o.cx) / o.half - 0.68) / 0.24) ** 2))), 1, 1)
    for (const s of [-1, 1]) {
      const at = (d) => o.cx + s * (o.half - d)
      const wall = skin(seg, 3, (u, v) => [at(0.05), 0.8 + (o.wall - 0.65) * v, Z(u)])
      const [q, w] = [wall.attributes.position, wall.attributes.uv]
      for (let i = 0; i < q.count; i++) w.setXY(i, q.getZ(i) / 16, w.getY(i))
      const white = lit('#eceeee', k * 1.22, reach)
      put('panel', wall, (x, y, z) => white(x, y, z).multiplyScalar(0.78 + 0.3 * smooth(0.6, 3.4, y)), 1, 1)
      add(box(0.14, 0.16, z0 - z1, at(0.08), o.wall + 0.2, (z0 + z1) / 2, seg), lit('#4a4e52', k, reach), 1, 1)
      // pastidagi qiya beton to'siq, 3 m lik bo'laklar
      const lip = [[0.72, 0], [0.66, 0.12], [0.34, 0.42], [0.24, 0.86], [0.04, 0.86]]
      const block = skin(seg, lip.length - 1, (u, v) => { const [d, y] = lip[round(v * (lip.length - 1))]; return [at(d), y, Z(u)] })
      const grey = lit('#c9c5bb', k * 1.05, reach)
      put('concrete', metres(block, 8, (x, y, z) => [z, y + x]), (x, y, z) => grey(x, y, z).multiplyScalar(0.62 + 0.42 * smooth(0, 0.8, y)), 1, 1)
      const seam = lit('#2c2a27', k, reach)
      for (let z = z0 - 3; z > z1; z -= 3) add(new THREE.PlaneGeometry(0.05, 0.62).rotateX(-0.72).rotateY(-s * PI / 2).translate(at(0.44), 0.45, z), seam, 1, 1)
    }
  }
  run(MAIN, T_IN, T_OUT, 1, 17)
  // qarshi yo'lniki: ikki og'zidan ozroq ko'rinadi, ichi qorong'i
  for (const [a, b] of [[T_IN, T_IN - 90], [T_OUT + 90, T_OUT]]) {
    run(SIDE, a, b, 0.55, 12)
    add(new THREE.PlaneGeometry(SIDE.half * 2, SIDE.crown + 1).translate(SIDE.cx, SIDE.crown / 2, a === T_IN ? b : a), '#070708', 1, 0.3)
  }

  // quvurlar va kabel novi: yo'l bo'ylab uzluksiz
  const long = round((T_IN - T_OUT) / 4)
  const tube = (x, y, r, hex, k) => {
    const c = lit(hex, k)
    const g = skin(7, long, (u, v) => [x + cos(u * 2 * PI) * r, y + sin(u * 2 * PI) * r, T_IN + (T_OUT - T_IN) * v], { ring: true })
    add(g, (px, py, z) => c(px, py, z).multiplyScalar(0.55 + (0.75 * (py - y + r)) / (2 * r)), 1, 1)
  }
  for (const s of [-1, 1]) {
    const at = (d) => MAIN.cx + s * (MAIN.half - d)
    tube(at(0.95), 4.62, 0.13, '#b9bdbf', 1)
    tube(at(1.35), 4.98, 0.17, '#9fa4a6', 1)
    tube(at(1.95), 5.42, 0.21, '#c4c7c8', 1)
    tube(at(2.45), 5.76, 0.09, '#5b5f63', 1)
    tube(at(0.6), 4.3, 0.07, '#2b2d30', 1)
    add(box(0.5, 0.07, T_IN - T_OUT, at(3.2), 6.12, (T_IN + T_OUT) / 2, long), lit('#4d5154', 0.9), 1, 1)
  }

  // devordagi eshik va tuynuklar
  const exits = []
  for (let z = T_IN - 34, i = 0; z > T_OUT + 14; z -= 58, i++)
    for (const s of [-1, 1]) {
      const q = z - (s > 0 ? 0 : 27)
      if (q < T_OUT + 8) continue
      const slab = (w, h, dz, y, d, hex, k = 1) => add(box(0.06, h, w, MAIN.cx + s * (MAIN.half - d), y, q + dz), lit(hex, k), 1, 1)
      slab(3.6, 2.5, 0, 2.15, 0.1, '#2a2d31')
      slab(1.05, 2.2, -1, 2, 0.14, '#a7adb1')
      slab(1.5, 1.05, 0.75, 2.35, 0.14, '#e9ecec', 1.2)
      slab(1.26, 0.82, 0.75, 2.35, 0.18, '#101418')
      if (i % 2) slab(0.5, 0.7, 2.3, 1.75, 0.2, '#e07a14', 1.2) // SOS telefoni
      exits.push({ pos: [MAIN.cx + s * (MAIN.half - 0.2), 3.18, q - 1], scale: [0.07, 0.24, 0.62] })
    }

  // chiroqlar va ramalar
  const leds = []
  for (let z = LAMPS * Math.floor((T_IN - 4) / LAMPS); z > T_OUT + 4; z -= LAMPS)
    for (const s of [-1, 1]) leds.push({ pos: [MAIN.cx + s * (MAIN.half - 3.7), under(MAIN, MAIN.half - 3.7) - 0.36, z], scale: [0.26, 0.1, 1.9] })
  const frames = [[], []]
  for (let z = T_IN - 3, i = 0; z > T_OUT + 2; z -= 4, i++) {
    const day = exp(-max(0, inside(z)) / 17)
    const p = pool(z)
    frames[i % 2].push({ pos: [0, 0, z], color: new THREE.Color(0.78 * p + 0.5 * day, 0.75 * p + 0.5 * day, 0.69 * p + 0.52 * day) })
  }

  /* tashqarisi */
  const [XL, XR, TOP] = [L0 - 2.4, R0 + 0.8, 12.3] // oq devorning chetlari va tepasi
  const [B0, B1] = [SIDE.cx + SIDE.half + 1.4, MAIN.cx - MAIN.half - 1.4] // o'rtadagi baland qism
  const mid = (B0 + B1) / 2
  const crest = (x) => 14.7 + 0.95 * exp(-(((x - mid) / (B1 - B0) / 0.21) ** 2)) // tepasi o'rtada to'lqindek ko'tariladi
  const hole = (o, grow = 0) => {
    const f = arch(o, grow)
    const h = new THREE.Path()
    h.moveTo(o.cx - o.half - grow, -0.9)
    for (let i = 0; i <= 32; i++) h.lineTo(...f(i / 32))
    h.lineTo(o.cx + o.half + grow, -0.9)
    h.closePath()
    return h
  }
  const shape = (pts, holes = []) => Object.assign(new THREE.Shape(pts.map((q) => new THREE.Vector2(...q))), { holes })
  const xs = Array.from({ length: 25 }, (_, i) => B0 + ((B1 - B0) * i) / 24)
  const NAVY = '#39438c'
  for (const [z, s] of [[T_IN, 1], [T_OUT, -1]]) {
    const slab = (geo, back, front, set, col, k) => { // [back, front] — devor sirtidan orqaga va oldinga, m
      const g = new THREE.ExtrudeGeometry(geo, { depth: front + back, bevelEnabled: false }).translate(0, 0, s > 0 ? z - back : z - front)
      if (set === 'plain') add(g, col, k)
      else put(set, metres(g, set === 'concrete' ? 8 : 12), col, k)
    }
    const at = (w, h, d, x, y, out) => box(w, h, d, x, y, z + s * (out - d / 2)) // old yuzi devordan out metr oldinda
    const WHITE = [s > 0 ? '#f3f5fa' : '#dfe4ee', 1.62]
    slab(shape([[XL, -1], [XL, TOP], [XR, TOP], [XR, -1]], [hole(MAIN), hole(SIDE)]), 1.1, 0.2, 'plaster', ...WHITE)
    slab(shape([[B0, -1], ...xs.map((x) => [x, crest(x)]), [B1, -1]]), 1.1, 0.75, 'plaster', ...WHITE)
    // ko'k hoshiya
    slab(shape([...xs.map((x) => [x, crest(x)]), ...xs.toReversed().map((x) => [x, crest(x) + 0.46])]), 1.3, 1, 'plain', NAVY, 1.5)
    for (const [a, b] of [[XL - 0.2, B0], [B1, XR + 0.2]]) {
      add(at(b - a, 0.46, 1.8, (a + b) / 2, TOP + 0.22, 0.5), NAVY, 1.5)
      put('plaster', metres(at(b - a - 0.2, 1.75, 0.2, (a + b) / 2, TOP - 0.87, 0.34), 12), ...WHITE) // hoshiya ostidagi bo'rtma belbog'
      add(at(b - a - 0.2, 0.09, 0.05, (a + b) / 2, TOP - 1.79, 0.23), '#a9afbd')
    }
    // o'rtadagi qismning tik qirralari
    for (const q of [-1, 1]) for (const d of [0.55, 1.35, 2.15]) put('plaster', metres(at(0.42, 12.6, 0.3, q > 0 ? B1 - d : B0 + d, 6.3, 0.98), 12), ...WHITE)
    // bayroq: ko'k, oq, yashil, orasida ingichka qizil
    for (const [y, h, c] of [[9.55, 0.62, '#1f86c8'], [8.9, 0.62, '#f5f6f6'], [8.25, 0.62, '#1f9a4d'], [9.22, 0.06, '#cf2a33'], [8.57, 0.06, '#cf2a33']]) add(at(4.9, h, 0.12, mid, y, 0.86), c, 1.45)
    for (const o of [MAIN, SIDE]) {
      // kafel maydoncha va oq ravoq halqasi
      const [w, h] = [o.half + 1.25, o.crown + 1.1]
      put('tile', metres(new THREE.ShapeGeometry(shape([[o.cx - w, -1.2], [o.cx - w, h], [o.cx + w, h], [o.cx + w, -1.2]], [hole(o, 0.7)])).rotateY(s > 0 ? 0 : PI).translate(s > 0 ? 0 : 2 * o.cx, 0, z + s * 0.24), 3), '#ffffff', 1.5)
      const [a, b, c] = [arch(o), arch(o, 0.75), arch(o, -0.05)]
      const front = z + s * 0.62
      // halqa oyoqlari yergacha tushadi
      const leg = (f, v) => { const [x, y] = f(min(1, max(0, (v - 0.08) / 0.84))); return v < 0.08 || v > 0.92 ? [x, o.wall * (v < 0.5 ? v : 1 - v) / 0.08] : [x, y] }
      put('plaster', metres(skin(50, 1, (u, v) => [...leg(v ? b : a, u), front]), 12), '#f4f6fa', 1, s > 0 ? 1.02 : 0.62)
      add(skin(50, 1, (u, v) => [...leg(b, u), front - v * s * 0.5]), '#dfe3ea', 1, 0.72)
      add(skin(50, 1, (u, v) => [...leg(c, u), front - v * s * 1.9]), '#c6cad2', 1, 0.55)
    }
    // osma belgi
    if (s > 0) {
      const [x, y] = [MAIN.cx + 2.4, 7.35]
      put('marks', mark(new THREE.CircleGeometry(0.62, 28).translate(x, y, z + 0.7), 0), '#ffffff', 1, 0.95)
      add(box(0.05, 1.3, 0.05, x, y + 1.1, z + 0.64), '#5e646b')
    }
    // chetlarida tuproqni ushlab turgan beton devor: yer bilan birga pasayadi
    const wing = (x, d) => max(HEAD + 0.5 - max(0, d - 1.5) * 1.05, land(x, z - s * 1.6) + 0.6)
    const steps = [2.2, 3.5, 5, 7, 9, 12, 15, 18]
    slab(shape([[L0 - 18, -9], ...steps.toReversed().map((d) => [L0 - d, wing(L0 - d, d)]), [L0 - 2.2, -9]]), 1.1, 0.05, 'concrete', '#a89e92', 1.15)
    slab(shape([[R0 + 0.6, -9], [R0 + 0.6, wing(R0 + 0.6, 0.6)], ...steps.map((d) => [R0 + d, wing(R0 + d, d)]), [R0 + 18, -9]]), 1.1, 0.05, 'concrete', '#a89e92', 1.15)

    /* qorovulxona: oq uycha, ko'k qiya tom */
    const [hx, hz] = [mid, z + s * 6.4]
    put('plaster', metres(box(5.6, 3, 4.2, hx, 1.5, hz), 12), '#f1f3f8', 1.55)
    const roof = new THREE.ConeGeometry(1, 1.9, 4, 1).rotateY(PI / 4)
    add(roof.scale(4.75, 1, 3.8).translate(hx, 3.95, hz), '#38488f', 1.5)
    add(box(6.7, 0.16, 5.4, hx, 3.02, hz), '#2f3c7d', 1.4)
    const face = (w, h, x, y, c, k) => add(box(w, h, 0.08, hx + x, y, hz + s * 2.12), c, k)
    face(1.05, 2.15, -1.5, 1.08, '#2f4a9a', 1.4)
    face(2.1, 1.15, 1, 1.75, '#e8ebf0', 1.5)
    face(1.9, 0.95, 1, 1.75, '#26323f', 1.2)
  }

  /* yo'l chetidagi belgilar (surattagidek): to'xtash taqiqlangan + 250 m, ajratuvchi yerda ko'k yo'nalish belgilari */
  const sign = (i, x, z, y, r) => {
    put('marks', mark(new THREE.CircleGeometry(r, 30).translate(x, y, z + 0.07), i), '#ffffff', 1, 0.95)
    add(box(0.09, y, 0.09, x, y / 2, z), '#e4e6e8')
  }
  sign(1, 16.4, T_IN + 62, 3.5, 0.62)
  put('marks', mark(new THREE.PlaneGeometry(1.3, 0.64).translate(16.4, 2.5, T_IN + 62.07), 4), '#ffffff', 1, 0.95)
  {
    // taxtacha katakning o'rta qismida chizilgan
    const uv = sets.marks.at(-1).attributes.uv
    for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) > 0.5 ? 0.75 : 0.25)
  }
  sign(2, -15.4, T_IN + 26, 3.1, 0.58)
  sign(3, -14.7, T_IN + 17, 3.1, 0.58)
  for (const [x, z] of [[14.6, T_IN + 34], [14.9, T_IN + 26], [15.2, T_IN + 18]]) {
    add(new THREE.ConeGeometry(0.19, 0.72, 12).translate(x, 0.4, z), (px, y) => (y > 0.3 && y < 0.5 ? '#f3f3f0' : '#f0561c'), 1.3)
    add(box(0.44, 0.05, 0.44, x, 0.03, z), '#d84a16')
  }

  /* ajratuvchi yerdagi baland chiroq ustunlari */
  const mast = (z) => {
    const x = mid
    add(new THREE.CylinderGeometry(0.07, 0.14, 12, 8).translate(x, 6, z), '#d3d6da', 1.1)
    add(box(5, 0.09, 0.09, x, 11.7, z), '#d3d6da', 1.1)
    for (const s of [-1, 1]) add(box(0.9, 0.12, 0.3, x + s * 2.3, 11.62, z), '#eef0f2', 1.1)
  }
  for (let z = T_IN + 24; z < -100; z += 30) mast(z)
  for (let z = T_OUT - 24; z > T_OUT - 200; z -= 30) mast(z)

  return { leds, exits, frames }
}
export const framesOf = () => ({ rib: frameGeometry(false), tie: frameGeometry(true) })
