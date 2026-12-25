// Daewoo Nexia 2 modelini saytga tayyorlash:  npm run nexia
// Asl modelda kuzov bitta bo'lak, oyna bilan fara bitta materialda va 906 ming uchburchak. Bu yerda:
//   bo'laklar o'rni va o'lchamiga qarab nomlangan materiallarga ajratiladi (oyna, fara linzasi, o'rindiq, old panel...),
//   ustma-ust turgan ichki nusxalar olib tashlanadi, mayda detallar yengillashtiriladi.
// Chiqish: models/nexia-2/nexia-2-raw.glb — metrda, oldi −Z, chap −X, yer y=0
import { statSync } from 'node:fs'
import { Document } from '@gltf-transform/core'
import { MeshoptSimplifier } from 'meshoptimizer'
import * as THREE from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { at, getIO, open } from './model/lib.mjs'

const SRC = at('models/nexia-2/daewoo_nexia_2.glb')
const OUT = at('models/nexia-2/nexia-2-raw.glb')
const LENGTH = 4.492 // zavod uzunligi, m

// nom: [rang, metallik, g'adir-budurlik, qo'shimcha]
const MATS = {
  CarPaint: ['#d9dcdf', 0, 0.3],
  BlackTrim: ['#141618', 0, 0.55],
  Underbody: ['#0b0c0d', 0, 0.9],
  Window: ['#20242a', 0, 0.05, { alpha: 0.35 }],
  Mirror: ['#c8ced4', 1, 0.04],
  Chrome: ['#c9cdd1', 1, 0.2],
  Metal: ['#8d9196', 0.9, 0.42],
  LampGlass: ['#dfe6ec', 0, 0.03, { alpha: 0.12 }],
  LampChrome: ['#d5dade', 1, 0.16],
  LampBlack: ['#1b1d20', 0.2, 0.35],
  HeadLens: ['#cfd8df', 0.35, 0.05],
  FogLens: ['#cfd8df', 0.35, 0.08],
  Amber: ['#c4590a', 0, 0.2],
  TailRed: ['#7c0508', 0, 0.12, { alpha: 0.95 }],
  TailClear: ['#f0dcdc', 0, 0.06, { alpha: 0.3 }],
  TailStop: ['#7a0c0e', 0, 0.3],
  Seat: ['#5a5c60', 0, 0.85, { grain: true }],
  Cabin: ['#46484c', 0, 0.8],
  Steering: ['#1c1d20', 0, 0.6],
  Tire: ['#121314', 0, 0.88],
  Rim: ['#b9bdc2', 0.85, 0.32],
  Caliper: ['#1d1e20', 0.4, 0.55],
  BrakeDisk: ['#8b8f94', 0.9, 0.4],
}

