import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { pillarGeometry, surfaceX } from './doors'

// ─────────────────────────────────────────────────────────────────────────────
//  Ochiladigan eshiklar (BYD). Modelda kuzov yaxlit mesh, eshik chizig'i ustidan yopishtirilgan tasma edi —
//  shuning uchun yuklashda kuzov, xrom va qora qismlar eshik konturi bo'ylab kesiladi.
//  Kontur — yon ko'rinishda (z, y), metr; model chizig'idan ("joints") o'lchangan. Oldi −Z.
//  Kesilgan joylar uchun: eshik qalinligi va ichki ramkasi, kuzov o'yig'i, ostona, ustun qoplamasi.
// ─────────────────────────────────────────────────────────────────────────────

const B_SEAM = [
  [0.264, 1.621], [0.204, 1.26], [0.198, 1.2], [0.186, 1.14], [0.178, 1.08], [0.17, 1.02], [0.163, 0.96], [0.159, 0.84],
  [0.156, 0.75], [0.156, 0.66], [0.158, 0.54], [0.16, 0.28],
]
const FRONT = [
  [-0.855, 0.28], [-0.857, 0.42], [-0.865, 0.48], [-0.875, 0.6], [-0.885, 0.66], [-0.891, 0.72], [-0.897, 0.8], [-0.901, 0.87],
  [-0.905, 0.96], [-0.909, 1.05], [-0.911, 1.1], [-0.907, 1.14], [-0.902, 1.17], [-0.82, 1.23], [-0.74, 1.312], [-0.66, 1.362],
  [-0.58, 1.414], [-0.42, 1.47], [-0.34, 1.518], [-0.26, 1.557], [-0.18, 1.587], [-0.02, 1.612], [0.06, 1.618], ...B_SEAM,
]
const REAR = [
  ...B_SEAM.slice().reverse(), [0.46, 1.622], [0.54, 1.619], [0.62, 1.615], [0.78, 1.611], [0.86, 1.6], [0.94, 1.598],
  [1.02, 1.593], [1.078, 1.586], [1.09, 1.55], [1.242, 1.3], [1.286, 1.25], [1.333, 1.2], [1.34, 1.15], [1.33, 1.1], [1.31, 1.05],
  [1.287, 1.0], [1.258, 0.95], [1.226, 0.9], [1.2, 0.848], [1.16, 0.85], [1.08, 0.816], [1.0, 0.74], [0.95, 0.66], [0.92, 0.58],
  [0.9, 0.5], [0.885, 0.41], [0.88, 0.28],
]
const isSeam = ([z, y]) => B_SEAM.some((p) => p[0] === z && p[1] === y)
const rect = (z0, z1, y0, y1) => [[z0, y0], [z0, y1], [z1, y1], [z1, y0]]

// key, tomon (−1 chap), kontur, ichki panel hududi, oyna osti chizig'i, oshiq-moshiq [x, z], ochilish burchagi
const DEFS = [
  { id: 'f', outline: FRONT, card: rect(-1, 0.165, 0.3, 1.4), ledge: rect(-0.6, 0.075, 1.1, 1.245), hinge: [0.85, -0.875], angle: 1.08 },
  { id: 'r', outline: REAR, card: rect(0.275, 1.3, 0.3, 1.4), ledge: rect(0.36, 0.98, 1.1, 1.275), hinge: [0.85, 0.2], angle: 1.12 },
]
const MATS = [
  'CarPaint', 'Black_Plastic_Map_B', 'Blask_Shine_Map_B', 'Chrome_Map_B', 'joints', 'glas', 'Black_Mirror', 'Mirror_Plastic',
  'map_Mirror', 'mirrors', 'Map_C',
]

/* ── Kesish ── */

function inside(poly, z, y) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [zi, yi] = poly[i]
    const [zj, yj] = poly[j]
    if (yi > y !== yj > y && z < ((zj - zi) * (y - yi)) / (yj - yi) + zi) c = !c
  }
  return c
}
const cross = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
const hits = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
const holds = (t, p) => {
  const s = [cross(t[0].p, t[1].p, p), cross(t[1].p, t[2].p, p), cross(t[2].p, t[0].p, p)]
  return s.every((v) => v >= 0) || s.every((v) => v <= 0)
}
const mid = (a, b, t) => ({ p: a.p.map((v, i) => v + (b.p[i] - v) * t), v: a.v.map((v, i) => v + (b.v[i] - v) * t) })

