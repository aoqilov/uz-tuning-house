// Qamchiq dovoni: haqiqiy yo'l va tog'lardan poyga kartasi (npm run qamchiq)
//   --papka D:/tn-temp/qamchiq   yuklab olingan xarita va balandlik fayllari shu yerda saqlanadi, keyingi safar tarmoqqa chiqilmaydi
//
//   src/race/qamchiq.json          balandliklar (30 m to'r), tunnel, elektr minoralari
//   public/maps/qamchiq-yer.webp   tog'lar rasmi: tepadan, quyosh va soyasi bilan
//   public/maps/qamchiq-ufq.webp   uzoqdagi tog' tizmalari: aylana bo'ylab
//
// Yo'l — A373, Qizilsoy tunneli (415 m) va undan oldingi to'g'ri bo'lak. Yo'l va minoralar © OpenStreetMap mualliflari (ODbL),
// balandliklar — NASA SRTM (AWS Terrain Tiles). Rasmlar shu balandliklardan hisoblab chiziladi, fotosurat ishlatilmaydi.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { GOLD } from '../src/race/moods.js'
const sharp = createRequire(import.meta.url)('sharp')

const flag = process.argv.indexOf('--papka')
const DIR = flag > 0 ? process.argv[flag + 1] : 'D:/tn-temp/qamchiq'
const OUT = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url))
mkdirSync(DIR, { recursive: true })

const TUNNEL = 75525264 // OSM: Qizilsoy tunneli, Toshkentdan vodiyga
const PORTAL = 440 // startdan tunnelgacha, m (402 m poyganing marrasi tunnel og'zida turadi)
const [X, Z0, Z1, CELL] = [2700, 1600, -3290, 30] // tog'lar maydoni: −X…X, Z0…Z1
const BBOX = '70.525,41.065,70.565,41.090'

/* ── Yuklash ── */
const get = async (url, file) => {
  const f = `${DIR}/${file}`
  if (!existsSync(f)) {
    const r = await fetch(url, { headers: { 'User-Agent': 'street-plan/1.0' }, signal: AbortSignal.timeout(50_000) })
    if (!r.ok) throw new Error(`${url}: ${r.status}`)
    writeFileSync(f, Buffer.from(await r.arrayBuffer()))
  }
  return readFileSync(f)
}
const { elements } = JSON.parse(await get(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${BBOX}`, 'osm.json'))

// balandliklar: z-daraja plitkalari bitta katta to'rga yig'iladi
async function dem(z, x0, x1, y0, y1) {
  const [w, h] = [(x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256]
  const H = new Float32Array(w * h)
  const jobs = []
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push([x, y])
  while (jobs.length)
    await Promise.all(jobs.splice(0, 8).map(async ([x, y]) => {
      const d = await sharp(await get(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`, `${z}_${x}_${y}.png`)).removeAlpha().raw().toBuffer()
      for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const k = (j * 256 + i) * 3; H[((y - y0) * 256 + j) * w + (x - x0) * 256 + i] = d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768 }
    }))
  const n = 2 ** z * 256
  // silliq (B-splayn) o'qish: SRTM ning zinapoyasi bilinmaydi
  return (lat, lon) => {
    const a = (lat * Math.PI) / 180
    const px = Math.min(w - 3, Math.max(1, ((lon + 180) / 360) * n - x0 * 256 - 0.5))
    const py = Math.min(h - 3, Math.max(1, ((1 - Math.log(Math.tan(a) + 1 / Math.cos(a)) / Math.PI) / 2) * n - y0 * 256 - 0.5))
    const [i, j] = [Math.floor(px), Math.floor(py)]
    const [u, v] = [px - i, py - j]
    const B = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6]
    const [bu, bv] = [B(u), B(v)]
    let s = 0
    for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) s += H[(j + q - 1) * w + i + p - 1] * bu[p] * bv[q]
    return s
  }
}
const near = await dem(13, 5698, 5704, 3065, 3071)
const far = await dem(11, 1422, 1428, 764, 770)

