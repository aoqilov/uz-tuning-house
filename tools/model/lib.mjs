// tools/model/* uchun umumiy funksiyalar
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, draco, flatten, join as joinPrims, prune, resample, simplify, textureCompress, weld } from '@gltf-transform/functions'
import draco3d from 'draco3dgltf'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import * as THREE from 'three'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const at = (...p) => join(ROOT, ...p)
// C: disk to'la — vaqtinchalik fayllar D: da
export const TMP = process.env.TN_TEMP ?? (existsSync('D:/') ? 'D:/tn-temp' : join(tmpdir(), 'tn-temp'))
mkdirSync(TMP, { recursive: true })

export const die = (msg) => {
  console.error(`XATO: ${msg}`)
  process.exit(1)
}
export const f3 = (v) => `[${[...v].map((n) => +n.toFixed(3)).join(', ')}]`
export const json = (f) => JSON.parse(readFileSync(f, 'utf8'))
export const validId = (id) => /^[a-z0-9][a-z0-9-]*$/.test(id ?? '')

// --kalit qiymat | --kalit (true) | --pos 0,1,2 (manfiy son ham bo'ladi)
export function args(argv = process.argv.slice(2)) {
  const o = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) o._.push(argv[i])
    else o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]
  }
  return o
}
export const nums = (s, n) => {
  const v = String(s).split(',').map(Number)
  if (v.length !== n || v.some(Number.isNaN)) die(`${n} ta son kerak edi: "${s}"`)
  return v
}

// Saytning o'z ma'lumotlari (CARS, SLOTS, PARTS) — ikki joyda yozilmasin
export async function site() {
  const { createServer } = await import('vite')
  const s = await createServer({
    root: ROOT, configFile: false, appType: 'custom', logLevel: 'error', cacheDir: join(TMP, 'vite-tools'),
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] },
  })
  try {
    const [data, parts, slots] = await Promise.all(['/src/data.js', '/src/parts/index.js', '/src/parts/slots.js'].map((f) => s.ssrLoadModule(f)))
    return { ...data, ...parts, ...slots }
  } finally {
    await s.close()
  }
}

let io
export async function getIO() {
  return (io ??= new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  }))
}

// GLB/glTF — to'g'ridan-to'g'ri; FBX, OBJ, STL, BLEND, DAE — Blender orqali
export async function open(file) {
  if (!existsSync(file)) die(`fayl topilmadi: ${file}`)
  const ext = extname(file).toLowerCase()
  const io = await getIO()
  if (ext === '.glb' || ext === '.gltf') return io.read(file)
  if (!['.fbx', '.obj', '.stl', '.blend', '.dae', '.ply'].includes(ext)) die(`bu format o'qilmaydi: ${ext} (zip bo'lsa avval oching)`)
  const dir = mkdtempSync(join(TMP, 'conv-'))
  const out = join(dir, `${basename(file, extname(file))}.glb`)
  const r = spawnSync(process.execPath, [at('tools/blender/run.mjs'), 'to_glb.py', '--', resolve(file), out], { encoding: 'utf8' })
  try {
    if (!existsSync(out)) die(`Blender aylantira olmadi:\n${(r.stdout + r.stderr).slice(-1500)}`)
    return await io.read(out)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// Kerakmas node/materiallarni o'chirish (regex) + kamera, animatsiya
export function strip(doc, pattern) {
  const root = doc.getRoot()
  for (const a of root.listAnimations()) a.dispose()
  for (const s of root.listSkins()) s.dispose()
  for (const c of root.listCameras()) c.dispose()
  if (!pattern) return 0
  const re = new RegExp(pattern, 'i')
  let n = 0
  for (const node of root.listNodes()) {
    if (node.isDisposed()) continue
    if (re.test(node.getName())) {
      node.traverse((c) => c.setMesh(null))
      n++
    }
  }
  for (const mesh of root.listMeshes())
    for (const p of mesh.listPrimitives()) if (re.test(p.getMaterial()?.getName() ?? '')) (n++, mesh.removePrimitive(p), p.dispose())
  return n
}

export const countTris = (doc) => {
  let n = 0
  for (const node of doc.getRoot().listNodes())
    for (const p of node.getMesh()?.listPrimitives() ?? []) n += (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3
  return Math.round(n)
}

/** keepNodes — mashina uchun (node nomlari va tuzilmasi saqlanadi); maxTris — detal uchun soddalashtirish chegarasi */
export async function optimize(doc, out, { keepNodes = false, texture = 1024, maxTris = Infinity } = {}) {
  await MeshoptSimplifier.ready
  // keepUniqueNames: bir xil ko'rinishli, lekin nomi boshqa materiallar qo'shilib ketmasin — rollar nom bo'yicha
  await doc.transform(resample(), dedup({ keepUniqueNames: true }), prune({ keepAttributes: keepNodes, keepLeaves: false }), weld())
  if (!keepNodes) await doc.transform(flatten(), joinPrims({ keepNamed: false }), weld())
  const before = countTris(doc)
  if (before > maxTris) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: maxTris / before, error: 0.002 }))
  await doc.transform(
    prune({ keepAttributes: keepNodes }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [texture, texture], quality: 88 }),
    draco(),
  )
  mkdirSync(dirname(out), { recursive: true })
  await (await getIO()).write(out, doc)
  return { before, after: countTris(doc) }
}

