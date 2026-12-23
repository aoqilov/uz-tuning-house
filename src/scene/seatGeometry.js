import * as THREE from 'three'

// ─────────────────────────────────────────────────────────────
//  BYD o'rindiqlari: kodda yasalgan hajmli yostiqlar. O'lchamlar asl modeldan o'lchangan (metr, mashina
//  koordinatalari: oldi −Z, y — balandlik). Har bir yostiq — `b` o'qi bo'ylab cho'zilgan yopiq sirt:
//    axis 'y' — suyanchiq (old yuzasi −Z ga), 'z' — o'tirg'ich (yuzasi tepaga)
//    W — yarim eni, F — old yuza, B — orqa yuza, bol — yon tirgak balandligi
//    wi — o'rta qism (insert) yarim eni, ins — uning boshi/oxiri
//    chan — o'rta qismdagi bo'ylama choklar (wi ulushida), hs — uning ko'ndalang choklari, fs — butun endagi choklar
// ─────────────────────────────────────────────────────────────

const { smoothstep } = THREE.MathUtils

// Nuqtalar orqali silliq egri chiziq (Hermite)
function curve(pts) {
  if (typeof pts === 'number') return () => pts
  const n = pts.length
  const d = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)]
    const c = pts[Math.min(n - 1, i + 1)]
    return (c[1] - a[1]) / (c[0] - a[0])
  })
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1]
    if (x >= pts[n - 1][0]) return pts[n - 1][1]
    let i = 0
    while (x > pts[i + 1][0]) i++
    const h = pts[i + 1][0] - pts[i][0]
    const t = (x - pts[i][0]) / h
    const u = 1 - t
    return pts[i][1] * u * u * (1 + 2 * t) + pts[i + 1][1] * t * t * (3 - 2 * t) + h * (d[i] * t * u * u - d[i + 1] * t * t * u)
  }
}

// Choklar atrofida zich, qolgan joyda siyrak nuqtalar
const NEAR = [0, 0.0015, 0.0035, 0.007, 0.012, 0.02]
function ticks(a, b, seams, gap) {
  const s = new Set([a, b])
  for (const c of seams) for (const o of NEAR) for (const k of [-1, 1]) if (c + k * o > a && c + k * o < b) s.add(c + k * o)
  const l = [...s].sort((p, q) => p - q).filter((v, i, r) => !i || v - r[i - 1] > 0.0008 || seams.includes(v))
  const out = []
  l.forEach((v, i) => {
    if (i) {
      const m = Math.ceil((v - l[i - 1]) / gap)
      for (let j = 1; j < m; j++) out.push(l[i - 1] + ((v - l[i - 1]) * j) / m)
    }
    out.push(v)
  })
  return out
}