// Uchburchakni to'g'ri chiziq bo'yicha bo'ladi (qirralar yo'nalishi saqlanadi)
function splitByLine(t, a, b) {
  const d = t.map((q) => cross(a, b, q.p))
  const e = 1e-7
  if (d.every((v) => v > -e) || d.every((v) => v < e)) return [t]
  const parts = [[], []]
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3
    if (d[i] >= 0) parts[0].push(t[i])
    if (d[i] <= 0) parts[1].push(t[i])
    if (d[i] * d[j] < 0) {
      const m = mid(t[i], t[j], d[i] / (d[i] - d[j]))
      parts[0].push(m)
      parts[1].push(m)
    }
  }
  return parts.flatMap((q) => (q.length < 3 ? [] : q.length === 3 ? [q] : [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]))
}

function splitByOutline(tri, poly) {
  let list = [tri]
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    list = list.flatMap((t) =>
      holds(t, a) || holds(t, b) || [0, 1, 2].some((k) => hits(a, b, t[k].p, t[(k + 1) % 3].p)) ? splitByLine(t, a, b) : [t],
    )
  }
  return list
}

/**
 * Mesh'dan regions (har biri { door, poly }) ichidagi qismni kesib oladi. Qolgani mesh'da qoladi,
 * kesilgani — root koordinatasidagi yangi mesh bo'lib eshik guruhiga o'tadi.
 * whole: mayda bo'laklar (tutqich, ko'zgu) va oynalar kesilmaydi — markazi qayerda bo'lsa, o'sha yoqda.
 */
