import * as THREE from 'three'
import { grain, rng, texture } from '../scene/NightStreet'
import { COOL, WARM, bounds, even, facadeSet, grow, tiles, wall } from './buildings'
import plan from './bunyodkor.json'
import { lit, sink } from './wet'
import { box, flat } from './Track'

// ─────────────────────────────────────────────────────────────────────────────
//  "Bunyodkor" kartasidagi binolar: Milliy stadion, Cho'ponota ustidagi piyodalar ko'prigi va ko'cha bo'yidagi uylar.
//  O'rni va shakli haqiqiy (bunyodkor.json, OpenStreetMap). Ko'rinishi haqiqiy suratlarga qarab kodda yasalgan,
//  tekstura sifatida fotosurat ishlatilmagan, do'kon va brend belgilari o'ylab topilgan yoki umumiy.
// ─────────────────────────────────────────────────────────────────────────────

/* ── Teksturalar ── 16 × 16 katak (qavat × deraza) ── */

// To'qqiz qavatli panel uy: lodjiyalar, quyoshdan saqlaydigan naqshli panjara, konditsionerlar
const panel = tiles(1024, '#75726e', (g, S, c) => {
  const r = rng(131)
  grain(g, S, S, 9000, 132, 0.1)
  for (let x = 0; x < 16; x++) {
    const loggia = x % 4 === 1 || x % 4 === 2
    for (let y = 0; y < 16; y++) {
      const [px, py] = [x * c, y * c]
      const lit = r() < 0.34
      const tv = r() < 0.12
      const light = tv ? '#8fb8ff' : r() < 0.72 ? WARM(r) : COOL(r)
      if (loggia) {
        g.fillStyle = '#4c4b4d'
        g.fillRect(px + 3, py + 6, c - 6, c - 8)
        if (lit) {
          g.globalAlpha = tv ? 0.35 : 0.45 + r() * 0.45
          g.fillStyle = light
          g.fillRect(px + 6, py + 9, c - 12, c * 0.5)
          g.globalAlpha = 1
          g.fillStyle = 'rgba(30,24,20,0.6)'
          if (r() < 0.6) g.fillRect(px + 6 + r() * 20, py + 9, 12, c * 0.5)
        }
        // panjara: olti burchakli naqsh
        g.fillStyle = '#a7a39b'
        g.fillRect(px + 3, py + c * 0.62, c - 6, c * 0.32)
        g.fillStyle = '#55524f'
        for (let k = 0; k < 5; k++) g.fillRect(px + 8 + k * 10.4, py + c * 0.67, 6, c * 0.2)
      } else {
        g.fillStyle = '#8d8982'
        g.fillRect(px + 11, py + 14, c - 22, c - 30)
        g.fillStyle = '#12161f'
        g.fillRect(px + 14, py + 17, c - 28, c - 36)
        if (lit) {
          g.globalAlpha = tv ? 0.4 : 0.5 + r() * 0.5
          g.fillStyle = light
          g.fillRect(px + 14, py + 17, c - 28, c - 36)
          g.fillStyle = 'rgba(40,26,18,0.55)'
          if (r() < 0.7) g.fillRect(px + 14, py + 17, (c - 28) * (0.2 + r() * 0.3), c - 36)
          g.globalAlpha = 1
        }
        g.fillStyle = '#8d8982'
        g.fillRect(px + c / 2 - 1.5, py + 17, 3, c - 36)
        if (r() < 0.3) {
          g.fillStyle = '#b9b9b6'
          g.fillRect(px + c - 20, py + c - 17, 16, 11)
          g.fillStyle = '#5b5b5b'
          g.fillRect(px + c - 17, py + c - 14, 8, 6)
        }
      }
      g.fillStyle = 'rgba(28,26,26,0.7)' // panel choklari
      g.fillRect(px, py, c, 2)
      if (x % 2 === 0) g.fillRect(px, py, 2, c)
    }
  }
})

