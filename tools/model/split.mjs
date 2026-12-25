// Modelni bo'laklarga (bir-biriga tegib turgan uchburchaklar) ajratib, har biriga alohida material berish.
// tools/skyline.mjs va tools/k5.mjs ishlatadi. Koordinatalar saytdagidek: metr, oldi −Z, chap −X, yer y=0.
import { flatten, join, prune, simplifyPrimitive, weld } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import * as THREE from 'three'

const lin = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })

/** Modelning o'z koordinatalaridan saytnikiga o'tkazuvchi funksiya (mashinaning oldi modelda +Z da) */
export function toSite(doc, length) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  each(doc, ({ pos }) => {
    for (let i = 0; i < pos.length; i++) (lo[i % 3] = Math.min(lo[i % 3], pos[i])), (hi[i % 3] = Math.max(hi[i % 3], pos[i]))
  })
  const k = length / (hi[2] - lo[2])
  const c = lo.map((v, i) => (v + hi[i]) / 2)
  return {
    k,
    site: ([x, y, z]) => [(c[0] - x) * k, (y - lo[1]) * k, (c[2] - z) * k],
    back: ([x, y, z]) => [c[0] - x / k, y / k + lo[1], c[2] - z / k],
  }
}

/** Shu materialli node'larni saytdagi koordinatada suradi (metr): masalan, rulni o'ngdan chapga. tall — balandligi necha barobar bo'lsin */
export function moveMaterial(doc, length, name, [dx, dy, dz], tall = 1) {
  const { k } = toSite(doc, length)
  let lo = Infinity, hi = -Infinity
  each(doc, ({ mat, pos }) => {
    if (mat === name) for (let i = 1; i < pos.length; i += 3) (lo = Math.min(lo, pos[i])), (hi = Math.max(hi, pos[i]))
  })
  const y = (lo + hi) / 2
  const by = new THREE.Matrix4().makeTranslation(-dx / k, dy / k + y, -dz / k).scale(new THREE.Vector3(1, tall, 1)).multiply(new THREE.Matrix4().makeTranslation(0, -y, 0))
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh()?.listPrimitives().some((p) => p.getMaterial()?.getName() === name)) continue
    const parent = new THREE.Matrix4()
    const up = node.getParentNode()
    if (up) parent.fromArray(up.getWorldMatrix())
    node.setMatrix(parent.invert().multiply(by).multiply(new THREE.Matrix4().fromArray(node.getWorldMatrix())).toArray())
  }
}

/** Yangi shakl qo'shish. geo — THREE.BufferGeometry, saytdagi koordinatada (metr) */
export function addGeometry(doc, length, name, geo, { color, metal, rough }) {
  const root = doc.getRoot()
  const { back } = toSite(doc, length)
  const g = geo.index ? geo.toNonIndexed() : geo
  const pos = new Float32Array(g.attributes.position.array.length)
  for (let i = 0; i < pos.length; i += 3) pos.set(back([...g.attributes.position.array.slice(i, i + 3)]), i)
  const nor = Float32Array.from(g.attributes.normal.array, (v, i) => (i % 3 === 1 ? v : -v))
  const buf = root.listBuffers()[0]
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf)
  const mat = root.listMaterials().find((m) => m.getName() === name) ??
    doc.createMaterial(name).setBaseColorFactor([...lin(color), 1]).setMetallicFactor(metal).setRoughnessFactor(rough)
  const prim = doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', pos)).setAttribute('NORMAL', acc('VEC3', nor))
    .setIndices(acc('SCALAR', Uint32Array.from({ length: pos.length / 3 }, (_, i) => i)))
  ;(root.getDefaultScene() ?? root.listScenes()[0]).addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)))
}

function each(doc, fn) {
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    const m = node.getWorldMatrix()
    for (const prim of mesh.listPrimitives()) {
      const P = prim.getAttribute('POSITION')
      const pos = new Float64Array(P.getCount() * 3)
      const a = []
      for (let i = 0; i < P.getCount(); i++) {
        P.getElement(i, a)
        for (let r = 0; r < 3; r++) pos[i * 3 + r] = m[r] * a[0] + m[4 + r] * a[1] + m[8 + r] * a[2] + m[12 + r]
      }
      const idx = prim.getIndices()?.getArray() ?? Uint32Array.from({ length: P.getCount() }, (_, i) => i)
      fn({ node, mesh, prim, pos, idx, mat: prim.getMaterial()?.getName() ?? '' })
    }
  }
}