// Bo'lak → material. s — { m: asl material, n: uchburchak, lo, hi, c: markaz, d: o'lcham }; null — olib tashlanadi
function role({ m, n, lo, hi, c, d }) {
  const inCar = lo[2] > -0.8 && hi[2] < 1.2 && Math.abs(c[0]) < 0.6 && hi[1] < 1.2
  if (m === 'Car_Paint_PL') return 'CarPaint'
  if (m === 'AR3DMat_Procedural_Realistic_Mirror') return 'Mirror'
  if (m === 'orangeglass') return 'Amber'
  if (m === 'redglass') return hi[1] > 1.1 ? 'TailStop' : 'TailRed'
  if (m === 'mattemetal') return n > 1300 || hi[1] - lo[1] > 0.03 ? 'Metal' : Math.abs(c[2]) < 1.3 ? 'Metal' : 'LampChrome'
  if (m === 'Black_Opaque__Glass') {
    if (d[1] < 0.035 && n < 300 && Math.abs(c[2] + 0.92) < 0.05) return null // yon burilish chirog'ining 1 mm li qovurg'alari
    if (lo[1] > 0.85 && d[1] > 0.3) return 'Window'
    if (c[2] < 0) return hi[1] < 0.45 ? (d[0] > 0.05 ? 'LampGlass' : 'FogLens') : d[0] > 0.2 ? 'LampGlass' : 'HeadLens'
    return d[0] > 0.3 ? null : 'TailClear' // qizil shisha ustidagi ikkinchi qavat kerak emas, faqat oq oynachasi
  }
  if (m === 'chrome') {
    if (Math.abs(c[0]) < 0.3 && c[2] < -2) return 'Chrome' // panjara va belgi
    if (c[2] > 2 && lo[1] > 0.965) return 'Chrome' // yozuvlar
    return 'LampChrome'
  }
  // Black_leather: tashqi qora plastik, panjara, salon — hammasi shu materialda
  if (n === 1504 || (d[2] > 4 && lo[1] < 0.3)) return 'Underbody'
  if (d[0] > 1.4 && d[1] > 1) return 'Cabin' // salon qobig'i: old panel, eshiklar, shift
  if (inCar) {
    if (c[2] < -0.3 && c[0] < 0 && d[1] > 0.3) return 'Steering'
    if (c[2] > -0.35 && lo[2] > -0.5) return 'Seat'
  }
  if (c[2] > 1.3 && c[2] < 1.5 && Math.abs(c[0]) < 0.05 && lo[1] < 1.02 && hi[1] < 1.2) return 'Cabin' // qo'shimcha stop-signal qutisi
  if (Math.abs(c[0]) < 0.05 && lo[1] > 1.15 && hi[1] < 1.35 && c[2] < 0) return 'Cabin' // salon ko'zgusi
  if (c[2] < -1.75 && Math.abs(c[0]) > 0.45 && lo[1] > 0.55) return 'LampBlack' // fara ichidagi qora qobiq
  if (c[2] > 1.9 && Math.abs(c[0]) > 0.4) return 'LampBlack'
  return 'BlackTrim'
}
const WHEEL = { TireProcedural: 'Tire', material: 'Rim', black: 'Caliper', brakedisk: 'BrakeDisk', mattemetal: 'Metal' }

// Yengillashtirish: shu masofagacha (metr) chetga chiqish mumkin
const ERROR = { CarPaint: 0.0004, Window: 0.0005, Seat: 0.0012, Cabin: 0.001, Tire: 0.0009, Rim: 0.0005, LampGlass: 0.0005, TailRed: 0.0005, TailClear: 0.0006 }
const SMALL = 0.0008
// Qirralari bo'lingan qismlar: nuqtalari birlashtirilib yengillashadi, normali qaytadan hisoblanadi. Qiymat — ruxsat etilgan chetga chiqish, m
const REBUILD = { LampChrome: 0.0008, LampBlack: 0.001, HeadLens: 0.0005, FogLens: 0.0006, Amber: 0.001, Metal: 0.001, Caliper: 0.0014, BrakeDisk: 0.001, Tire: 0.0016, TailStop: 0.001 }

await MeshoptSimplifier.ready
const doc = await open(SRC)
const root = doc.getRoot()