// Oq ma'muriy bino (stadion ro'parasidagi): tik oq qirralar orasida tor derazalar
const ribs = tiles(1024, '#c3c7c9', (g, S, c) => {
  const r = rng(151)
  grain(g, S, S, 8000, 152, 0.07)
  for (let x = 0; x < 16; x++) {
    for (let y = 0; y < 16; y++) {
      g.fillStyle = r() < 0.18 ? (r() < 0.5 ? WARM(r) : COOL(r)) : '#1d2530'
      g.fillRect(x * c + 18, y * c + 15, c - 30, c - 27)
      g.fillStyle = '#9ba1a5'
      g.fillRect(x * c + 18, y * c + c - 12, c - 30, 12)
    }
    g.fillStyle = '#e2e6e8'
    g.fillRect(x * c, 0, 9, S)
    g.fillStyle = 'rgba(50,58,66,0.5)'
    g.fillRect(x * c + 9, 0, 6, S)
  }
})

// Birinchi qavatdagi do'konlar: 8 ta vitrina (eni 6 m dan), butun balandlik — 4,4 m
const NAMES = [["OZIQ-OVQAT", '#ffffff', '#c8262c'], ['DORIXONA', '#e9fff0', '#12834a'], ['OSH MARKAZI', '#fff3d0', '#b3541c'], ['KAFE', '#ffe9c9', '#5a2f1c'], ['GULLAR', '#ffe3f3', '#a3246c'], ["SARTAROSH", '#e6f0ff', '#1f4fa8'], ['NON', '#fff0cf', '#9b6a1f'], ['TELEFONLAR', '#dff6ff', '#157aa5']]
const shops = () =>
  texture(2048, 256, (g, w, h) => {
    const s = w / NAMES.length
    NAMES.forEach(([name, fg, bg], i) => {
      const x = i * s
      g.fillStyle = '#3a3a3e'
      g.fillRect(x, 0, s, h)
      const gr = g.createLinearGradient(0, h * 0.36, 0, h)
      gr.addColorStop(0, '#fff4dc')
      gr.addColorStop(1, i % 3 === 1 ? '#a9cfd4' : '#d6a566')
      g.fillStyle = gr
      g.fillRect(x + 14, h * 0.36, s - 28, h * 0.6)
      const r = rng(171 + i)
      for (let k = 0; k < 26; k++) { // javon va mollar
        g.fillStyle = `hsla(${r() * 360},45%,${28 + r() * 25}%,0.5)`
        g.fillRect(x + 20 + r() * (s - 60), h * (0.5 + r() * 0.36), 8 + r() * 18, 8 + r() * 14)
      }
      g.fillStyle = '#2a2c31'
      for (const k of [0, 0.36, 0.64, 1]) g.fillRect(x + 10 + k * (s - 26), h * 0.34, 7, h * 0.66)
      g.fillStyle = bg
      g.fillRect(x + 6, h * 0.04, s - 12, h * 0.27)
      g.fillStyle = fg
      g.shadowColor = fg
      g.shadowBlur = 12
      g.font = 'italic 900 40px "Arial Black", Arial, sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      const fit = Math.min(1, (s - 40) / g.measureText(name).width)
      g.save()
      g.translate(x + s / 2, h * 0.18)
      g.scale(fit, 1)
      g.fillText(name, 0, 0)
      g.restore()
      g.shadowBlur = 0
    })
  }, true)

export const signTexture = () =>
  texture(1024, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    g.fillStyle = '#dfe6ff'
    g.shadowColor = '#4a6bff'
    g.shadowBlur = 16
    g.font = '900 92px "Arial Black", Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('MILLIY STADION', w / 2, h / 2 + 4)
  })

export const HOUSES = { panel, ribs, shops, flat: facadeSet.flat, glass: facadeSet.glass, stone: facadeSet.stone }

/* ── Uylar ── */