/** Bo'laklar: [{ idx, lo, hi, c, d, n }] */
export function islands(pos, idx) {
  const ids = new Map()
  const up = []
  const w = new Int32Array(pos.length / 3)
  for (let i = 0; i < w.length; i++) {
    const key = `${Math.round(pos[i * 3] * 5e3)},${Math.round(pos[i * 3 + 1] * 5e3)},${Math.round(pos[i * 3 + 2] * 5e3)}`
    if (!ids.has(key)) ids.set(key, up.length), up.push(up.length)
    w[i] = ids.get(key)
  }
  const find = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]]
    return i
  }
  for (let i = 0; i < idx.length; i += 3) for (const j of [1, 2]) up[find(w[idx[i + j]])] = find(w[idx[i]])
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

/** Hamma bo'laklar ro'yxati: { mat, node, ... } */
export function listIslands(doc, length) {
  const { site } = toSite(doc, length)
  const out = []
  each(doc, ({ node, pos, idx, mat }) => {
    for (let i = 0; i < pos.length; i += 3) pos.set(site([pos[i], pos[i + 1], pos[i + 2]]), i)
    out.push(...islands(pos, idx).map((s) => ({ ...s, mat, node: node.getName() })))
  })
  return out
}

/**
 * role(bo'lak) → yangi material nomi; null — bo'lak olib tashlanadi; funksiya — har bir uchburchak uchun ([x, y, z] markaz) → nom.
 * mats: { nom: { color, metal, rough, alpha, plain, both, thin } } — yozilmagani asl materialning nusxasi.
 *   plain — teksturasiz; both — ikki tomoni ham ko'rinadi; thin — yengillashtirish: shuncha metrgacha chetga chiqish mumkin
 */
export async function splitByRole(doc, length, role, mats = {}) {
  const root = doc.getRoot()
  const { site } = toSite(doc, length)
  await MeshoptSimplifier.ready
  const made = {}
  const material = (name, src) => {
    if (made[name]) return made[name]
    const m = (made[name] = src.clone().setName(name))
    const o = mats[name]
    if (!o) return m
    if (o.plain) {
      m.setBaseColorTexture(null).setMetallicRoughnessTexture(null).setNormalTexture(null).setEmissiveTexture(null).setEmissiveFactor([0, 0, 0])
      for (const e of m.listExtensions()) m.setExtension(e.extensionName, null)
    }
    const alpha = o.alpha ?? (o.color ? 1 : m.getBaseColorFactor()[3])
    if (o.color) m.setBaseColorFactor([...lin(o.color), alpha])
    if (o.both) m.setDoubleSided(true)
    if (o.metal !== undefined) m.setMetallicFactor(o.metal)
    if (o.rough !== undefined) m.setRoughnessFactor(o.rough)
    return m.setAlphaMode(alpha < 1 ? 'BLEND' : 'OPAQUE')
  }
  const report = {}
  await doc.transform(weld())
  const jobs = []
  each(doc, (e) => jobs.push(e))
  for (const { node, mesh, prim, pos, idx, mat } of jobs) {
    for (let i = 0; i < pos.length; i += 3) pos.set(site([pos[i], pos[i + 1], pos[i + 2]]), i)
    const groups = {}
    for (const s of islands(pos, idx)) {
      const r = role({ ...s, mat, node: node.getName() })
      if (r === null) continue
      if (typeof r === 'string') {
        ;(groups[r] ??= []).push(...s.idx)
        continue
      }
      for (let i = 0; i < s.idx.length; i += 3) {
        const c = [0, 1, 2].map((a) => (pos[s.idx[i] * 3 + a] + pos[s.idx[i + 1] * 3 + a] + pos[s.idx[i + 2] * 3 + a]) / 3)
        const name = r(c)
        if (name) (groups[name] ??= []).push(s.idx[i], s.idx[i + 1], s.idx[i + 2])
      }
    }
    for (const [name, list] of Object.entries(groups)) {
      const index = doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(list)).setBuffer(root.listBuffers()[0])
      const part = prim.clone().setIndices(index).setMaterial(material(name, prim.getMaterial()))
      mesh.addPrimitive(part)
      if (mats[name]?.thin) {
        // meshopt xatosi bo'lakning o'lchamiga nisbatan beriladi
        const size = Math.max(...[0, 1, 2].map((a) => {
          let lo = Infinity, hi = -Infinity
          for (const i of list) (lo = Math.min(lo, pos[i * 3 + a])), (hi = Math.max(hi, pos[i * 3 + a]))
          return hi - lo
        }))
        simplifyPrimitive(part, { simplifier: MeshoptSimplifier, ratio: 0, error: mats[name].thin / size, lockBorder: false })
      }
      report[name] = (report[name] ?? 0) + part.getIndices().getCount() / 3
    }
    mesh.removePrimitive(prim)
    node.setName('')
    mesh.setName('')
  }
  await doc.transform(flatten(), join({ keepNamed: true }), prune())
  for (const n of root.listNodes()) if (n.getMesh()) n.setName(n.getMesh().listPrimitives()[0].getMaterial().getName())
  return report
}