// 1. O'qish: metrga, oldi −Z
const nodes = root.listNodes().filter((n) => n.getMesh())
const raw = new Map() // kalit → { mat, wheel, pos, nor, uv, idx }
let min = [9, 9, 9], max = [-9, -9, -9]
for (const node of nodes) {
  const M = node.getWorldMatrix()
  const len = Math.hypot(M[0], M[1], M[2])
  const wheel = /^wheel/.test(node.getName()) ? node.getName().split('_').slice(0, 3).join('_') : ''
  for (const p of node.getMesh().listPrimitives()) {
    const mat = p.getMaterial().getName()
    const key = `${wheel}|${mat}`
    if (!raw.has(key)) raw.set(key, { mat, wheel, pos: [], nor: [], uv: [], idx: [] })
    const o = raw.get(key)
    const base = o.pos.length / 3
    const [P, N, T] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((s) => p.getAttribute(s))
    const a = []
    for (let i = 0; i < P.getCount(); i++) {
      P.getElement(i, a)
      const w = [0, 1, 2].map((r) => M[r] * a[0] + M[4 + r] * a[1] + M[8 + r] * a[2] + M[12 + r])
      w.forEach((v, k) => ((min[k] = Math.min(min[k], v)), (max[k] = Math.max(max[k], v))))
      o.pos.push(-w[0], w[1], -w[2])
      N.getElement(i, a)
      const q = [0, 1, 2].map((r) => (M[r] * a[0] + M[4 + r] * a[1] + M[8 + r] * a[2]) / len)
      o.nor.push(-q[0], q[1], -q[2])
      T.getElement(i, a)
      o.uv.push(a[0], a[1])
    }
    for (const i of p.getIndices().getArray()) o.idx.push(base + i)
  }
}
const k = LENGTH / (max[2] - min[2])
const mid = (max[2] + min[2]) / 2
for (const o of raw.values()) for (let i = 0; i < o.pos.length; i += 3) (o.pos[i] *= k), (o.pos[i + 1] = (o.pos[i + 1] - min[1]) * k), (o.pos[i + 2] = (o.pos[i + 2] + mid) * k)

// G'ildirak modelda kattaroq chizilgan: zavodniki — 185/60 R14 (balon radiusi 0.289 m, disk o'rni 0.178 m)
const TIRE = { r: 0.289, bead: 0.178 }
let drop = 0
for (const name of new Set([...raw.values()].map((o) => o.wheel).filter(Boolean))) {
  const list = [...raw.values()].filter((o) => o.wheel === name)
  const { pos } = list.find((o) => WHEEL[o.mat] === 'Tire')
  let lo = [9, 9], hi = [-9, -9]
  for (let i = 0; i < pos.length; i += 3) for (const a of [0, 1]) (lo[a] = Math.min(lo[a], pos[i + 1 + a])), (hi[a] = Math.max(hi[a], pos[i + 1 + a]))
  const [cy, cz] = [0, 1].map((a) => (lo[a] + hi[a]) / 2)
  let r0 = 9
  for (let i = 0; i < pos.length; i += 3) r0 = Math.min(r0, Math.hypot(pos[i + 1] - cy, pos[i + 2] - cz))
  const R0 = (hi[1] - lo[1]) / 2
  for (const o of list)
    for (let i = 0; i < o.pos.length; i += 3) {
      const [y, z] = [o.pos[i + 1] - cy, o.pos[i + 2] - cz]
      const r = Math.hypot(y, z)
      if (r < 1e-6) continue
      const q = (WHEEL[o.mat] === 'Tire' ? TIRE.bead + ((r - r0) / (R0 - r0)) * (TIRE.r - TIRE.bead) : (r * TIRE.bead) / r0) / r
      ;(o.pos[i + 1] = cy + y * q), (o.pos[i + 2] = cz + z * q)
    }
  drop = Math.max(drop, R0 - TIRE.r)
}
for (const o of raw.values()) for (let i = 1; i < o.pos.length; i += 3) o.pos[i] -= drop

// 2. Bo'laklar: bir nuqtada tutashgan uchburchaklar
function islands({ pos, idx }) {
  const ids = new Map()
  const up = []
  const w = new Int32Array(pos.length / 3)
  for (let i = 0; i < w.length; i++) {
    const key = `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`
    if (!ids.has(key)) ids.set(key, up.length), up.push(up.length)
    w[i] = ids.get(key)
  }
  const find = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]]
    return i
  }
  for (let i = 0; i < idx.length; i += 3) {
    const a = find(w[idx[i]])
    up[find(w[idx[i + 1]])] = a
    up[find(w[idx[i + 2]])] = a
  }
  const out = new Map()
  for (let i = 0; i < idx.length; i += 3) {
    const r = find(w[idx[i]])
    if (!out.has(r)) out.set(r, { idx: [], lo: [9, 9, 9], hi: [-9, -9, -9] })
    const s = out.get(r)
    for (let j = 0; j < 3; j++) {
      const v = idx[i + j]
      s.idx.push(v)
      for (let a = 0; a < 3; a++) (s.lo[a] = Math.min(s.lo[a], pos[v * 3 + a])), (s.hi[a] = Math.max(s.hi[a], pos[v * 3 + a]))
    }
  }
  return [...out.values()].map((s) => ({ ...s, n: s.idx.length / 3, c: s.lo.map((v, a) => (v + s.hi[a]) / 2), d: s.lo.map((v, a) => s.hi[a] - v) }))
}