// Sahnadagi uchburchaklar: { mat, node, v: [9 ta son...] } — matrix qo'llangan
export function triangles(doc, matrix = new THREE.Matrix4()) {
  const out = []
  const p = new THREE.Vector3()
  const m = new THREE.Matrix4()
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]
  scene.traverse((node) => {
    const mesh = node.getMesh()
    if (!mesh) return
    m.fromArray(node.getWorldMatrix()).premultiply(matrix)
    const names = []
    for (let n = node; n?.getName; n = n.getParentNode?.()) names.push(n.getName())
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue
      const pos = prim.getAttribute('POSITION')
      const idx = prim.getIndices()
      const n = (idx ?? pos).getCount()
      const v = new Float32Array(n * 3)
      const el = []
      for (let i = 0; i < n; i++) p.fromArray(pos.getElement(idx ? idx.getScalar(i) : i, el)).applyMatrix4(m).toArray(v, i * 3)
      out.push({ mat: prim.getMaterial()?.getName() ?? '', node: node.getName(), names, v })
    }
  })
  return out
}

export function bbox(list, test) {
  const b = new THREE.Box3()
  const p = new THREE.Vector3()
  for (const { v } of list) for (let i = 0; i < v.length; i += 3) if (p.fromArray(v, i) && (!test || test(p))) b.expandByPoint(p)
  return b
}

const matches = (name, list) => list?.some((n) => (n instanceof RegExp ? n.test(name) : n === name))
export const pick = (list, spec) =>
  spec ? list.filter((t) => matches(t.mat, spec.mats) || (spec.nodes && t.names.some((n) => matches(n, spec.nodes)))) : []