function pillow(o) {
  const { axis, b: [b0, b1], r = 0.04, p = 3.6, chan = [], hs = [], fs = [], vs = [], puff = 0.008 } = o
  const sd = o.sd ?? (axis === 'y' ? -1 : 1) // old yuza qaysi tomonga qaragan
  const [W, F, B, bol, wi] = [o.W, o.F, o.B, o.bol ?? 0, o.wi ?? 0.08].map(curve)
  const ins = o.ins
  const inIns = (b) => ins && b >= ins[0] - 1e-6 && b <= ins[1] + 1e-6
  const ends = ins ? ins.filter((v) => v > b0 && v < b1) : []

  const row = (b) => {
    const q = Math.min(1, Math.max(0, Math.min(b - b0, b1 - b) / r))
    const e = Math.sqrt(Math.max(0, 1 - (1 - q) ** 2))
    const w = W(b) - r * (1 - e)
    return { b, e, w, i: Math.min(wi(b), w * 0.78) }
  }
  // eng yaqin chokkacha masofa
  const seam = (R, x) => {
    const ax = Math.abs(x)
    let d = 1
    if (inIns(R.b)) {
      d = Math.abs(ax - R.i)
      for (const c of chan) d = Math.min(d, Math.abs(ax - c * R.i))
    }
    const over = Math.max(0, ax - R.i)
    for (const s of [...hs, ...ends]) d = Math.min(d, Math.hypot(R.b - s, over))
    for (const s of fs) d = Math.min(d, Math.abs(R.b - s))
    for (const s of vs) d = Math.min(d, Math.hypot(ax, Math.max(0, s[0] - R.b, R.b - s[1])))
    if (ins && !inIns(R.b)) d = Math.min(d, Math.hypot(ax - R.i, Math.min(...ins.map((s) => Math.abs(R.b - s)))))
    return d
  }
  const place = (x, h, b) => (axis === 'y' ? [x, b, h] : [x, h, b])
  const at = (R, x, front, lift = 0, flat = false) => {
    const f = F(R.b)
    const k = B(R.b)
    const mid = (f + k) / 2
    const frac = Math.max(0, 1 - Math.min(1, Math.abs(x) / Math.max(R.w, 1e-5)) ** p) ** (1 / p)
    if (!front) return place(x, mid + (k - mid) * R.e * frac, R.b)
    const d = flat ? 1 : seam(R, x) // flat — choksiz yuza: naqsh (UV) chok ustida sakramaydi
    const up = bol(R.b) * smoothstep(Math.abs(x), R.i * 0.8, R.i + (R.w - R.i) * 0.62) + puff * (1 - Math.exp(-d / 0.011)) - 0.0035 * Math.exp(-d / 0.0025)
    // tekis bo'lmagan haqiqiy to'ldirma: 1 mm atrofidagi yumshoq to'lqin
    const soft = 0.0009 * (Math.sin(x * 61 + R.b * 23) + Math.sin(R.b * 71 - x * 17)) * smoothstep(d, 0, 0.03)
    return place(x, mid + (f + sd * (up + soft + lift) - mid) * R.e * frac, R.b)
  }

  const rows = ticks(b0, b1, [...hs, ...fs, ...ends, b0 + 0.004, b1 - 0.004], 0.015).map(row)
  const wm = wi((b0 + b1) / 2)
  const T = ticks(-wm, wm, [-wm, wm, ...chan.flatMap((c) => [-c * wm, c * wm]), ...(vs.length ? [0] : [])], 0.014).map((v) => v / wm)
  const Q = [0.012, 0.03, 0.06, 0.11, 0.18, 0.26, 0.34, 0.42, 0.5, 0.58, 0.66, 0.74, 0.82, 0.88, 0.94, 1]
  // q=0 → chok, q=1 → chet
  const edge = (R, q) => {
    const a = Math.acos(Math.min(1, (R.i / Math.max(R.w, 1e-5)) ** (p / 2)))
    return R.w * Math.max(0, Math.cos(a * (1 - q))) ** (2 / p)
  }
  const cols = [...Q.map((q) => ({ q, s: -1 })).reverse(), ...T.map((t) => ({ t })), ...Q.map((q) => ({ q, s: 1 }))]
  const back = Array.from({ length: 19 }, (_, i) => Math.PI * (i / 18))

  const pos = []
  const uv = []
  const col = []
  const main = []
  const mid = []
  const grid = (n, X, front) => {
    const start = pos.length / 3
    let v = 0
    let prev
    const c0 = Math.floor(n / 2)
    for (const R of rows) {
      const pts = Array.from({ length: n }, (_, j) => at(R, X(R, j), front))
      const uvp = Array.from({ length: n }, (_, j) => at(R, X(R, j), front, 0, true))
      if (prev) v += Math.hypot(uvp[c0][1] - prev[1], uvp[c0][2] - prev[2])
      prev = uvp[c0]
      const u = [0]
      for (let j = 1; j < n; j++) u.push(u[j - 1] + Math.hypot(...uvp[j].map((a, k) => a - uvp[j - 1][k])))
      pts.forEach((q, j) => {
        pos.push(...q)
        uv.push(u[j] - u[c0], v)
        const d = front ? seam(R, X(R, j)) : 1
        const s = (1 - 0.5 * Math.exp(-d / 0.0035)) * (o.ao ? o.ao(R.b) : 1)
        col.push(s, s, s)
      })
    }
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < n - 1; j++) {
        const a = start + i * n + j
        const list = front && j >= Q.length && j < Q.length + T.length - 1 && inIns(rows[i].b) && inIns(rows[i + 1].b) ? mid : main
        list.push(a, a + 1, a + n, a + 1, a + n + 1, a + n)
      }
  }
  grid(cols.length, (R, j) => (cols[j].s ? cols[j].s * edge(R, cols[j].q) : cols[j].t * R.i), true)
  grid(back.length, (R, j) => -R.w * Math.sign(Math.cos(back[j])) * Math.abs(Math.cos(back[j])) ** (2 / p), false)

  // old va orqa yuza yo'nalishi: old yuzaning normali sd tomonga qarasin, orqaniki — teskari
  const nf = cols.length * rows.length
  const hAxis = axis === 'y' ? 2 : 1
  const orient = (list) => {
    for (const isFront of [true, false]) {
      let sum = 0
      const tris = []
      for (let i = 0; i < list.length; i += 3) if (list[i] < nf === isFront) tris.push(i)
      const P = (i, k) => pos[i * 3 + k]
      const [m, n] = [(hAxis + 1) % 3, (hAxis + 2) % 3]
      for (const i of tris) {
        const [a, b, c] = [list[i], list[i + 1], list[i + 2]]
        sum += (P(b, m) - P(a, m)) * (P(c, n) - P(a, n)) - (P(b, n) - P(a, n)) * (P(c, m) - P(a, m))
      }
      if (sum * sd * (isFront ? 1 : -1) < 0) for (const i of tris) [list[i + 1], list[i + 2]] = [list[i + 2], list[i + 1]]
    }
  }
  orient(main)
  orient(mid)

  // normallar: bir joydagi nuqtalar (old/orqa yuza chegarasi) birgalikda silliqlanadi
  const key = new Map()
  const id = Array.from({ length: pos.length / 3 }, (_, i) => {
    const k = [0, 1, 2].map((a) => Math.round(pos[i * 3 + a] * 20000)).join()
    if (!key.has(k)) key.set(k, i)
    return key.get(k)
  })
  const acc = new Float32Array(pos.length)
  const [A, C, D] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (const list of [main, mid])
    for (let i = 0; i < list.length; i += 3) {
      const t = [list[i], list[i + 1], list[i + 2]]
      A.fromArray(pos, t[0] * 3)
      C.fromArray(pos, t[1] * 3).sub(A)
      D.fromArray(pos, t[2] * 3).sub(A)
      C.cross(D)
      for (const v of t) for (let k = 0; k < 3; k++) acc[id[v] * 3 + k] += C.getComponent(k)
    }
  const nor = new Float32Array(pos.length)
  for (let i = 0; i < id.length; i++) A.fromArray(acc, id[i] * 3).normalize().toArray(nor, i * 3)

  const attrs = {
    position: new THREE.Float32BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3),
    uv: new THREE.Float32BufferAttribute(uv, 2), color: new THREE.Float32BufferAttribute(col, 3),
  }
  const geo = (list) => {
    const g = new THREE.BufferGeometry()
    for (const k in attrs) g.setAttribute(k, attrs[k])
    g.setIndex(list)
    return g
  }

  // Kant va tikuv yo'llari (yuza ustida)
  const S = (b, x, lift) => new THREE.Vector3(...at(row(b), x, true, lift))
  const span = (a, b, step = 0.012) => {
    const n = Math.max(1, Math.ceil(Math.abs(b - a) / step))
    return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n)
  }
  const pipes = []
  const threads = []
  if (ins) {
    const open = [ins[0] <= b0, ins[1] >= b1]
    const lo = ins[0] + (open[0] ? r * 0.6 : 0.006)
    const hi = ins[1] - (open[1] ? r * 0.6 : 0.006)
    const I = (b) => row(b).i
    const left = span(lo, hi).map((b) => S(b, -I(b), 0.0015))
    const right = span(hi, lo).map((b) => S(b, I(b), 0.0015))
    const cap = (b, dir) => span(-I(b) + 0.006, I(b) - 0.006).map((x) => S(b, x * dir, 0.0015))
    if (open[0] && open[1]) pipes.push(left, right)
    else if (open[0]) pipes.push([...left, ...cap(ins[1], 1), ...right])
    else if (open[1]) pipes.push([...right, ...cap(ins[0], -1), ...left])
    else pipes.push([...left, ...cap(ins[1], 1), ...right, ...cap(ins[0], -1), left[0].clone()])
    for (const k of [-1, 1]) {
      threads.push(span(lo, hi).map((b) => S(b, k * (I(b) + 0.0075), 0.0004)))
      for (const c of chan) for (const e of [-0.004, 0.004]) threads.push(span(lo, hi).map((b) => S(b, k * (c * I(b) + e), 0.0004)))
    }
    for (const h of hs) for (const e of [-0.004, 0.004]) threads.push(span(-I(h) + 0.006, I(h) - 0.006).map((x) => S(h + e, x, 0.0004)))
  }
  for (const h of fs) for (const e of [-0.004, 0.004]) threads.push(span(-W(h) * 0.9, W(h) * 0.9).map((x) => S(h + e, x, 0.0004)))
  for (const s of vs) for (const e of [-0.004, 0.004]) threads.push(span(s[0], s[1]).map((b) => S(b, e, 0.0004)))

  return { main: geo(main), insert: mid.length ? geo(mid) : null, pipes: pipes.map(tube), threads, cx: o.cx ?? 0 }
}