/* ── Yo'l o'qi: tunnel va unga ulangan bo'laklar ── */
const nodes = new Map(elements.filter((e) => e.type === 'node').map((n) => [n.id, n]))
const ways = elements.filter((e) => e.type === 'way' && e.nodes.every((n) => nodes.has(n)))
const road = ways.filter((w) => w.tags?.highway === 'trunk' && w.tags.oneway === 'yes')
const tube = road.find((w) => w.id === TUNNEL)
const ids = [...tube.nodes]
const used = new Set([tube.id])
for (let w; (w = road.find((q) => !used.has(q.id) && q.nodes[0] === ids.at(-1))); ) used.add(w.id), ids.push(...w.nodes.slice(1))
let before = 0
for (let w; (w = road.find((q) => !used.has(q.id) && q.nodes.at(-1) === ids[0])); ) used.add(w.id), ids.unshift(...w.nodes.slice(0, -1)), (before += w.nodes.length - 1)
const P = nodes.get(tube.nodes[0])
const [KY, KX] = [111132, 111320 * Math.cos((P.lat * Math.PI) / 180)]
const flat = (n) => [(n.lon - P.lon) * KX, (n.lat - P.lat) * KY]
const line = ids.map((n) => flat(nodes.get(n)))
const run = [0]
for (let i = 1; i < line.length; i++) run.push(run[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
const S0 = run[before] // tunnel og'zi
const LONG = run[before + tube.nodes.length - 1] - S0
const along = (s) => {
  const d = Math.min(run.at(-1), Math.max(0, s + S0))
  let i = 1
  while (i < run.length - 1 && run[i] < d) i++
  const k = (d - run[i - 1]) / (run[i] - run[i - 1] || 1)
  return [0, 1].map((j) => line[i - 1][j] + (line[i][j] - line[i - 1][j]) * k)
}
// o'yin o'qi: tunnelgacha bo'lgan to'g'ri bo'lak davomi. u — oldinga, r — o'ngga
const back = along(-600)
const u = [-back[0] / Math.hypot(...back), -back[1] / Math.hypot(...back)]
const r = [u[1], -u[0]]
const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }
// haqiqiy yo'l tunneldan keyin buriladi: yaqin atrof yo'l bilan birga suriladi, uzoqdagi tog'lar joyida qoladi
const S_MIN = -900, S_MAX = 1300
const drift = (s) => { const q = along(Math.min(S_MAX, Math.max(S_MIN, s))); const c = Math.min(S_MAX, Math.max(S_MIN, s)); return [q[0] * u[0] + q[1] * u[1] - c, q[0] * r[0] + q[1] * r[1]] }
const table = Array.from({ length: 700 }, (_, i) => { const s = -2000 + i * 10; let [a, b] = [0, 0]; for (let k = -6; k <= 6; k++) { const q = drift(s + k * 15); a += q[0] / 13; b += q[1] / 13 } return [a, b] })
const shift = (s) => { const t = Math.min(698.99, Math.max(0, (s + 2000) / 10)); const i = Math.floor(t); return [0, 1].map((k) => table[i][k] + (table[i + 1][k] - table[i][k]) * (t - i)) }
const world = (x, z) => { // o'yin nuqtasi → [sharqqa, shimolga]
  const s = -z - PORTAL
  const w = 1 - smooth(150, 1000, Math.abs(x))
  const [a, b] = shift(s)
  const [f, o] = [s + a * w, x + b * w]
  return [u[0] * f + r[0] * o, u[1] * f + r[1] * o]
}
const ground = ([e, n], f = near) => f(P.lat + n / KY, P.lon + e / KX)
// yo'l sathi: haqiqiysi ko'tarilib-tushadi, o'yinda tekis. Tog'lar shunga nisbatan o'lchanadi
const raw = Array.from({ length: 111 }, (_, i) => { const s = S_MIN + i * 20; return s > -20 && s < LONG + 20 ? null : ground(along(s)) })
const [ia, ib] = [raw.indexOf(null) - 1, raw.lastIndexOf(null) + 1]
for (let i = ia + 1; i < ib; i++) raw[i] = raw[ia] + ((raw[ib] - raw[ia]) * (i - ia)) / (ib - ia)
const level = (s) => { let [a, n] = [0, 0]; const c = (Math.min(S_MAX, Math.max(S_MIN, s)) - S_MIN) / 20; for (let k = -7; k <= 7; k++) { const i = Math.min(110, Math.max(0, Math.round(c + k))); const q = 1 - Math.abs(k + Math.round(c) - c) / 8; if (q > 0) a += raw[i] * q, (n += q) } return a / n }
const BASE = level(0)
const height = (x, z) => { const w = 1 - smooth(200, 1600, Math.abs(x)); return ground(world(x, z)) - BASE - (level(-z - PORTAL) - BASE) * w }

console.log(`tunnel ${LONG.toFixed(1)} m; yo'l balandligi ${BASE.toFixed(0)} m; yo'nalish ${((Math.atan2(u[0], u[1]) * 180) / Math.PI).toFixed(1)}°`)
console.log('yo\'l sathi (200 m dan):', Array.from({ length: 11 }, (_, i) => Math.round(level(-900 + i * 200))).join(' '))

/* ── 1. Balandliklar to'ri ── */
const [NX, NZ] = [(2 * X) / CELL + 1, (Z0 - Z1) / CELL + 1]
const grid = new Int16Array(NX * NZ)
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) grid[j * NX + i] = Math.round(height(-X + i * CELL, Z0 - j * CELL) * 10)
const delta = Buffer.alloc(grid.length * 2)
for (let k = 0; k < grid.length; k++) delta.writeInt16LE(grid[k] - (k % NX ? grid[k - 1] : k ? grid[k - NX] : 0), k * 2)