/** Mashina o'lchamlari — saytdagi koordinatalarda (metr, oldi −Z, chap −X, yer y=0). Car.jsx → prepareModel bilan bir xil. */
export async function measureCar(cfg) {
  const doc = await (await getIO()).read(at('public', cfg.url))
  let list = triangles(doc)
  if (cfg.normalize) {
    const b = bbox(list)
    const s = b.getSize(new THREE.Vector3())
    const c = b.getCenter(new THREE.Vector3())
    const k = cfg.normalize.length / Math.max(s.x, s.z)
    const f = cfg.normalize.flip ? -1 : 1
    for (const { v } of list)
      for (let i = 0; i < v.length; i += 3) {
        v[i] = f * (v[i] - c.x) * k
        v[i + 1] = (v[i + 1] - b.min.y) * k
        v[i + 2] = f * (v[i + 2] - c.z) * k
      }
  }
  const box = bbox(list)
  const body = pick(list, cfg.parts.body)
  // ko'zgusiz eni: pastki yarmidan
  const low = bbox(body, (p) => p.y < box.max.y * 0.55)
  const hub = cfg.wheels.hub
  const wheelTris = hub ? list.filter((t) => t.mat === hub) : pick(list, { nodes: Object.values(cfg.wheels.nodes) })
  const rimTris = pick(list, cfg.parts.rims)
  const quad = (tris, sx, sz) => bbox(tris, (p) => Math.sign(p.x) === sx && Math.sign(p.z) === sz)
  const wheels = Object.fromEntries(
    [['fl', -1, -1], ['fr', 1, -1], ['rl', -1, 1], ['rr', 1, 1]].map(([k, sx, sz]) => {
      const w = quad(wheelTris, sx, sz)
      const r = quad(rimTris, sx, sz)
      const c = w.getCenter(new THREE.Vector3())
      return [k, { center: c, radius: (w.max.z - w.min.z) / 2, rim: (r.max.z - r.min.z) / 2, face: Math.max(Math.abs(r.min.x), Math.abs(r.max.x)) - Math.abs(c.x) }]
    }),
  )
  // yuqoridan (x, z) nuqtadagi eng baland kuzov yuzasi
  const heightAt = (x, z) => {
    let best = -Infinity
    for (const { v } of body.length ? body : list)
      for (let i = 0; i < v.length; i += 9) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = v.subarray(i, i + 9)
        const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
        if (Math.abs(d) < 1e-12) continue
        const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d
        const w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d
        if (u >= 0 && w >= 0 && u + w <= 1) best = Math.max(best, u * ay + w * by + (1 - u - w) * cy)
      }
    return best
  }
  const spec = cfg.wheels.split
  const moving = new Set([...pick(list, Array.isArray(spec) ? { mats: spec } : (spec ?? { nodes: Object.values(cfg.wheels.nodes ?? {}) })), ...rimTris, ...wheelTris])
  const shell = list.filter((t) => !moving.has(t))
  return { list, body, shell, box, low, halfW: Math.max(-low.min.x, low.max.x), wheels, heightAt }
}

// JSON'dagi fit → matritsa (CarParts.jsx → buildPart bilan bir xil)
export const fitMatrix = ({ pos = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot.map(THREE.MathUtils.degToRad))),
    new THREE.Vector3(scale, scale, scale),
  )