function tube(pts) {
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
  return new THREE.TubeGeometry(c, Math.ceil(c.getLength() / 0.007), 0.0026, 7)
}

// Tikuv iplari: [joy, yo'nalish]
const STEP = 0.0068
function stitches(paths) {
  const out = []
  for (const pts of paths) {
    const c = new THREE.CatmullRomCurve3(pts)
    const n = Math.floor(c.getLength() / STEP)
    c.arcLengthDivisions = Math.max(60, pts.length * 4)
    c.updateArcLengths()
    for (let i = 0; i < n; i++) out.push([c.getPointAt((i + 0.5) / n), c.getTangentAt((i + 0.5) / n)])
  }
  return out
}

const near = (b, k = 0.05) => (x) => 1 - 0.6 * Math.exp(-Math.max(0, x - b) / k) // ikki yostiq tutashgan burchak soyasi
const nearHi = (b, k = 0.05) => (x) => 1 - 0.6 * Math.exp(-Math.max(0, b - x) / k)

// Old suyanchiqning orqa yuzasi (cho'ntak ham shunga yopishadi)
const BACK = [[0.78, 0.21], [0.9, 0.238], [1.0, 0.246], [1.1, 0.262], [1.2, 0.279], [1.28, 0.274], [1.34, 0.248], [1.42, 0.215], [1.5, 0.19], [1.556, 0.172]]