function carve(mesh, regions, { whole = false, name = mesh.name, proj = (w) => [w.z, w.y], pick } = {}) {
  const g = mesh.geometry
  const attrs = Object.entries(g.attributes)
  const pos = g.attributes.position
  const n = g.index ? g.index.count : pos.count
  const ix = (i) => (g.index ? g.index.getX(i) : i)
  const W = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld))
  const flat = W.map(proj)
  const read = (i) => ({ p: flat[i], v: attrs.flatMap(([, a]) => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k))) })

  // bog'langan bo'laklar
  const comp = new Map()
  let find
  if (whole) {
    const seen = new Map()
    const par = W.map((v, i) => {
      const k = (Math.round(v.x * 3000) * 65536 + Math.round(v.y * 3000)) * 65536 + Math.round(v.z * 3000)
      if (!seen.has(k)) seen.set(k, i)
      return seen.get(k)
    })
    find = (a) => {
      while (par[a] !== a) a = par[a] = par[par[a]]
      return a
    }
    for (let t = 0; t < n; t += 3) for (const k of [1, 2]) par[find(ix(t + k))] = find(ix(t))
    for (let t = 0; t < n; t++) {
      const r = find(ix(t))
      if (!comp.has(r)) comp.set(r, new THREE.Box3())
      comp.get(r).expandByPoint(W[ix(t)])
    }
    const isGlass = mesh.userData.orig?.material.name === 'glas'
    for (const [r, b] of comp) {
      const c = b.getCenter(new THREE.Vector3())
      const s = b.getSize(new THREE.Vector3())
      const oneSide = Math.min(Math.abs(b.min.x), Math.abs(b.max.x)) > 0.5 && b.min.x * b.max.x > 0
      const small = oneSide && (isGlass || (s.z < 0.35 && s.y < 0.35))
      comp.set(r, small ? { to: regions.find((q) => q.door.side * c.x > 0 && inside(q.poly, c.z, c.y)) ?? null } : isGlass ? { to: null } : null)
    }
  }

  // Kesilmagan uchburchak — uchta indeks, kesilgani — uchta { p, v } nuqta
  const keep = []
  const out = new Map(regions.map((r) => [r, []]))
  const reach = new Map(regions.map((r) => [r, new THREE.Box2().setFromPoints(r.poly.map((p) => new THREE.Vector2(...p)))]))
  const far = ({ min, max }, a, b, c) =>
    Math.max(a[0], b[0], c[0]) < min.x || Math.min(a[0], b[0], c[0]) > max.x || Math.max(a[1], b[1], c[1]) < min.y || Math.min(a[1], b[1], c[1]) > max.y
  for (let t = 0; t < n; t += 3) {
    const [a, b, c] = [ix(t), ix(t + 1), ix(t + 2)]
    const tri = [a, b, c]
    const fixed = whole && comp.get(find(a))
    if (fixed) {
      ;(fixed.to ? out.get(fixed.to) : keep).push(tri)
      continue
    }
    const x = [W[a].x, W[b].x, W[c].x]
    // pick — yon eshikdan boshqa kesim (orqa eshik): uchburchakni o'zi tanlaydi
    const side = pick ? (pick(W[a], W[b], W[c]) ? 1 : 0) : Math.min(...x) > 0.5 ? 1 : Math.max(...x) < -0.5 ? -1 : 0
    const near = side && regions.filter((r) => (pick || r.door.side === side) && !far(reach.get(r), flat[a], flat[b], flat[c]))
    if (!near?.length) {
      keep.push(tri)
      continue
    }
    let rest = [tri.map(read)]
    for (const r of near) {
      rest = rest.flatMap((q) => splitByOutline(q, r.poly)).filter((q) => {
        const isIn = inside(r.poly, (q[0].p[0] + q[1].p[0] + q[2].p[0]) / 3, (q[0].p[1] + q[1].p[1] + q[2].p[1]) / 3)
        if (isIn) out.get(r).push(q)
        return !isIn
      })
    }
    keep.push(...rest)
  }

  const build = (tris) => {
    const geo = new THREE.BufferGeometry()
    let o = 0
    for (const [key, a] of attrs) {
      const arr = new Float32Array(tris.length * 3 * a.itemSize)
      tris.forEach((t, i) => t.forEach((q, j) => { for (let k = 0; k < a.itemSize; k++) arr[(i * 3 + j) * a.itemSize + k] = q.v ? q.v[o + k] : a.getComponent(q, k) }))
      geo.setAttribute(key, new THREE.BufferAttribute(arr, a.itemSize))
      o += a.itemSize
    }
    return geo
  }
  const made = []
  for (const [r, tris] of out) {
    if (!tris.length) continue
    const m = new THREE.Mesh(build(tris).applyMatrix4(mesh.matrixWorld), mesh.material)
    m.name = name
    m.userData = { ...mesh.userData, orig: { ...mesh.userData.orig, x: 0, y: 0, rotX: 0 } }
    r.door.inner.add(m)
    made.push(m)
  }
  if (made.length) mesh.geometry = build(keep)
  return made
}

/* ── Qalinlik va o'yiq ── */

/**
 * Bir yo'nalishda yuzlab nur otish uchun. THREE.Raycaster har nurda butun kuzovni (yuz minglab uchburchak) tekshiradi —
 * bu yerda uchburchaklar bir marta nur bo'ylab tekislikka yoyilib, kataklarga bo'linadi va nur faqat o'z katagini ko'radi.
 * proj(p) → [a, b] — nur bo'ylab o'zgarmaydigan koordinatalar; near(p) — shu nuqtasi yo'q uchburchaklar tashlanadi.
 * Qaytaradi: (a, b, ok) → ok(nuqta) shartiga mos eng yaqin nuqta yoki undefined.
 */
