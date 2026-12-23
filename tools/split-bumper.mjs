// Old bamperni kuzovdan ajratish (Blender'siz, gltf-transform bilan):
//   node tools/split-bumper.mjs models/2024_byd_seal_u_dm-i.glb models/byd-seal-u-split.glb
//
// Sketchfab modelida qismlar material bo'yicha birlashgan: kuzov bo'yog'i (CarPaint) oldindan orqagacha
// bitta mesh. Skript bamper hududidagi uchburchaklarni alohida node'larga ko'chiradi:
//   bumper_f_paint      — bamperning bo'yalgan qismi
//   bumper_f_blades     — panjaradagi kuzov rangli 4 ta plastinka (tyuningda qora bo'ladi)
//   bumper_f_fins       — yon havo olgichlardagi kuzov rangli "tishlar"
//   bumper_f_<Material> — qolgan qismlar (panjara, xrom chiziqlar, pastki himoya...)
// Boshqa hamma narsa (materiallar, teksturalar, node'lar) o'zgarmaydi. Koordinatalar ham o'sha —
// shuning uchun salon GLB va bamper to'plamlari (byd-kits.glb) aynan joyiga tushadi.
//
// Mashina koordinatalari (saytdagidek): metr, oldi −Z, chap −X, yer y=0.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import draco3d from 'draco3dgltf'

const [SRC, OUT] = process.argv.slice(2)
if (!SRC || !OUT) {
  console.error('Foydalanish: node tools/split-bumper.mjs <asl.glb> <natija.glb>')
  process.exit(1)
}

// ── BYD Song Plus (Seal U) uchun qoidalar ─────────────────────
const LENGTH = 4.775
const FLIP = true
// Bamper hududi: faralar ostidan pastga, g'ildirak arkasidan oldinga
const inBumper = (c) => c[1] < 0.8 && c[2] < -1.8
const BUMPER_MATS = [
  'CarPaint', 'Black_Plastic_Map_B', 'Blask_Shine_Map_B', 'Under', 'joints',
  'Chrome_Map_B', 'Metal_Map_B', 'Map_C', 'radiator',
]
// Kuzov rangli mayda qismlar — keskin qirralar bilan ajralgan bo'laklar (bbox shu qutichaga to'liq sig'sa)
const PAINT_GROUPS = [
  { name: 'bumper_f_blades', min: [-0.66, 0.57, -2.45], max: [0.66, 0.79, -2.1], maxArea: 0.07 },
  { name: 'bumper_f_fins', min: [-0.84, 0.58, -2.25], max: [0.84, 0.76, -1.9], maxArea: 0.01, minAbsX: 0.62 },
]
const CREASE = (40 * Math.PI) / 180

// ── Yuklash ──────────────────────────────────────────────────
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() })
const doc = await io.read(SRC)
const root = doc.getRoot()
const buffer = root.listBuffers()[0]

// Dunyo matritsasi bilan nuqtani o'zgartirish
const xf = (m, x, y, z) => [
  m[0] * x + m[4] * y + m[8] * z + m[12],
  m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14],
]

// Butun model gabariti → mashina koordinatalari (Car.jsx prepareModel bilan bir xil)
const mn = [Infinity, Infinity, Infinity]
const mx = [-Infinity, -Infinity, -Infinity]
for (const node of root.listNodes()) {
  const mesh = node.getMesh()
  if (!mesh) continue
  const m = node.getWorldMatrix()
  for (const p of mesh.listPrimitives()) {
    const pos = p.getAttribute('POSITION')
    const a = pos.getMin([])
    const b = pos.getMax([])
    for (const x of [a[0], b[0]]) for (const y of [a[1], b[1]]) for (const z of [a[2], b[2]]) {
      const w = xf(m, x, y, z)
      for (let i = 0; i < 3; i++) (mn[i] = Math.min(mn[i], w[i])), (mx[i] = Math.max(mx[i], w[i]))
    }
  }
}
const S = LENGTH / Math.max(mx[0] - mn[0], mx[2] - mn[2])
const C = [(mn[0] + mx[0]) / 2, mn[1], (mn[2] + mx[2]) / 2]
const F = FLIP ? -1 : 1
const toCar = (w) => [F * (w[0] - C[0]) * S, (w[1] - C[1]) * S, F * (w[2] - C[2]) * S]