const FRONT = {
  cx: 0.403,
  pads: [
    { // suyanchiq + bosh tayanch (yaxlit)
      axis: 'y', b: [0.78, 1.556], r: 0.05, chan: [0.36], hs: [1.13], fs: [1.312], vs: [[1.33, 1.5]], ins: [0.78, 1.268], ao: near(0.85),
      W: [[0.78, 0.232], [0.9, 0.255], [1.0, 0.264], [1.1, 0.266], [1.19, 0.258], [1.25, 0.226], [1.3, 0.182], [1.35, 0.152], [1.42, 0.142], [1.5, 0.136], [1.556, 0.13]],
      F: [[0.78, 0.03], [0.9, 0.066], [1.0, 0.09], [1.1, 0.11], [1.2, 0.123], [1.27, 0.121], [1.34, 0.096], [1.42, 0.086], [1.5, 0.092], [1.556, 0.106]],
      B: BACK,
      bol: [[0.78, 0.03], [0.93, 0.056], [1.05, 0.048], [1.18, 0.022], [1.27, 0.004], [1.32, 0]],
      wi: [[0.78, 0.146], [0.95, 0.146], [1.05, 0.156], [1.15, 0.178], [1.2, 0.178], [1.268, 0.128], [1.33, 0.1], [1.556, 0.08]],
    },
    { // o'tirg'ich
      axis: 'z', b: [-0.516, 0.1], r: 0.05, chan: [0.36], hs: [-0.27], ins: [-0.445, 0.1], ao: nearHi(0.03),
      W: [[-0.516, 0.25], [-0.42, 0.267], [-0.1, 0.273], [0.1, 0.262]],
      F: [[-0.516, 0.852], [-0.45, 0.866], [-0.35, 0.868], [-0.2, 0.856], [-0.05, 0.838], [0.1, 0.83]],
      B: 0.7,
      bol: [[-0.516, 0], [-0.4, 0.018], [-0.2, 0.03], [0, 0.026], [0.1, 0.02]],
      wi: [[-0.516, 0.138], [-0.4, 0.142], [-0.2, 0.15], [0.1, 0.146]],
    },
    { // suyanchiq orqasidagi cho'ntak
      axis: 'y', sd: 1, b: [0.88, 1.17], r: 0.014, p: 9, puff: 0.003, fs: [1.146], W: [[0.88, 0.17], [1.17, 0.196]],
      F: BACK.map(([b, z]) => [b, z + 0.007]), B: BACK.map(([b, z]) => [b, z - 0.03]),
    },
  ],
}