/** Taxminiy joylashuv: slot turi va mashina o'lchamidan. Aniq joyi suratga qarab qo'lda to'g'rilanadi. */
export function autoFit(doc, slotId, slot, car, { rot, size, scale } = {}) {
  const raw = bbox(triangles(doc)).getSize(new THREE.Vector3())
  const notes = []
  const W = car.halfW * 2
  if (slotId === 'rim') {
    // o'q — eng yupqa tomoni; o'q +X ga keltiriladi
    if (!rot) rot = raw.x <= raw.y && raw.x <= raw.z ? [0, 0, 0] : raw.z <= raw.y ? [0, 90, 0] : [0, 0, -90]
    const b = bbox(triangles(doc, fitMatrix({ rot })))
    const s = b.getSize(new THREE.Vector3())
    const c = b.getCenter(new THREE.Vector3())
    const R = car.wheels.fl.rim
    const k = scale ?? (size ? size / s.y : (2 * R) / Math.max(s.y, s.z))
    notes.push('disk yuzasi tashqariga qaraganini tekshiring; teskari bo\'lsa --rot ga Y bo\'yicha 180 qo\'shing')
    // old yuzasi zavod diski yuzasi bilan tekis
    return { fit: { pos: [car.wheels.fl.face - b.max.x * k, -c.y * k, -c.z * k], rot, scale: k }, notes }
  }
  const lengthwise = !!slot.length
  if (!rot) {
    rot = [0, 0, 0]
    if (lengthwise ? raw.x > raw.z : raw.z > raw.x * 1.15) (rot = [0, 90, 0]), notes.push('uzun tomoni boshqa o\'qda edi — Y bo\'yicha 90° burildi (oldi/orqasini tekshiring)')
  }
  const b0 = bbox(triangles(doc, fitMatrix({ rot })))
  const s0 = b0.getSize(new THREE.Vector3())
  const axis = lengthwise ? 'z' : 'x'
  const gap = car.wheels.rl.center.z - car.wheels.fl.center.z - car.wheels.fl.radius * 2
  const target = size ?? (lengthwise ? gap * slot.length : W * slot.width)
  // haqiqiy metrda yasalgan bo'lsa (±12%) — masshtabga tegilmaydi
  const k = scale ?? (!size && Math.abs(s0[axis] / target - 1) < 0.12 ? 1 : target / s0[axis])
  const b = bbox(triangles(doc, fitMatrix({ rot, scale: k })))
  const s = b.getSize(new THREE.Vector3())
  const c = b.getCenter(new THREE.Vector3())
  const { min, max } = car.box
  // pastki qirra: tashqi qobiq (kuzov bo'yog'i ostidagi qora plastik bilan), tubi va g'ildiraklarsiz
  const bottom = (z0, z1, x0 = 0) => bbox(car.shell, (p) => p.z > z0 && p.z < z1 && Math.abs(p.x) >= x0).min.y
  const mid = (car.wheels.fl.center.z + car.wheels.rl.center.z) / 2
  const pos = [-c.x, 0, 0]
  let mirror = false
  const side = () => {
    // bitta tomoni berilgan bo'lsa — chapga qo'yiladi, o'ngi ko'zgu nusxa
    if (s.x < W * 0.5) (mirror = true), (pos[0] = -car.halfW - 0.01 - b.min.x)
  }
  if (slotId === 'front' || slotId === 'grille') (pos[2] = min.z - 0.01 - b.min.z), (pos[1] = slotId === 'front' ? bottom(min.z, min.z + 0.35) - b.min.y : 0.55 - c.y)
  else if (slotId === 'rear' || slotId === 'exhaust') (pos[2] = max.z + 0.01 - b.max.z), (pos[1] = slotId === 'rear' ? bottom(max.z - 0.35, max.z) - b.min.y : bottom(max.z - 0.35, max.z) - c.y)
  else if (slotId === 'skirts') side(), (pos[2] = mid - c.z), (pos[1] = bottom(mid - 0.5, mid + 0.5, car.halfW * 0.88) - b.min.y)
  else if (slotId === 'spoiler') (pos[2] = max.z - 0.08 - b.max.z), (pos[1] = car.heightAt(0, max.z - 0.08 - s.z / 2) - b.min.y)
  else if (slotId === 'hood') (pos[2] = min.z + 0.2 - b.min.z), (pos[1] = car.heightAt(0, min.z + 0.2 + s.z / 2) + 0.01 - b.max.y)
  else if (slotId === 'lights') (pos[2] = min.z + 0.05 - b.min.z), (pos[1] = max.y * 0.48 - c.y)
  else if (slotId === 'roof') (pos[2] = 0.25 - c.z), (pos[1] = car.heightAt(0, 0.25) - b.min.y)
  else if (slotId === 'mirrors') side(), (pos[2] = -0.6 - c.z), (pos[1] = max.y * 0.62 - c.y)
  else side(), (pos[2] = mid - c.z), (pos[1] = car.wheels.fl.radius - c.y)
  if (!pos.every(Number.isFinite)) {
    notes.push('kuzov yuzasi topilmadi — balandlikni qo\'lda kiriting')
    pos.forEach((n, i) => Number.isFinite(n) || (pos[i] = 0))
  }
  if (k !== 1) notes.push(`masshtab ${k.toFixed(4)} (${axis.toUpperCase()} bo'yicha ${target.toFixed(2)} m ga keltirildi)`)
  return { fit: { pos, rot, scale: k, ...(mirror && { mirror }) }, notes }
}
export const roundFit = (fit) => ({ ...fit, pos: fit.pos.map((n) => +n.toFixed(4)), scale: +fit.scale.toPrecision(6) })