/* elektr minoralari: dunyo → o'yin (ketma-ket yaqinlashish) */
const game = ([e, n]) => {
  const [f, o] = [e * u[0] + n * u[1], e * r[0] + n * r[1]]
  let [x, s] = [o, f]
  for (let k = 0; k < 30; k++) { const w = 1 - smooth(150, 1000, Math.abs(x)); const [a, b] = shift(s); x += (o - b * w - x) * 0.6; s += (f - a * w - s) * 0.6 }
  return [Math.round(x), Math.round(-s - PORTAL)]
}
const lines = ways.filter((w) => w.tags?.power === 'line').map((w) => w.nodes.map((n) => game(flat(nodes.get(n)))).filter(([x, z]) => Math.abs(x) < 1300 && z < 900 && z > -2600)).filter((l) => l.length > 1)

/* ── 2. Tog'lar rasmi ── */
const hash = (i, j, s) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const noise = (x, y, s) => { const [i, j] = [Math.floor(x), Math.floor(y)]; let [a, b] = [x - i, y - j]; a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); const [p, q] = [hash(i, j, s), hash(i, j + 1, s)]; return p + (hash(i + 1, j, s) - p) * a + (q + (hash(i + 1, j + 1, s) - q) * a - p - (hash(i + 1, j, s) - p) * a) * b }
const fbm = (x, y, s, n) => { let [v, a] = [0, 0.5]; for (let k = 0; k < n; k++) { v += a * noise(x, y, s + k); x *= 2.03; y *= 2.03; a *= 0.5 } return v / (1 - 0.5 ** n) }
const lin = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
const enc = (v) => { const c = Math.min(1, Math.max(0, v)); return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)) }
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const SUN = GOLD.sun.map((v) => v / Math.hypot(...GOLD.sun))
const C = { grass: lin('#b3a07c'), dry: lin('#a28a66'), scree: lin('#9a7f6d'), green: lin('#84855c'), rock: lin('#85786a'), dark: lin('#5d544c'), snow: lin('#f1f4f8'), bush: lin('#4b4a2c') }
/** Yer rangi: a, b — joyi (m), h — yo'lga nisbatan balandlik, [nx, ny, nz] — normal */
function albedo(a, b, h, nx, ny, nz) {
  const big = fbm(a / 260, b / 260, 3, 4)
  const mid = fbm(a / 42, b / 42, 11, 4)
  const fine = noise(a / 5, b / 5, 23)
  let c = mix(C.grass, C.dry, smooth(0.35, 0.65, big))
  c = mix(c, C.scree, smooth(0.5, 0.72, fbm(a / 150, b / 150, 31, 4)) * 0.75)
  const cold = -nx * 0.66 + nz * 0.55 // shimolga qaragan tomon: nam, ko'katli, qori uzoq turadi
  c = mix(c, C.green, smooth(0.02, 0.3, cold) * 0.5 * (1 - smooth(150, 420, h)))
  // qoya: tik joyda va ayrim qirralarda; qatlam chiziqlari bilan
  const steep = 1 - ny
  const rock = smooth(0.17, 0.34, steep + (mid - 0.5) * 0.22 + (big - 0.5) * 0.12)
  const strata = noise(a / 90, (h + b * 0.12) / 5, 47)
  c = mix(c, mix(C.rock, C.dark, smooth(0.45, 0.75, strata * 0.6 + fine * 0.4)), rock * 0.9)
  c = mix(c, C.bush, smooth(0.6, 0.75, noise(a / 7, b / 7, 71) * 0.6 + mid * 0.5) * 0.5 * (1 - rock) * (1 - smooth(250, 520, h)))
  // qor: balandda hamma joyda, pastda faqat soya tomonda va chuqurchalarda dog'-dog'
  const snow = smooth(0.42, 0.6, (h - 25) / 360 + cold * 1.05 + (mid - 0.5) * 0.8 + (big - 0.5) * 0.6 - rock * 0.4)
  const g = 0.86 + fine * 0.28
  return mix(c.map((v) => v * g), C.snow, snow * (0.8 + fine * 0.2))
}
const light = (nx, ny, nz, open) => { const up = 0.5 + 0.5 * ny; const d = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) * open; return [0, 1, 2].map((k) => GOLD.sky[k] * up + GOLD.bounce[k] * (1 - up) + GOLD.rays[k] * d) }

