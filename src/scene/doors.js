import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// ─────────────────────────────────────────────────────────────────────────────
//  BYD eshik panellari: hajmli detallar. Har bir detal yon ko'rinishda (z, y) chiziladi, qalinlik beriladi
//  va eshik yuzasiga "yopishtiriladi" (surfaceX — modeldan nur bilan o'lchangan egrilik).
//  Har eshikda bir xil materialli detallar bitta geometriyaga birlashtiriladi.
// ─────────────────────────────────────────────────────────────────────────────

const ZS = [-0.8, -0.5, -0.2, 0.1, 0.4, 0.7, 1.0]
const SURF = [
  [0.45, [0.792, 0.793, 0.791, 0.788, 0.782, 0.763, 0.73]],
  [0.65, [0.787, 0.787, 0.784, 0.781, 0.775, 0.755, 0.72]],
  [0.9, [0.779, 0.779, 0.774, 0.771, 0.766, 0.741, 0.71]],
  [1.0, [0.77, 0.774, 0.771, 0.767, 0.763, 0.735, 0.706]],
  [1.1, [0.748, 0.758, 0.758, 0.755, 0.753, 0.73, 0.702]],
  [1.2, [0.735, 0.745, 0.745, 0.745, 0.744, 0.73, 0.705]],
]
const lerpAt = (xs, x) => {
  let i = 0
  while (i < xs.length - 2 && x > xs[i + 1]) i++
  return [i, (x - xs[i]) / (xs[i + 1] - xs[i])]
}
const SY = SURF.map((r) => r[0])
export function surfaceX(z, y) {
  const [i, a] = lerpAt(ZS, THREE.MathUtils.clamp(z, -0.8, 1.05))
  const [j, b] = lerpAt(SY, THREE.MathUtils.clamp(y, 0.45, 1.27))
  const row = (r) => SURF[r][1][i] * (1 - a) + SURF[r][1][i + 1] * a
  return row(j) * (1 - b) + row(j + 1) * b
}

// Ikki eshik: z0 — old chet, z1 — orqa chet, sill — oyna tagidagi chiziq balandligi (old, orqa)
const DOORS = [
  { id: 'f', z0: -0.6, z1: 0.165, sill: [1.168, 1.192], front: true },
  { id: 'r', z0: 0.275, z1: 1.07, sill: [1.2, 1.25] },
]

// Uzun qirralarni bo'laklab chiqadi — detal eshik egriligiga ergashsin
function densify(pts, step = 0.04) {
  const out = []
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step))
    for (let k = 0; k < n; k++) out.push(new THREE.Vector2(p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n))
  })
  return out
}
const smooth = (pts, n = 28) => new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))).getPoints(n).map((p) => [p.x, p.y])

// (z, y) kontur + qalinlik → eshik yuzasidagi detal. side: −1 chap, 1 o'ng; from — yuzadan boshlanish masofasi
function panel(pts, depth, side, { bevel = 0.0015, from = 0 } = {}) {
  let ring = densify(pts)
  if (THREE.ShapeUtils.isClockWise(ring)) ring = ring.reverse()
  let g = new THREE.ExtrudeGeometry(new THREE.Shape(ring), {
    depth: Math.max(0.0004, depth - bevel), bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: bevel > 0.004 ? 5 : 2,
  })
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const z = p.getX(i)
    const y = p.getY(i)
    const d = p.getZ(i) + from
    p.setXYZ(i, side * (surfaceX(z, y) - d), y, z)
    uv.setXY(i, z, y + d) // metrda — charm donachasi uchun
  }
  if (side < 0) {
    // ko'zguda uchburchak yo'nalishi teskari bo'ladi
    for (const a of [p, uv]) {
      const s = a.itemSize
      for (let i = 0; i < a.count; i += 3)
        for (let k = 0; k < s; k++) {
          const t = a.array[(i + 1) * s + k]
          a.array[(i + 1) * s + k] = a.array[(i + 2) * s + k]
          a.array[(i + 2) * s + k] = t
        }
    }
  }
  g.deleteAttribute('normal')
  g = toCreasedNormals(g, 0.6)
  g.clearGroups()
  return g
}