export function buildHouses() {
  const r = rng(19)
  const sets = Object.fromEntries(Object.keys(HOUSES).map((k) => [k, { pos: [], uv: [], col: [] }]))
  for (const { kind, h, p } of plan.binolar) {
    const b = bounds(p)
    const at = { u0: Math.floor(r() * 16) / 16, v0: Math.floor(r() * 16) / 16 }
    const near = Math.min(Math.abs(b.x0), Math.abs(b.x1))
    const t = 0.3 + r() * 0.14
    const cold = [t * 0.86, t * 0.94, t * 1.16]
    const low = kind === 'shop' || h < 6
    if (kind === 'white') wall(sets.ribs, p, -1, h, { cellW: 3.2, cellH: 3.3, ...at, shade: even([0.4, 0.44, 0.54], 0.5) })
    else if (kind === 'stone') wall(sets.stone, p, -1, h, { cellW: 3.6, ...at, shade: even([0.24, 0.25, 0.29], 1) })
    else if (kind === 'panel') wall(sets[r() < 0.14 ? 'glass' : 'panel'], p, -1, h, { cellW: 3, cellH: 3.05, ...at, shade: even(cold, 0.6) })
    else if (!low) wall(sets.flat, p, -1, h, { cellH: 3.1, ...at, shade: even(cold.map((c) => c * 1.3), 0.5) })
    // yo'lga yaqin uylarning birinchi qavati — do'konlar
    if (kind !== 'white' && kind !== 'stone' && (low || near < 78)) wall(sets.shops, low ? p : grow(p, 0.35), -0.3, 4.4, { cellW: 6, cellH: 4.7, cells: 8, cellsV: 1, u0: Math.floor(r() * 8) / 8, shade: () => [0.95, 0.92, 0.88] })
  }
  return Object.fromEntries(
    Object.entries(sets).map(([k, { pos, uv, col }]) => {
      const g = new THREE.BufferGeometry()
      for (const [name, list, n] of [['position', pos, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n))
      return [k, sink(g)]
    }),
  )
}

/* ── Milliy stadion ── oq membrana "gullar" halqasi: ingichka ustun, yoyilgan kosa va o'tkir chodir. Kechqurun binafsha yoritiladi ── */

const PETALS = 62
const TIP = 32.5 // chodir uchi, m
const NODE = 20.5 // qo'shni gullar tutashadigan balandlik

const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
const line = (a, b, w) => {
  const [A, B] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]
  const l = A.distanceTo(B)
  return new THREE.CylinderGeometry(w, w, l, 5, 1, true).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())).translate(...a)
}