const PX = 2.5
const [W, HH] = [(2 * X) / PX, (Z0 - Z1) / PX]
const map = new Float32Array(W * HH)
for (let j = 0; j < HH; j++) for (let i = 0; i < W; i++) map[j * W + i] = height(-X + (i + 0.5) * PX, Z0 - (j + 0.5) * PX)
const coarse = Float32Array.from(map)
// mayda notekislik: tik joyda jarlik va qirralar
for (let j = 1; j < HH - 1; j++) for (let i = 1; i < W - 1; i++) {
  const [a, b] = [-X + i * PX, Z0 - j * PX]
  const k = j * W + i
  const slope = Math.hypot(coarse[k + 1] - coarse[k - 1], coarse[k + W] - coarse[k - W]) / (2 * PX)
  const ridge = 1 - Math.abs(2 * fbm(a / 75, b / 75, 5, 4) - 1)
  map[k] += (ridge - 0.6) * (4 + 17 * smooth(0.25, 0.85, slope)) + (noise(a / 9, b / 9, 9) - 0.5) * (0.9 + 3 * smooth(0.4, 0.9, slope))
}
const rgb = Buffer.alloc(W * HH * 3)
// tushgan soya: quyosh tomonga qadamlab yuriladi
const [dx, dz, dy] = [SUN[0] / Math.hypot(SUN[0], SUN[2]), SUN[2] / Math.hypot(SUN[0], SUN[2]), SUN[1] / Math.hypot(SUN[0], SUN[2])]
const shade = new Float32Array(Math.ceil(W / 3) * Math.ceil(HH / 3))
const SW = Math.ceil(W / 3)
for (let j = 0; j * 3 < HH; j++) for (let i = 0; i * 3 < W; i++) {
  const [a, b] = [i * 3, j * 3]
  const h0 = map[b * W + a]
  let open = 1
  for (let t = 14; t < 1500; t *= 1.13) {
    const [p, q] = [Math.round(a + (dx * t) / PX), Math.round(b - (dz * t) / PX)]
    if (p < 0 || q < 0 || p >= W || q >= HH) break
    open = Math.min(open, 1 - smooth(-t * 0.02, t * 0.035, map[q * W + p] - h0 - dy * t))
    if (open < 0.01) break
  }
  shade[j * SW + i] = open
}
const openAt = (i, j) => { const [a, b] = [Math.min(SW - 2, Math.floor(i / 3)), Math.min(Math.ceil(HH / 3) - 2, Math.floor(j / 3))]; const [p, q] = [i / 3 - a, j / 3 - b]; const k = b * SW + a; return (shade[k] * (1 - p) + shade[k + 1] * p) * (1 - q) + (shade[k + SW] * (1 - p) + shade[k + SW + 1] * p) * q }
for (let j = 0; j < HH; j++) for (let i = 0; i < W; i++) {
  const k = j * W + i
  const [l, m, t, d] = [map[i ? k - 1 : k], map[i < W - 1 ? k + 1 : k], map[j ? k - W : k], map[j < HH - 1 ? k + W : k]]
  let [nx, ny, nz] = [l - m, 2 * PX, d - t]
  const n = Math.hypot(nx, ny, nz)
  nx /= n; ny /= n; nz /= n
  const c = albedo(-X + i * PX, Z0 - j * PX, map[k], nx, ny, nz)
  const q = light(nx, ny, nz, openAt(i, j))
  for (let p = 0; p < 3; p++) rgb[k * 3 + p] = enc(c[p] * q[p])
}
// archalar: to'q nuqta va soyasi. Yo'l yaqinida haqiqiy (hajmli) daraxtlar ekiladi — Pass.jsx
let trees = 0
const dot = (i, j, R, k) => { for (let q = -Math.ceil(R); q <= R; q++) for (let p = -Math.ceil(R); p <= R; p++) { const d = Math.hypot(p, q) / R; const [a, b] = [Math.round(i + p), Math.round(j + q)]; if (d > 1 || a < 0 || b < 0 || a >= W || b >= HH) continue; const o = (b * W + a) * 3; const e = k * (1 - d * d * 0.5); rgb[o] *= 1 - e; rgb[o + 1] *= 1 - e * 0.9; rgb[o + 2] *= 1 - e * 0.94 } }
for (let n = 0; n < 60000; n++) {
  const [a, b] = [(hash(n, 1, 5) * 2 - 1) * X, Z1 + hash(n, 2, 5) * (Z0 - Z1)]
  if (Math.abs(a + 7) < 230 && b < 160 && b > -1500) continue
  const [i, j] = [Math.round((a + X) / PX), Math.round((Z0 - b) / PX)]
  const k = Math.min(W * HH - 1, j * W + i)
  const slope = Math.hypot(coarse[k + 1] - coarse[k - 1], (coarse[k + W] ?? 0) - (coarse[k - W] ?? 0)) / (2 * PX)
  const cold = -(coarse[k - 1] - coarse[k + 1]) / (2 * PX)
  if (hash(n, 3, 5) > smooth(0.42, 0.7, fbm(a / 120, b / 120, 91, 3) + cold * 0.12) * (1 - smooth(260, 560, coarse[k])) * smooth(0.08, 0.3, slope)) continue
  const R = 0.9 + hash(n, 4, 5) * 1.1
  dot(i - dx * R * 1.6, j + dz * R * 1.6, R * 1.25, 0.4)
  dot(i, j, R, 0.78)
  trees++
}
await sharp(rgb, { raw: { width: W, height: HH, channels: 3 } }).webp({ quality: 62, effort: 5, smartSubsample: true }).toFile(OUT('public/maps/qamchiq-yer.webp'))