function rebuild({ idx, d }, pos, err) {
  const ids = new Map()
  const p = []
  const w = Uint32Array.from(idx, (v) => {
    const key = `${Math.round(pos[v * 3] * 2e4)},${Math.round(pos[v * 3 + 1] * 2e4)},${Math.round(pos[v * 3 + 2] * 2e4)}`
    if (!ids.has(key)) ids.set(key, p.length / 3), p.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2])
    return ids.get(key)
  })
  const solid = []
  for (let i = 0; i < w.length; i += 3) if (w[i] !== w[i + 1] && w[i + 1] !== w[i + 2] && w[i] !== w[i + 2]) solid.push(w[i], w[i + 1], w[i + 2])
  // juda mayda (3 sm gacha) — aylanasi 8–10 qirrali bo'lsa ham bilinmaydi
  const e = Math.max(...d) < 0.03 ? Math.max(err, 0.0012) : err
  const [out] = MeshoptSimplifier.simplify(new Uint32Array(solid), new Float32Array(p), 3, 0, e, ['ErrorAbsolute', 'Prune'])
  if (!out.length) return null
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setIndex([...out])
  const c = toCreasedNormals(g, 0.7)
  return { pos: c.attributes.position.array, nor: c.attributes.normal.array }
}

// 3. Rol, takroriy qatlam, yengillashtirish
const groups = new Map() // "wheel|rol" → { pos, nor, uv, idx }
const groupOf = (key) => {
  if (!groups.has(key)) groups.set(key, { pos: [], nor: [], uv: [], idx: [] })
  return groups.get(key)
}
let before = 0
for (const o of raw.values()) {
  const pos = new Float32Array(o.pos)
  const nor = new Float32Array(o.nor)
  before += o.idx.length / 3
  let list = islands(o)
  if (!o.wheel) {
    for (const s of list) s.role = role({ ...s, m: o.mat })
    // shisha ikki qavat (tashqi va ichki yuza): bir xil o'lchamli juftdan tashqaridagisi qoladi
    const out = (s) => Math.hypot(s.c[0], s.c[2]) + s.d[0] + s.d[1] + s.d[2]
    const twin = (a, b) => a !== b && a.role === b.role && a.n === b.n && a.c.every((v, i) => Math.abs(v - b.c[i]) < 0.012) && a.d.every((v, i) => Math.abs(v - b.d[i]) < 0.03)
    list = list.filter((s, i) => s.role && !(/Window|LampGlass|TailRed|TailClear/.test(s.role) && list.some((t, j) => twin(s, t) && (out(t) > out(s) || (out(t) === out(s) && j < i)))))
  } else for (const s of list) s.role = WHEEL[o.mat]
  // tom kuzov bilan yaxlit: alohida bo'yash uchun ustidagi qora tasmalar o'rtasidan ajratiladi
  if (o.mat === 'Car_Paint_PL') {
    const edge = (z) => (z < 0 ? 0.497 - z * 0.067 : z < 0.4 ? 0.497 - z * 0.03 : 0.485)
    list = list.flatMap((s) => {
      const part = [[], []]
      for (let i = 0; i < s.idx.length; i += 3) {
        const [x, y, z] = [0, 1, 2].map((a) => (pos[s.idx[i] * 3 + a] + pos[s.idx[i + 1] * 3 + a] + pos[s.idx[i + 2] * 3 + a]) / 3)
        part[+(y > 1.29 && z > -0.34 && z < 1.05 && Math.abs(x) < edge(z))].push(s.idx[i], s.idx[i + 1], s.idx[i + 2])
      }
      return part.map((idx, i) => ({ ...s, idx, node: i ? 'roof' : '' })).filter((q) => q.idx.length)
    })
  }
  for (const s of list) {
    if (REBUILD[s.role]) {
      const r = rebuild(s, pos, REBUILD[s.role])
      if (!r) continue
      const g = groupOf(`${o.wheel}|${s.role}`)
      const at0 = g.pos.length / 3
      for (let i = 0; i < r.pos.length / 3; i++) g.idx.push(at0 + i), g.uv.push(0, 0)
      for (let i = 0; i < r.pos.length; i++) g.pos.push(r.pos[i]), g.nor.push(r.nor[i])
      continue
    }
    const err = ERROR[s.role] ?? SMALL
    // kichkina bo'lak (vint, tugma, tirqish) — o'lchamiga qarab ko'proq yengillashadi
    const e = Math.max(...s.d) < 0.05 ? Math.max(err, 0.0009) : err
    const [idx] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(s.idx), pos, 3, nor, 3, [0.4, 0.4, 0.4], null, 0, e, ['ErrorAbsolute'])
    if (!idx.length) continue
    const g = groupOf(`${o.wheel}|${s.role}|${s.node ?? ''}`)
    const map = new Map()
    for (const v of idx) {
      if (!map.has(v)) {
        map.set(v, g.pos.length / 3)
        g.pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2])
        g.nor.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2])
        g.uv.push(o.uv[v * 2], o.uv[v * 2 + 1])
      }
      g.idx.push(map.get(v))
    }
  }
}