const strip = (z0, z1, a, b) => [[z0, a[0]], [z1, a[1]], [z1, b[1]], [z0, b[0]]]

function buildDoor({ z0, z1, sill, front }, side, add) {
  const Z = (u) => z0 + (z1 - z0) * u
  const at = (pts) => pts.map(([u, y]) => [Z(u), y])

  // yumshoq ustki qism, xrom chiziq, yaltiroq qora panel
  add('doorLeather', panel(strip(z0, z1, sill, [1.079, 1.079]), 0.024, side, { bevel: 0.011 }))
  add('metal', panel(strip(z0, z1, [1.078, 1.078], [1.072, 1.072]), 0.019, side))
  add('gloss', panel(strip(z0, z1, [1.073, 1.073], [0.982, 0.982]), 0.009, side))

  // karnay: qora paneldagi qiya to'rtburchak va gorizontal qovurg'alar
  const top = 1.062
  const bot = 1.006
  const right = (y) => 0.2 + ((y - bot) / (top - bot)) * 0.045
  add('matte', panel(at([[0.035, top], [right(top), top], [right(bot), bot], [0.05, bot]]), 0.0115, side))
  for (let i = 0; i < 8; i++) {
    const y = bot + 0.005 + i * 0.0066
    add('hub', panel(at([[0.052, y + 0.0028], [right(y) - 0.012, y + 0.0028], [right(y) - 0.014, y], [0.054, y]]), 0.0145, side, { bevel: 0.0008 }))
  }

  // silliqlangan metall bezak (oldinga ingichkalashadi) va ostidagi chiziq
  add('brushed', panel([...smooth(at([[0.3, 0.99], [0.42, 1.004], [0.56, 1.013], [1, 1.018]]), 14), [Z(1), 0.987], [Z(0.3), 0.987]], 0.016, side))
  add('metal', panel(strip(z0, z1, [0.986, 0.986], [0.9815, 0.9815]), 0.018, side))

  // tutqich chuqurchasi: yarim oy shakli, ichida qovurg'alar
  const upper = (u) => 0.957 - 0.012 * ((u - 0.2) / 0.55) ** 2
  const lower = (u) => {
    const t = THREE.MathUtils.clamp((u - 0.17) / 0.6, 0, 1)
    return upper(u) - 0.082 * Math.sin(Math.PI * t ** 0.8) ** 0.8
  }
  const us = Array.from({ length: 31 }, (_, i) => 0.17 + (0.6 * i) / 30)
  const moon = (grow) => at([...us.map((u) => [u, upper(u) + grow]), ...us.slice(1, -1).reverse().map((u) => [u, lower(u) - grow])])
  add('metal', panel(moon(0.0035), 0.005, side))
  add('doorPanel', panel(moon(0), 0.0065, side, { bevel: 0.0008 }))
  for (let i = 0; i < 9; i++) {
    const inside = us.filter((u) => upper(u) - 0.007 - i * 0.0068 > lower(u) + 0.004)
    if (inside.length < 4) continue
    const y = (u) => upper(u) - 0.007 - i * 0.0068
    add('metal', panel(at([...inside.map((u) => [u, y(u)]), ...inside.slice().reverse().map((u) => [u, y(u) - 0.0024])]), 0.0085, side, { bevel: 0.0006 }))
  }
  // pastki qora yoy va ochish dastagi
  const arc = us.filter((u) => u > 0.2 && u < 0.62)
  const thick = (u) => 0.003 + 0.02 * Math.sin((Math.PI * (u - 0.2)) / 0.42) // uchlari ingichka
  add('gloss', panel(at([...arc.map((u) => [u, lower(u) + 0.001 + thick(u)]), ...arc.slice().reverse().map((u) => [u, lower(u) + 0.001])]), 0.01, side))
  const lever = us.filter((u) => u >= 0.31 && u <= 0.51)
  add('metal', panel(at([...lever.map((u) => [u, lower(u) + 0.018]), ...lever.slice().reverse().map((u) => [u, lower(u) + 0.006])]), 0.021, side, { bevel: 0.003 }))

  // tirsaklik: orqadan tekis kelib, oldinda yuqoriga ko'tariladigan tutqich
  const armTop = smooth(at([[1, 0.862], [0.7, 0.858], [0.45, 0.852], [0.32, 0.862], [0.2, 0.9], [0.1, 0.942], [0.055, 0.95]]))
  const armBot = smooth(at([[0.02, 0.928], [0.08, 0.895], [0.2, 0.83], [0.34, 0.792], [0.55, 0.782], [1, 0.785]]))
  add('doorPanel', panel([...armTop, ...armBot], 0.062, side, { bevel: 0.014 }))
  // yumshoq yostiq
  add('doorLeather', panel(at([[1, 0.879], [0.56, 0.875], [0.49, 0.866], [0.47, 0.856], [1, 0.856]]), 0.067, side, { bevel: 0.009 }))
  // oyna tugmalari maydonchasi
  add('gloss', panel(at([[0.46, 0.862], [0.31, 0.869], [0.31, 0.85], [0.46, 0.846]]), 0.05, side, { bevel: 0.002, from: 0.004 }))
  for (let i = 0; i < (front ? 4 : 1); i++) {
    const u = 0.335 + (i % 2) * 0.055
    const from = front ? 0.012 + (i >> 1) * 0.02 : 0.02
    add('metal', panel(at([[u, 0.872], [u + 0.034, 0.87], [u + 0.034, 0.858], [u, 0.86]]), 0.014, side, { bevel: 0.002, from }))
  }
  // pastki cho'ntak: och hoshiya va qovurg'ali qora ichki qism
  const pocket = smooth(at([[0.02, 0.66], [0.2, 0.705], [0.45, 0.725], [0.8, 0.7]]), 16)
  add('matte', panel([...pocket, [Z(0.86), 0.5], [Z(0.06), 0.46]], 0.012, side, { bevel: 0.004 }))
  for (let i = 0; i < 24; i++) {
    const y = 0.478 + i * 0.0092
    const [a, b] = [0.078 + Math.max(0, y - 0.65) * 3, 0.838 - Math.max(0, y - 0.5) * 0.3]
    add('hub', panel(at([[a, y + 0.004], [b, y + 0.004], [b, y], [a, y]]), 0.0145, side, { bevel: 0.0008 }))
  }
}