// ── Yordamchilar ─────────────────────────────────────────────
function triangles(prim) {
  const idx = prim.getIndices()
  const n = prim.getAttribute('POSITION').getCount()
  return idx ? Array.from(idx.getArray()) : Array.from({ length: n }, (_, i) => i)
}

// Faqat kerakli vertekslardan iborat yangi primitive (atributlar nusxalanadi)
function subPrimitive(prim, tris) {
  const map = new Map()
  const order = []
  const index = tris.map((v) => {
    if (!map.has(v)) {
      map.set(v, order.length)
      order.push(v)
    }
    return map.get(v)
  })
  const out = doc.createPrimitive().setMode(prim.getMode()).setMaterial(prim.getMaterial())
  for (const sem of prim.listSemantics()) {
    const src = prim.getAttribute(sem)
    const size = src.getElementSize()
    const arr = new (src.getArray().constructor)(order.length * size)
    const el = []
    order.forEach((v, i) => arr.set(src.getElement(v, el), i * size))
    out.setAttribute(
      sem,
      doc.createAccessor().setType(src.getType()).setArray(arr).setNormalized(src.getNormalized()).setBuffer(buffer),
    )
  }
  const IA = order.length > 65535 ? Uint32Array : Uint16Array
  out.setIndices(doc.createAccessor().setType('SCALAR').setArray(new IA(index)).setBuffer(buffer))
  return out
}

// Keskin qirralar bilan ajralgan bo'laklar (choklardagi takror vertekslar birlashtiriladi)
function creaseRegions(P, tris) {
  const nf = tris.length / 3
  const key = new Map()
  const vid = P.map((p) => {
    const k = p.map((x) => Math.round(x * 5000)).join(',') // 0.2 mm
    if (!key.has(k)) key.set(k, key.size)
    return key.get(k)
  })
  const normal = []
  const area = []
  for (let f = 0; f < nf; f++) {
    const [a, b, c] = [0, 1, 2].map((k) => P[tris[3 * f + k]])
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const l = Math.hypot(...n) || 1
    normal.push(n.map((x) => x / l))
    area.push(l / 2)
  }
  const edges = new Map()
  for (let f = 0; f < nf; f++)
    for (let k = 0; k < 3; k++) {
      const a = vid[tris[3 * f + k]]
      const b = vid[tris[3 * f + ((k + 1) % 3)]]
      const e = a < b ? `${a}_${b}` : `${b}_${a}`
      if (!edges.has(e)) edges.set(e, [])
      edges.get(e).push(f)
    }
  const cosT = Math.cos(CREASE)
  const region = new Int32Array(nf).fill(-1)
  let r = 0
  for (let f0 = 0; f0 < nf; f0++) {
    if (region[f0] >= 0) continue
    const stack = [f0]
    region[f0] = r
    while (stack.length) {
      const f = stack.pop()
      for (let k = 0; k < 3; k++) {
        const a = vid[tris[3 * f + k]]
        const b = vid[tris[3 * f + ((k + 1) % 3)]]
        for (const g of edges.get(a < b ? `${a}_${b}` : `${b}_${a}`)) {
          if (region[g] >= 0) continue
          const d = normal[f][0] * normal[g][0] + normal[f][1] * normal[g][1] + normal[f][2] * normal[g][2]
          if (d < cosT) continue
          region[g] = r
          stack.push(g)
        }
      }
    }
    r++
  }
  return { region, count: r, area }
}

// ── Ajratish ─────────────────────────────────────────────────
const moved = {} // guruh nomi → [{ node, prim }]
let total = 0