/* ── 3. Uzoqdagi tizmalar: kameradan har tomonga nur yuriladi ── */
const [FW, FH, A0, A1] = [5120, 400, -5, 19] // eni, bo'yi, pastki va yuqori burchak (°)
const [EX, EY, EZ] = [0, 14, -520]
const haze = lin(GOLD.haze)
const out = Buffer.alloc(FW * FH * 4)
const deep = (x, z) => { // uzoqda ham, yaqinda ham balandlik: near qoplagan joyda mayda, narida yirik to'r
  const p = world(x, z)
  const d = Math.hypot(...p)
  if (d < 9500) return ground(p) - BASE
  const k = smooth(9500, 11000, d)
  return (k < 1 ? ground(p) * (1 - k) : 0) + ground(p, far) * k - BASE
}
for (let c = 0; c < FW; c++) {
  const a = ((c + 0.5) / FW) * 2 * Math.PI // 0 — oldinga (−Z), keyin o'ngga
  const [ux, uz] = [Math.sin(a), -Math.cos(a)]
  // maydon chetidan sal ichkaridan boshlanadi: tutashgan joyi yopiladi
  let t = Math.min(X / Math.max(1e-6, Math.abs(ux)), (uz > 0 ? Z0 - EZ : EZ - Z1) / Math.max(1e-6, Math.abs(uz))) * 0.9
  let top = FH // hozirgacha to'ldirilgan eng yuqori qator
  let first = true
  for (; t < 46000 && top > 0; t *= 1.0032) {
    const [x, z] = [EX + ux * t, EZ + uz * t]
    const h = deep(x, z)
    const el = (Math.atan2(h - EY - (t * t) / 1.49e7, t) * 180) / Math.PI // yer egriligi bilan
    const row = Math.max(0, Math.floor(FH - ((el - A0) / (A1 - A0)) * FH))
    if (row >= top) { if (first && t > 3500) first = false; continue }
    const e = Math.max(18, t * 0.004)
    const [hx, hz] = [deep(x + e, z), deep(x, z + e)]
    const rough = (fbm(x / (60 + t / 90), z / (60 + t / 90), 5, 4) - 0.5) * 0.55
    let [nx, ny, nz] = [(h - hx) / e + rough, 1, (h - hz) / e + rough * 0.8]
    const n = Math.hypot(nx, ny, nz)
    nx /= n; ny /= n; nz /= n
    // soya: qo'pol, uch qadam
    let open = 1
    for (const q of [120, 350, 900]) open = Math.min(open, 1 - smooth(-10, 25, deep(x + dx * q, z + dz * q) - h - dy * q))
    const col = albedo(x, z, h, nx, ny, nz)
    const L = light(nx, ny, nz, open)
    const f = Math.min(0.8, Math.max(0, (t - GOLD.fog[0]) / (GOLD.fog[1] - GOLD.fog[0])))
    const px = [0, 1, 2].map((k) => enc(col[k] * L[k] * (1 - f) + haze[k] * f))
    for (let y = first ? FH - 1 : top - 1; y >= row; y--) { const o = (y * FW + c) * 4; out[o] = px[0]; out[o + 1] = px[1]; out[o + 2] = px[2]; out[o + 3] = 255 }
    top = row
    first = false
  }
}
await sharp(out, { raw: { width: FW, height: FH, channels: 4 } }).webp({ quality: 66, alphaQuality: 90, effort: 5, smartSubsample: true }).toFile(OUT('public/maps/qamchiq-ufq.webp'))

writeFileSync(OUT('src/race/qamchiq.json'), `{"manba":"Yo'l va minoralar: © OpenStreetMap contributors, ODbL. Balandliklar: NASA SRTM","tunnel":[${-PORTAL},${-(PORTAL + LONG).toFixed(1)}],"balandlik":${Math.round(BASE)},"maydon":[${X},${Z0},${Z1},${CELL},${NX},${NZ}],"ufq":[${A0},${A1}],\n"simlar":${JSON.stringify(lines)},\n"yer":"${delta.toString('base64')}"}\n`)
console.log(`to'r ${NX}×${NZ}, minoralar ${lines.flat().length}, chizilgan archa ${trees}`)