const REAR_F = [[0.7, 0.935], [0.8, 0.962], [0.9, 0.996], [1.0, 1.037], [1.1, 1.077], [1.2, 1.11], [1.3, 1.134]]
const REAR_B = [[0.7, 1.045], [0.85, 1.09], [1.0, 1.14], [1.1, 1.18], [1.2, 1.232], [1.3, 1.28]]
const REAR = {
  cx: 0.427,
  pads: [
    {
      axis: 'y', b: [0.7, 1.305], r: 0.035, chan: [0.36], hs: [1.12], ins: [0.7, 1.245], ao: near(0.79),
      W: 0.309, F: REAR_F, B: REAR_B,
      bol: [[0.7, 0.012], [0.9, 0.028], [1.05, 0.024], [1.2, 0.008], [1.3, 0]],
      wi: [[0.7, 0.158], [0.92, 0.158], [1.03, 0.172], [1.12, 0.196], [1.18, 0.196], [1.245, 0.15], [1.3, 0.13]],
    },
    {
      axis: 'z', b: [0.441, 1.02], r: 0.045, chan: [0.36], hs: [0.68], ins: [0.505, 1.02], ao: nearHi(0.95),
      W: [[0.441, 0.312], [0.6, 0.32], [1.0, 0.316]],
      F: [[0.441, 0.775], [0.52, 0.786], [0.65, 0.778], [0.8, 0.766], [1.02, 0.752]], B: 0.6,
      bol: [[0.441, 0], [0.6, 0.012], [1.0, 0.016]],
      wi: [[0.441, 0.156], [0.6, 0.162], [1.02, 0.158]],
    },
    { axis: 'y', b: [1.33, 1.482], r: 0.04, p: 3, fs: [1.45], W: [[1.33, 0.118], [1.4, 0.126], [1.482, 0.12]], F: [[1.33, 1.142], [1.4, 1.128], [1.482, 1.142]], B: [[1.33, 1.218], [1.4, 1.232], [1.482, 1.222]] },
  ],
}

const MIDDLE = {
  cx: 0,
  pads: [
    { axis: 'y', b: [0.7, 1.3], r: 0.03, fs: [1.19], ao: near(0.8), W: 0.113, F: REAR_F.map(([b, z]) => [b, z - 0.006]), B: REAR_B },
    { axis: 'z', b: [0.462, 1.02], r: 0.04, ao: nearHi(0.95), fs: [0.56], W: 0.111, F: [[0.462, 0.785], [0.56, 0.797], [0.75, 0.789], [1.02, 0.77]], B: 0.6 },
    { axis: 'y', b: [1.325, 1.455], r: 0.035, p: 3, W: 0.108, F: [[1.325, 1.146], [1.4, 1.134], [1.455, 1.146]], B: [[1.325, 1.215], [1.4, 1.226], [1.455, 1.218]] },
  ],
}

let cache
/** O'rindiqlar geometriyasi: [{ x: [markazlar], main, insert, pipe: [geometriya], threads: [joy, yo'nalish] }] — bir marta hisoblanadi */
export function seatGeometries() {
  return (cache ??= [[FRONT, [-1, 1]], [REAR, [-1, 1]], [MIDDLE, [0]]].map(([s, sides]) => {
    const pads = s.pads.map(pillow)
    return {
      x: sides.map((k) => k * s.cx),
      main: pads.map((q) => q.main),
      insert: pads.map((q) => q.insert).filter(Boolean),
      pipe: pads.flatMap((q) => q.pipes),
      threads: stitches(pads.flatMap((q) => q.threads)),
    }
  }))
}