for (const node of root.listNodes()) {
  const mesh = node.getMesh()
  if (!mesh) continue
  const m = node.getWorldMatrix()
  for (const prim of mesh.listPrimitives()) {
    const mat = prim.getMaterial()?.getName() ?? ''
    if (!BUMPER_MATS.includes(mat)) continue
    const pos = prim.getAttribute('POSITION')
    const P = []
    const el = []
    for (let i = 0; i < pos.getCount(); i++) P.push(toCar(xf(m, ...pos.getElement(i, el))))
    const tris = triangles(prim)
    const nf = tris.length / 3
    const cen = (f) => [0, 1, 2].map((j) => (P[tris[3 * f]][j] + P[tris[3 * f + 1]][j] + P[tris[3 * f + 2]][j]) / 3)

    const group = new Array(nf).fill(null)
    for (let f = 0; f < nf; f++) if (inBumper(cen(f))) group[f] = mat === 'CarPaint' ? 'bumper_f_paint' : `bumper_f_${mat}`

    if (mat === 'CarPaint') {
      const { region, count, area } = creaseRegions(P, tris)
      const box = Array.from({ length: count }, () => ({ mn: [9, 9, 9], mx: [-9, -9, -9], area: 0 }))
      for (let f = 0; f < nf; f++) {
        const b = box[region[f]]
        for (const v of [0, 1, 2].map((k) => P[tris[3 * f + k]]))
          for (let j = 0; j < 3; j++) (b.mn[j] = Math.min(b.mn[j], v[j])), (b.mx[j] = Math.max(b.mx[j], v[j]))
        b.area += area[f] // P allaqachon metrda
      }
      // DEBUG=1 — bamper hududidagi mayda bo'laklarni ko'rsatadi (PAINT_GROUPS qutilarini tanlash uchun)
      if (process.env.DEBUG)
        box.forEach((b, i) => {
          if (b.mx[2] < -1.8 && b.mx[1] < 0.85 && b.area < 0.1)
            console.log(`  r${i} ${b.area.toFixed(4)}m² [${b.mn.map((v) => v.toFixed(2))}] [${b.mx.map((v) => v.toFixed(2))}]`)
        })
      const fits = (b, g) =>
        b.area <= g.maxArea &&
        [0, 1, 2].every((j) => b.mn[j] >= g.min[j] && b.mx[j] <= g.max[j]) &&
        (!g.minAbsX || Math.min(Math.abs(b.mn[0]), Math.abs(b.mx[0])) >= g.minAbsX)
      for (let f = 0; f < nf; f++) {
        const g = PAINT_GROUPS.find((g) => fits(box[region[f]], g))
        if (g) group[f] = g.name
      }
    }

    const byGroup = {}
    const keep = []
    for (let f = 0; f < nf; f++) {
      const t = tris.slice(3 * f, 3 * f + 3)
      if (group[f]) (byGroup[group[f]] ??= []).push(...t)
      else keep.push(...t)
    }
    if (!Object.keys(byGroup).length) continue

    for (const [name, t] of Object.entries(byGroup)) {
      ;(moved[name] ??= []).push({ node, prim: subPrimitive(prim, t) })
      total += t.length / 3
    }
    if (keep.length) {
      const rest = subPrimitive(prim, keep)
      mesh.addPrimitive(rest)
    }
    mesh.removePrimitive(prim)
    prim.dispose()
  }
}

// Har bir guruh — asl node'ning yonida (bir xil ota va transform), bitta node + bitta mesh
for (const [name, list] of Object.entries(moved)) {
  list.forEach(({ node, prim }, i) => {
    const mesh = doc.createMesh(name).addPrimitive(prim)
    const n = doc
      .createNode(list.length > 1 ? `${name}_${i + 1}` : name)
      .setMesh(mesh)
      .setTranslation(node.getTranslation())
      .setRotation(node.getRotation())
      .setScale(node.getScale())
    const parent = node.getParentNode()
    if (parent) parent.addChild(n)
    else for (const sc of root.listScenes()) if (sc.listChildren().includes(node)) sc.addChild(n)
  })
  const tris = list.reduce((s, { prim }) => s + prim.getIndices().getCount() / 3, 0)
  console.log(`  ${name.padEnd(32)} ${String(list.length).padStart(2)} node, ${tris} uchburchak`)
}

// Bo'shab qolgan mesh/node'lar va eski accessor'larni tozalash
for (const node of root.listNodes()) {
  const mesh = node.getMesh()
  if (mesh && !mesh.listPrimitives().length) {
    node.setMesh(null)
    mesh.dispose()
  }
}
for (const acc of root.listAccessors()) if (!acc.listParents().some((p) => p.propertyType !== 'Root')) acc.dispose()

await io.write(OUT, doc)
console.log(`Bamper: ${total} uchburchak ajratildi → ${OUT}`)