const CELL = 0.03
function caster(meshes, dir, proj, near) {
  const bins = new Map()
  const [e1, e2] = [new THREE.Vector3(), new THREE.Vector3()]
  for (const o of meshes) {
    const { index, attributes: { position: pos } } = o.geometry
    const n = index ? index.count : pos.count
    const facing = o.material.side === THREE.DoubleSide ? 0 : (o.material.side === THREE.BackSide ? 1 : -1) * Math.sign(o.matrixWorld.determinant())
    for (let t = 0; t < n; t += 3) {
      const tri = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, index ? index.getX(t + k) : t + k).applyMatrix4(o.matrixWorld))
      if (!tri.some(near)) continue
      // nurga orqasi bilan turgan yuzaga nur tegmaydi (Raycaster'dagidek)
      const turn = e1.subVectors(tri[1], tri[0]).cross(e2.subVectors(tri[2], tri[0])).dot(dir)
      if (!turn || turn * facing < 0) continue
      const q = tri.map(proj)
      const [i0, i1, j0, j1] = [0, 1].flatMap((k) => [Math.min(q[0][k], q[1][k], q[2][k]), Math.max(q[0][k], q[1][k], q[2][k])]).map((v) => Math.floor(v / CELL))
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          const key = i * 4096 + j
          if (!bins.has(key)) bins.set(key, [])
          bins.get(key).push({ tri, q })
        }
    }
  }
  return (a, b, ok) => {
    let best
    let bd = Infinity
    for (const { tri, q } of bins.get(Math.floor(a / CELL) * 4096 + Math.floor(b / CELL)) ?? []) {
      const s = [cross(q[1], q[2], [a, b]), cross(q[2], q[0], [a, b]), cross(q[0], q[1], [a, b])]
      if (!s.every((v) => v >= 0) && !s.every((v) => v <= 0)) continue
      const sum = s[0] + s[1] + s[2]
      if (!sum) continue
      const p = new THREE.Vector3().addScaledVector(tri[0], s[0] / sum).addScaledVector(tri[1], s[1] / sum).addScaledVector(tri[2], s[2] / sum)
      const d = p.dot(dir)
      if (d < bd && ok(p)) [bd, best] = [d, p]
    }
    return best
  }
}

const densify = (pts) =>
  pts.flatMap((a, i) => {
    const b = pts[(i + 1) % pts.length]
    const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.04))
    const seam = isSeam(a) && isSeam(b)
    return Array.from({ length: k }, (_, j) => ({ z: a[0] + ((b[0] - a[0]) * j) / k, y: a[1] + ((b[1] - a[1]) * j) / k, seam }))
  })

// Kontur nuqtalariga kuzovning tashqi x masofasi va ichkariga yo'nalgan normal
function profile(outline, hit) {
  const ring = densify(outline)
  const flat = ring.map((p) => [p.z, p.y])
  let last = 0.9
  ring.forEach((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length]
    const b = ring[(i + 1) % ring.length]
    const l = Math.hypot(b.z - a.z, b.y - a.y) || 1
    p.n = [-(b.y - a.y) / l, (b.z - a.z) / l]
    if (!inside(flat, p.z + p.n[0] * 0.004, p.y + p.n[1] * 0.004)) p.n = [-p.n[0], -p.n[1]]
    // 0.945 dan tashqaridagisi — ko'zgu
    const h = hit(p.z + p.n[0] * 0.008, Math.max(0.3, p.y + p.n[1] * 0.008), (q) => q.x > -0.945 && q.x < -0.55)
    p.x = last = h ? -h.x : last
  })
  // yakka xato nurlar — mediana; ichki yuza uchun — tekislangan qiymat
  const near = (get, i, w) => Array.from({ length: 2 * w + 1 }, (_, k) => get(ring[(i + k - w + ring.length) % ring.length]))
  const med = ring.map((_, i) => near((p) => p.x, i, 1).sort((a, b) => a - b)[1])
  ring.forEach((p, i) => (p.x = med[i]))
  const raw = ring.map((p) => ((p.ix = innerX(p)), p.ix))
  const avg = raw.map((_, i) => near((p) => p.ix, i, 2).reduce((s, v) => s + v, 0) / 5)
  ring.forEach((p, i) => (p.ix = Math.min(avg[i], p.x - 0.012)))
  return ring
}

function ribbon(ring, side, A, B, skip) {
  const v = []
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]
    if (skip?.(p, q)) return
    const [a, b, c, d] = [A(p), A(q), B(q), B(p)].map(([x, y, z]) => [side * x, y, z])
    v.push(...a, ...b, ...c, ...a, ...c, ...d)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2))
  return toCreasedNormals(g, 0.6)
}

// Eshikning ichki yuzasi: pastda — panel orqasi, oyna atrofida — ramka qalinligi
function innerX(p) {
  const card = p.y < 0.42 ? 0.835 : surfaceX(p.z, p.y) + 0.004
  const k = THREE.MathUtils.smoothstep(p.y, 1.12, 1.24)
  return Math.min(p.x - 0.012, card * (1 - k) + (p.x - 0.05) * k)
}