const keyOf = (id, side) => id + (side < 0 ? 'l' : 'r') // fl, fr, rl, rr

// Tirsaklik yuzasidagi tikuv yo'llari: { fl: [yo'l], ... }
export const DOOR_STITCH = Object.fromEntries([-1, 1].flatMap((side) =>
  DOORS.map(({ id, z0, z1 }) => [keyOf(id, side), [
    [[0.99, 0.842], [0.7, 0.839], [0.46, 0.834], [0.33, 0.843], [0.21, 0.876], [0.12, 0.914]].map(([u, y]) => {
      const z = z0 + (z1 - z0) * u
      return [side * (surfaceX(z, y) - 0.0625), y, z]
    }),
  ]]),
))

// Eshiklar orasidagi ustunning tashqi (kuzov rangidagi) yuzasi — eshik ochilganda ko'rinadi
export const pillarGeometry = (side) => panel(strip(0.168, 0.272, [1.2, 1.2], [0.4, 0.4]), 0.005, side, { from: -0.009 })

let cache
/** { fl: { materialNomi: BufferGeometry }, ... } — material nomlari cabin.js dagi createCabinMaterials bilan bir xil */
export function doorGeometries() {
  if (cache) return cache
  cache = {}
  for (const side of [-1, 1])
    for (const d of DOORS) {
      const by = {}
      buildDoor(d, side, (mat, g) => (by[mat] ??= []).push(g))
      cache[keyOf(d.id, side)] = Object.fromEntries(Object.entries(by).map(([k, list]) => [k, mergeGeometries(list)]))
    }
  return cache
}