/** out — tekis rangli bo'laklar ro'yxati. O'z ranglari bilan (nur ichidan chiqadi) */
export function buildStadium(out) {
  const curve = new THREE.CatmullRomCurve3(plan.stadion.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal')
  curve.arcLengthDivisions = 600
  const pts = curve.getSpacedPoints(PETALS).slice(0, PETALS)
  const cx = pts.reduce((s, p) => s + p.x, 0) / PETALS
  const cz = pts.reduce((s, p) => s + p.z, 0) / PETALS
  const step = curve.getLength() / PETALS
  const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % PETALS]; return s + p.x * q.z - q.x * p.z }, 0)
  const dir = pts.map((p, i) => {
    const [a, b] = [pts[(i + PETALS - 1) % PETALS], pts[(i + 1) % PETALS]]
    const t = new THREE.Vector3().subVectors(b, a).normalize()
    return { t, n: new THREE.Vector3(t.z, 0, -t.x).multiplyScalar(area > 0 ? 1 : -1) } // n — tashqariga
  })
  const paint = (g, fn) => {
    const p = g.attributes.position
    const col = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) col.set(fn(p.getX(i), p.getY(i), p.getZ(i), i), i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    out.push(sink(g))
  }
  const solid = (g, c) => paint(flat(g), () => c)

  // bitta gul: [balandlik, radius] — kosa pastdan yoyiladi, tepasi chodir
  const half = step / 2
  const cup = [[8, 0.42], [10.5, 0.6], [13, 1.15], [15.3, 2.05], [17.4, 3.3], [19.2, half * 0.86], [NODE, half], [22, half * 1.02]]
  const tent = [[22, half * 1.02], [23.4, half * 0.78], [25, half * 0.52], [27, half * 0.29], [29.5, half * 0.12], [TIP, 0.12]]
  const PALE = [0.74, 0.55, 1.15], DEEP = [0.15, 0.06, 0.52], TOP = [0.6, 0.48, 1.1], ROOF = [0.12, 0.05, 0.44]
  const lathe = (list) => new THREE.LatheGeometry(list.map(([y, r]) => new THREE.Vector2(r, y)), 14)
  const [cupGeo, tentGeo] = [lathe(cup), lathe(tent)].map(flat)
  pts.forEach((p, i) => {
    const { t, n } = dir[i]
    const m = new THREE.Matrix4().makeBasis(t, new THREE.Vector3(0, 1, 0), n).setPosition(p.x, 0, p.z)
    const shade = (nx, nz) => 0.62 + 0.38 * Math.max(-0.6, nx * n.x + nz * n.z)
    for (const [geo, tilt, col] of [
      [cupGeo, 0, (y) => mix(PALE, DEEP, Math.min(1, Math.max(0, (y - 8.5) / 12.5)) ** 0.9 * 0.86)],
      [tentGeo, -0.42, (y) => mix(ROOF, TOP, Math.min(1, Math.max(0, (y - 22) / 10.5)) ** 1.4)],
    ]) {
      const g = geo.clone()
      const q = g.attributes.position
      // chodirning uchi stadion ichkarisiga og'adi
      for (let k = 0; k < q.count; k++) q.setZ(k, q.getZ(k) + tilt * Math.max(0, q.getY(k) - 22))
      g.applyMatrix4(m)
      const N = g.attributes.normal
      paint(g, (x, y, z, k) => col(y).map((c) => c * shade(N.getX(k), N.getZ(k)) * 0.82))
    }
    // ustun: ikki ingichka quvur, bo'g'zida halqa
    for (const k of [-0.42, 0.42]) solid(new THREE.CylinderGeometry(0.2, 0.24, 8, 6, 1, true).translate(k, 4, 0).applyMatrix4(m), [0.42, 0.4, 0.62])
    solid(new THREE.CylinderGeometry(0.72, 0.72, 0.35, 8).translate(0, 8, 0).applyMatrix4(m), [0.62, 0.6, 0.85])
    // uchidan qo'shni tugunlarga tortilgan quvurlar
    const at = (a, y, b) => new THREE.Vector3(a, y, b).applyMatrix4(m).toArray()
    for (const k of [-1, 1]) {
      solid(line(at(0, TIP, -4.4), at(k * half, NODE + 1, -3.2), 0.16), [0.62, 0.55, 0.9])
      solid(line(at(0, TIP, -4.4), at(k * half * 0.8, 23.5, -11), 0.13), [0.4, 0.35, 0.66])
    }
  })

  // ichkaridagi halqalar: devor, galereya, qorong'i bo'shliq, tom
  const ring = (d0, y0, d1, y1, color) => {
    const pos = []
    pts.forEach((p, i) => {
      const j = (i + 1) % PETALS
      const at = (k, d, y) => [pts[k].x + dir[k].n.x * d, y, pts[k].z + dir[k].n.z * d]
      const [a, b, c, e] = [at(i, d0, y0), at(j, d0, y0), at(j, d1, y1), at(i, d1, y1)]
      pos.push(...(area > 0 ? [a, c, b, a, e, c] : [a, b, c, a, c, e]).flat())
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    paint(g, color)
  }
  const r = rng(303)
  ring(-7, -1, -7, 8.6, (x, y) => [0.11 + y * 0.008, 0.1 + y * 0.006, 0.19 + y * 0.014])
  ring(-4.5, 8.6, -4.5, 9.5, () => [0.62, 0.6, 0.8]) // galereya cheti
  ring(-7, 8.6, -4.5, 8.6, () => [0.12, 0.1, 0.2])
  ring(-9, 9.5, -12, 21, (x, y) => [0.05 + y * 0.003, 0.02 + y * 0.002, 0.12 + y * 0.009])
  ring(-3, 22, -46, 27.5, () => [0.17, 0.12, 0.36]) // tom
  ring(-46, 27.5, -46, 24.5, () => [0.5, 0.46, 0.72])
  pts.forEach((p, i) => {
    const m = new THREE.Matrix4().makeBasis(dir[i].t, new THREE.Vector3(0, 1, 0), dir[i].n).setPosition(p.x + dir[i].t.x * half, 0, p.z + dir[i].t.z * half)
    // derazalar va gullar orasidan ko'rinadigan yorug'lik
    const win = r() < 0.7 ? [0.2, 0.42, 0.52] : [0.95, 0.72, 0.42]
    solid(new THREE.PlaneGeometry(half * 1.4, 3.4).translate(0, 5.9, -6.9).applyMatrix4(m), win)
    solid(new THREE.PlaneGeometry(half * 1.4, 2.4).translate(0, 1.6, -6.9).applyMatrix4(m), r() < 0.5 ? [1.0, 0.82, 0.55] : [0.12, 0.16, 0.22])
    solid(new THREE.PlaneGeometry(half * 1.5, 0.9).translate(0, 19.2, -9.5).applyMatrix4(m), [1.15, 1.5, 1.2])
    solid(line([p.x - dir[i].n.x * 8, 9.5, p.z - dir[i].n.z * 8], [p.x - dir[i].n.x * 11 + dir[i].t.x * half * 2, 19, p.z - dir[i].n.z * 11 + dir[i].t.z * half * 2], 0.4), [0.17, 0.1, 0.38])
  })
  // yo'lga eng yaqin joyi: yozuv shu yerga osiladi
  const face = pts.reduce((a, p, i) => (p.x < pts[a].x ? i : a), 0)
  return { face: [pts[face].x, pts[face].z], n: dir[face].n, center: [cx, cz] }
}

/* ── Piyodalar ko'prigi ── ikki shisha minora, orasida yopiq yo'lak, chetlarida qiya eskalator (haqiqiysi: 124 m, 2 ta) ── */

export function buildFootbridge(out, x, z0, z1) {
  const add = (g, color, opt) => out.push(lit(sink(flat(g)), color, opt))
  const WHITE = ['#dfe3e6', { amb: 1.6, gain: 3.2, own: 0.05 }]
  const GLASS = ['#bfe3ee', { gain: 1.5, own: 0.34 }]
  const DECK = 6.4
  for (const [z, s] of [[z0, 1], [z1, -1]]) {
    // minora: oq romlar orasida yoritilgan shisha
    add(box(5, 9.6, 5, x, 5.2, z), ...GLASS)
    for (const dx of [-2.6, 0, 2.6]) for (const dz of [-2.6, 0, 2.6]) if (dx || dz) add(box(0.26, 10, 0.26, x + dx, 5, z + dz), ...WHITE)
    for (const y of [0.6, 5.1, 6.4, 10]) add(box(5.6, 0.3, 5.6, x, y, z), ...WHITE)
    add(new THREE.CylinderGeometry(3.7, 3.7, 6, 12, 1, true, -0.85, 1.7).rotateX(Math.PI / 2).rotateZ(0).translate(x, 7.6, z), '#59606c', { amb: 1.8, gain: 2 })
    // eskalator yo'lagi: yerga tushadi
    const [len, top] = [19, DECK]
    const tilt = Math.atan2(top, len) * s
    const l = Math.hypot(top, len)
    const put = (w, h, y, color, opt, dx = 0) => add(new THREE.BoxGeometry(w, h, l).translate(dx, y, 0).rotateX(tilt).translate(x, top / 2, z + s * (2.6 + len / 2)), color, opt)
    put(3.2, 0.35, 0, ...WHITE)
    for (const dx of [-1.6, 1.6]) put(0.08, 1.5, 1, '#a9d2de', { gain: 1.4, own: 0.2 }, dx)
    put(3.5, 0.16, 2.7, '#4a4f59', { amb: 1.8, gain: 2 })
  }
  // yo'lakning o'zi
  const [a, b] = [z0 - 2.6, z1 + 2.6]
  const [mid, len] = [(a + b) / 2, a - b]
  add(box(3.4, 0.7, len, x, DECK, mid, 16), ...WHITE)
  for (const s of [-1, 1]) add(box(0.1, 1.2, len, x + s * 1.65, DECK + 1, mid, 16), '#9fc4cf', { gain: 1.4, own: 0.16 })
  add(new THREE.CylinderGeometry(2.3, 2.3, len, 12, 1, true, -0.9, 1.8).rotateX(-Math.PI / 2).translate(x, DECK + 1.7, mid), '#5a616d', { amb: 1.8, gain: 2 })
  add(box(0.3, 0.12, len, x, DECK + 3.4, mid, 16), '#fff2d8', { gain: 0, own: 1.5 }) // shift chirog'i
  for (let z = a - 2; z > b; z -= 5) for (const s of [-1, 1]) add(box(0.14, 2.9, 0.14, x + s * 1.65, DECK + 1.7, z), ...WHITE)
  for (const z of [mid - 7, mid + 7]) add(box(0.8, DECK, 0.8, x, DECK / 2, z), ...WHITE)
}