// Eshik ichki tunukasi: panel yetmagan joylarda (orqa qiya qirra, past) bo'shliq ko'rinmasin
function backing(outline, ring, side) {
  const S = 0.05
  const v = []
  const z0 = Math.min(...outline.map((p) => p[0]))
  const z1 = Math.max(...outline.map((p) => p[0]))
  const at = ([z, y]) => {
    let best = ring[0]
    let bd = Infinity
    for (const p of ring) {
      const d = Math.hypot(p.z - z, p.y - y)
      if (d < bd) [bd, best] = [d, p]
    }
    const w = Math.min(1, bd / 0.1)
    const x = surfaceX(z, y) + 0.008
    return [side * (best.ix * (1 - w) + Math.max(x, 0.7) * w + 0.001), y, z]
  }
  for (let z = z0; z < z1; z += S)
    for (let y = 0.28; y < (z > 0.96 ? 1.23 : 1.17); y += S) {
      const c = [[z, y], [z + S, y], [z + S, y + S], [z, y + S]].map((p) => ({ p, v: [] }))
      for (const tri of [[c[0], c[1], c[2]], [c[0], c[2], c[3]]])
        for (const q of splitByOutline(tri, outline))
          if (inside(outline, (q[0].p[0] + q[1].p[0] + q[2].p[0]) / 3, (q[0].p[1] + q[1].p[1] + q[2].p[1]) / 3)) for (const k of q) v.push(...at(k.p))
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2))
  return toCreasedNormals(g, 0.6)
}

/* ── Orqa eshik (yukxona) ──
   Kontur orqadan ko'rinishda: [x, t], t = y − 0.6·z — bamperdan tomgacha uzluksiz o'sadi, shuning uchun
   tik yuza ham, tomning orqa qismi ham bitta tekis kontur bilan kesiladi. Chizig'i modeldagi "joints" dan. */
const SKEW = 0.6
const TAIL_HALF = [
  [0, -0.724], [0.3, -0.712], [0.54, -0.691], [0.6, -0.626], [0.65, -0.562], [0.67, -0.516], [0.68, -0.472], [0.69, -0.398], [0.69, -0.28],
  [0.692, -0.133], [0.69, -0.092], [0.68, -0.038], [0.66, 0.038], [0.64, 0.12], [0.632, 0.26], [0.638, 0.45], [0.645, 0.578], [0.5, 0.626],
  [0.3, 0.646], [0, 0.658],
]
const TAIL = [...TAIL_HALF, ...TAIL_HALF.slice(1, -1).map(([x, t]) => [-x, t]).reverse()]
const TAIL_HINGE = [0, 1.6, 1.63]
const skew = (w) => [w.x, w.y - SKEW * w.z]
const carveTail = (mesh, door, name = mesh.name) =>
  carve(mesh, [{ door, poly: TAIL }], { name, proj: skew, pick: (a, b, c) => Math.min(a.z, b.z, c.z) > 1.5 && Math.min(a.y, b.y, c.y) > 0.6 })