// 4. Yozish
const lin = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
const res = new Document()
Object.assign(res.getRoot().getAsset(), { extras: root.getAsset().extras })
const buf = res.createBuffer()
const scene = res.createScene('nexia-2')
const grain = root.listMaterials().find((m) => m.getName() === 'Black_leather').getNormalTexture()
const mats = {}
const material = (name) => {
  if (mats[name]) return mats[name]
  const [hex, metal, rough, { alpha = 1, grain: g } = {}] = MATS[name]
  const m = (mats[name] = res.createMaterial(name).setBaseColorFactor([...lin(hex), alpha]).setMetallicFactor(metal).setRoughnessFactor(rough).setDoubleSided(true))
  if (alpha < 1) m.setAlphaMode('BLEND').setDoubleSided(false)
  if (g) m.setNormalTexture(res.createTexture('grain').setImage(grain.getImage()).setMimeType(grain.getMimeType())).setNormalScale(0.6)
  return m
}
const acc = (type, arr) => res.createAccessor().setType(type).setArray(arr).setBuffer(buf)
let total = 0
const report = {}
for (const [key, g] of groups) {
  const [wheel, name, node] = key.split('|')
  const p = res.createPrimitive().setMaterial(material(name)).setIndices(acc('SCALAR', new Uint32Array(g.idx)))
    .setAttribute('POSITION', acc('VEC3', new Float32Array(g.pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(g.nor)))
  if (MATS[name][3]?.grain) p.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(g.uv)))
  const id = [wheel, name, node].filter(Boolean).join('_')
  scene.addChild(res.createNode(id).setMesh(res.createMesh(id).addPrimitive(p)))
  total += g.idx.length / 3
  report[name] = (report[name] ?? 0) + g.idx.length / 3
}
await (await getIO()).write(OUT, res)
console.log(report)
console.log(`${OUT}: ${before} → ${total} uchburchak, ${(statSync(OUT).size / 1e6).toFixed(1)} MB`)