function buildTail(root, group, nameOf, black, add, jamb) {
  const pivot = new THREE.Group()
  const inner = new THREE.Group()
  pivot.name = 'door_tail'
  pivot.userData.door = 'tail'
  pivot.position.set(...TAIL_HINGE)
  inner.position.copy(pivot.position).negate()
  pivot.add(inner)
  group.add(pivot)
  const door = { key: 'tail', axis: 'x', angle: -1.36, pivot, inner }

  const targets = []
  const box = new THREE.Box3()
  root.traverse((o) => {
    if (o.isMesh && o.userData.orig && !o.userData.zone && !/^bumper_|^wheel_/.test(o.name) && !/^wheel_/.test(o.parent.name) && box.setFromObject(o).max.z > 1.6) targets.push(o)
  })
  const shell = targets.filter((o) => ['CarPaint', 'Black_Plastic_Map_B', 'Blask_Shine_Map_B', 'glas', 'red_glass'].includes(o.userData.orig.material.name))

  // konturdagi nuqtaning kuzov yuzasidagi o'rni (nur qiya: t o'zgarmaydi)
  const cast = caster(shell, new THREE.Vector3(0, -SKEW, -1).normalize(), skew, (p) => p.z > 1.5)
  const hit = (x, t) => cast(x, t, (p) => p.z > 1.5)
  const at = (x, t) => {
    for (let k = 1; k > 0.9; k -= 0.01) {
      const p = hit(x * k, t)
      if (p) return p.setX(x)
    }
    return new THREE.Vector3(x, t + SKEW * 1.9, 1.9)
  }
  const flat = densify(TAIL).map((p) => [p.z, p.y])
  const ring = flat.map(([x, t]) => at(x, t))
  const mids = ring.map((p, i) => p.clone().add(ring[(i + 1) % ring.length]).add(ring[(i + ring.length - 1) % ring.length]).divideScalar(3))
  mids.forEach((p, i) => ring[i].copy(p))
  const C = new THREE.Vector3(0, 1.05, 1.5)
  const toward = (p, d) => p.clone().addScaledVector(C.clone().sub(p).normalize(), d)
  const surface = (v) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2))
    return toCreasedNormals(g, 0.6)
  }
  const band = (A, B) => {
    const v = []
    A.forEach((a, i) => {
      const j = (i + 1) % A.length
      for (const p of [a, A[j], B[j], a, B[j], B[i]]) v.push(p.x, p.y, p.z)
    })
    return surface(v)
  }
  // kuzovdagi o'yiq va eshik qalinligi
  const deep = ring.map((p) => toward(p, 0.11))
  add(group, band(ring.map((p) => toward(p, 0.003)), deep), jamb)
  const rubber = deep.map((p) => toward(p, 0.02))
  add(group, band(deep, rubber), black)
  const back = ring.map((p) => toward(p, 0.055))
  add(inner, band(ring.map((p) => toward(p, 0.006)), back), jamb)

  // eshikning ichki paneli: oyna o'rni ochiq
  const S = 0.05
  const v = []
  for (let x = -0.7; x < 0.7; x += S)
    for (let t = -0.75; t < 0.7; t += S) {
      const [cx, ct] = [x + S / 2, t + S / 2]
      if (Math.abs(cx) < 0.55 && ct > 0.1 && ct < 0.5) continue
      const c = [[x, t], [x + S, t], [x + S, t + S], [x, t + S]].map((p) => ({ p, v: [] }))
      for (const tri of [[c[0], c[1], c[2]], [c[0], c[2], c[3]]])
        for (const q of splitByOutline(tri, TAIL))
          if (inside(TAIL, (q[0].p[0] + q[1].p[0] + q[2].p[0]) / 3, (q[0].p[1] + q[1].p[1] + q[2].p[1]) / 3))
            for (const k of q) {
              const p = toward(at(...k.p), 0.055)
              v.push(p.x, p.y, p.z)
            }
    }
  add(inner, surface(v), black)
  for (const o of targets) carveTail(o, door, nameOf(o)) // o'lchovlardan keyin: nurlar butun kuzovga tushsin

  // yukxona ichi: pol, yonlar, o'rindiq orqasi
  const felt = new THREE.MeshStandardMaterial({ name: 'door_felt', color: '#1a1c1f', roughness: 0.96, side: THREE.DoubleSide })
  add(group, new RoundedBoxGeometry(1.36, 0.02, 0.93, 2, 0.006).translate(0, 0.69, 1.735), felt)
  for (const side of [-1, 1]) add(group, new RoundedBoxGeometry(0.02, 0.5, 0.82, 2, 0.006).translate(side * 0.675, 0.94, 1.69), felt)
  add(group, new RoundedBoxGeometry(1.36, 0.6, 0.02, 2, 0.006).translate(0, 0.99, 1.285), felt)
  return door
}

/** root — mashina guruhi (metr). Qaytaradi: { group, list: [{ key, side, pivot, inner, angle }], carveSalon } */
export function buildHinges(root, nameOf) {
  const group = new THREE.Group()
  group.name = 'doors'
  const list = []
  for (const side of [-1, 1])
    for (const d of DEFS) {
      const pivot = new THREE.Group()
      const inner = new THREE.Group()
      const key = d.id + (side < 0 ? 'l' : 'r')
      pivot.name = `door_${key}`
      pivot.userData.door = key
      pivot.position.set(side * d.hinge[0], 0, d.hinge[1])
      inner.position.copy(pivot.position).negate()
      pivot.add(inner)
      group.add(pivot)
      list.push({ ...d, key, side, pivot, inner, angle: side * d.angle })
    }

  const targets = []
  root.traverse((o) => {
    if (o.isMesh && !o.userData.zone && !/^bumper_|^wheel_/.test(o.name) && !/^wheel_/.test(o.parent.name) && MATS.includes(o.userData.orig?.material.name)) targets.push(o)
  })
  const shell = targets.filter((o) => ['CarPaint', 'Black_Plastic_Map_B', 'Blask_Shine_Map_B', 'Chrome_Map_B'].includes(o.userData.orig.material.name))
  const fromLeft = caster(shell, new THREE.Vector3(1, 0, 0), (p) => [p.z, p.y], (p) => p.x > -1.5 && p.x < -0.5)
  const rings = Object.fromEntries(DEFS.map((d) => [d.id, profile(d.outline, fromLeft)]))
  const paint = targets.find((o) => o.userData.orig.material.name === 'CarPaint').userData.orig.material
  const regions = list.map((door) => ({ door, poly: door.outline }))
  for (const o of targets) carve(o, regions, { whole: true, name: nameOf(o) })

  const black = new THREE.MeshStandardMaterial({ name: 'door_black', color: '#111315', roughness: 0.6, side: THREE.DoubleSide })
  const add = (parent, geometry, material) => {
    const m = new THREE.Mesh(geometry, material)
    m.userData.orig = { material, x: 0, y: 0, rotX: 0 }
    m.name = material === paint ? 'door_jamb' : 'door_trim'
    parent.add(m)
  }
  const jamb = paint.clone() // nomi CarPaint — kuzov bo'yog'ini oladi
  for (const d of list) {
    const ring = rings[d.id]
    // eshik qalinligi: tashqi qirradan ichki yuzagacha; keyin ichki ramka
    const edge = (p) => [p.x - 0.0015, p.y + p.n[1] * 0.003, p.z + p.n[0] * 0.003]
    const back = (p) => [p.ix, p.y + p.n[1] * 0.006, p.z + p.n[0] * 0.006]
    const width = (p) => (p.y < 0.35 ? 0.14 : p.y > 1.2 ? 0.042 : 0.07)
    const frame = (p) => [p.ix, p.y + p.n[1] * width(p), p.z + p.n[0] * width(p)]
    for (const [A, B, m] of [[edge, back, jamb], [back, frame, black]]) add(d.inner, ribbon(ring, d.side, A, B), m)
    add(d.inner, backing(d.outline, ring, d.side), black)
    // kuzovdagi o'yiq (B ustuni va ostona alohida)
    const lip = (p) => [p.x - 0.002, p.y - p.n[1] * 0.002, p.z - p.n[0] * 0.002]
    const deep = (p) => [p.x - (p.y > 1.2 ? 0.07 : 0.15), p.y - p.n[1] * 0.002, p.z - p.n[0] * 0.002]
    add(group, ribbon(ring, d.side, lip, deep, (p, q) => p.seam || (p.y < 0.3 && q.y < 0.3)), jamb)
  }
  for (const side of [-1, 1]) {
    const sill = new RoundedBoxGeometry(0.2, 0.115, 1.76, 3, 0.012).translate(side * 0.725, 0.355, 0.01) // salon poli 0.405 da — undan 8 mm baland
    add(group, sill, jamb)
    add(group, new RoundedBoxGeometry(0.06, 0.004, 0.62, 2, 0.0015).translate(side * 0.775, 0.414, -0.36), black)
    add(group, new RoundedBoxGeometry(0.06, 0.004, 0.46, 2, 0.0015).translate(side * 0.775, 0.414, 0.52), black)
    add(group, pillarGeometry(side), jamb)
  }
  const tail = buildTail(root, group, nameOf, black, add, jamb)
  list.push(tail)
  root.add(group)
  root.updateMatrixWorld(true)

  // Salon qismlari: ichki panel va oyna osti reykasi eshik bilan ketadi
  const sides = list.filter((d) => d !== tail)
  const carveSalon = ({ doors, headliner }) => [
    ...carve(doors, sides.map((door) => ({ door, poly: door.card }))),
    ...carve(headliner, sides.map((door) => ({ door, poly: door.ledge }))),
    ...carveTail(headliner, tail),
  ]
  return { group, list, carveSalon }
}
