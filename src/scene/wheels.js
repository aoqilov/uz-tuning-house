import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// ─────────────────────────────────────────────────────────────────────────────
//  Disk modellari va g'ildirak o'lchami (mashinada wheelKit bo'lsa — src/data.js).
//  Disklar kodda yasaladi: o'q bo'ylab +X tashqariga, radiuslar R19 zavod diskiga moslab (metr).
//  Chap tomonda X bo'yicha ko'zgulanadi. Boshqa o'lcham — radial masshtab.
//  Balon — modelning o'z mesh'i: ichki cheti diskka, tashqisi tanlangan diametrga cho'ziladi.
// ─────────────────────────────────────────────────────────────────────────────

const BEAD = 0.257 // dizaynlar shu ichki radiusli balonga chizilgan (boshqa mashinada — wheelKit.fit barobar)
const HALF = 0.124 // ... va shu yarim enli balonga
const TAU = Math.PI * 2
const { lerp } = THREE.MathUtils

/* ── Shakl yasovchilar ── */

function geo(v) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  return g
}

// Uchburchaklar tashqariga qarasin (ishorali hajm bo'yicha)
function outward(v) {
  let vol = 0
  for (let i = 0; i < v.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = v.slice(i, i + 9)
    vol += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)
  }
  if (vol < 0) for (let i = 0; i < v.length; i += 9) for (let k = 0; k < 3; k++) [v[i + 3 + k], v[i + 6 + k]] = [v[i + 6 + k], v[i + 3 + k]]
  return v
}

/**
 * Bitta kegay: r0 → r1 bo'ylab cho'zilgan qirrali kesim. s — 0 (gupchak) … 1 (chet).
 * ang(s) — burchak siljishi (egri kegay), off(s) — yonga siljish (juft kegay), w(s, r) — yarim eni,
 * f(s) — old yuza x'i, t — qalinlik, bev — faska, groove — o'rtadagi ariqcha chuqurligi, div — endagi bo'laklar.
 */
function spoke(a0, { r0 = 0.05, r1 = 0.251, n = 14, ang = () => 0, off = () => 0, w, f, t = 0.028, bev = 0.004, groove = 0, div = 1 }) {
  const rings = []
  for (let i = 0; i <= n; i++) {
    const s = i / n
    const r = lerp(r0, r1, s)
    const hw = w(s, r)
    const x = f(s)
    const b = Math.min(bev, hw * 0.45)
    const top = hw - b
    const g = groove * Math.min(1, s * 5, (1 - s) * 5)
    const front = groove
      ? [[-top, x], [-top * 0.5, x], [-top * 0.36, x - g], [top * 0.36, x - g], [top * 0.5, x], [top, x]]
      : Array.from({ length: div + 1 }, (_, k) => [lerp(-top, top, k / div), x])
    const back = Array.from({ length: div + 1 }, (_, k) => [lerp(hw * 0.86, -hw * 0.86, k / div), x - t])
    rings.push(
      [[-hw, x - b], ...front, [hw, x - b], ...back].map(([u, px]) => {
        const a = a0 + ang(s) + (u + off(s)) / r
        return [px, r * Math.cos(a), r * Math.sin(a)]
      }),
    )
  }
  const v = []
  for (let i = 0; i < n; i++)
    for (let k = 0; k < rings[i].length; k++) {
      const k1 = (k + 1) % rings[i].length
      const [a, b, c, d] = [rings[i][k], rings[i][k1], rings[i + 1][k1], rings[i + 1][k]]
      v.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
  return geo(outward(v))
}
const around = (n, fn, a0 = 0) => Array.from({ length: n }, (_, i) => fn(a0 + (i / n) * TAU, i)).flat()

// Aylanma jism: [r, x] nuqtalar
const lathe = (pts, seg = 72) =>
  new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), seg).rotateZ(-Math.PI / 2)

const bolt = (r, a, x, size, h, sides = 6) =>
  new THREE.CylinderGeometry(size * 0.9, size, h, sides).rotateZ(-Math.PI / 2).translate(x, r * Math.cos(a), r * Math.sin(a))

// Gupchak; F — old yuzasi
const hub = (F, R = 0.066) => lathe([[R + 0.008, F - 0.05], [R + 0.004, F - 0.006], [R, F], [0.037, F], [0.036, F + 0.004], [0.0001, F + 0.004]], 48)
const nuts = (F, n = 5) => around(n, (a) => bolt(0.052, a, F + 0.002, 0.0085, 0.012), 0.3)

const LIP = [[0.2575, 0.097], [0.2665, 0.1035], [0.267, 0.11], [0.264, 0.1135], [0.259, 0.1135], [0.2545, 0.108], [0.25, 0.098]]
const BARREL = [[0.25, 0.098], [0.243, 0.07], [0.236, 0.03], [0.236, -0.09], [0.256, -0.108], [0.267, -0.116]]
// Chuqur lab: yaltiroq silindr ichkariga ketadi
const DISH_LIP = [...LIP, [0.2465, 0.092], [0.243, 0.05]]
const DISH_BARREL = [[0.243, 0.05], [0.236, 0.03], ...BARREL.slice(3)]

/* ── Modellar: F — gupchak old yuzasi, face — kegaylar (disk rangi), dark — to'q detallar ── */

const curve = (h, e, p = 1.6) => (s) => lerp(h, e, s ** p) // botiq (concave) yuza
const DESIGNS = {
  sport5: () => ({
    F: 0.078,
    face: around(5, (a) => spoke(a, { r0: 0.045, w: (s) => lerp(0.036, 0.026, Math.min(1, s * 1.4)) + 0.012 * Math.max(0, s - 0.8) * 5, f: curve(0.078, 0.102), t: 0.032, bev: 0.006, groove: 0.007 })),
  }),
  double: () => ({
    F: 0.08,
    face: around(5, (a) => [-1, 1].map((d) => spoke(a, { r0: 0.045, off: (s) => d * lerp(0.017, 0.034, s), w: (s) => lerp(0.0125, 0.0105, s) + 0.006 * Math.max(0, s - 0.85) * 6, f: curve(0.08, 0.102), bev: 0.0035 }))),
  }),
  mesh: () => ({
    F: 0.084,
    face: around(12, (a) => [-1, 1].map((d) => spoke(a, { ang: (s) => d * 0.4 * s, w: (s) => lerp(0.0068, 0.0058, s), f: curve(0.084 - (d > 0 ? 0.0008 : 0), 0.1 - (d > 0 ? 0.0008 : 0)), t: 0.022, bev: 0.0025 }))),
    dark: around(24, (a) => bolt(0.2555, a, 0.111, 0.0032, 0.007, 8)),
  }),
  multi: () => ({
    F: 0.08,
    face: around(20, (a) => spoke(a, { w: (s) => lerp(0.0062, 0.0054, s) + 0.005 * Math.max(0, s - 0.85) * 6, f: curve(0.08, 0.103, 2), t: 0.026, bev: 0.0022 })),
  }),
  turbine: () => ({
    F: 0.084,
    face: around(11, (a) => spoke(a, { n: 20, ang: (s) => 0.62 * s ** 1.25, w: (s) => lerp(0.0095, 0.021, s), f: curve(0.084, 0.102), t: 0.024, bev: 0.004 })),
  }),
  six: () => ({
    F: 0.086,
    face: around(6, (a) => spoke(a, { r0: 0.04, w: (s) => 0.0225 - 0.005 * Math.sin(s * Math.PI) + 0.01 * Math.max(0, s - 0.85) * 6, f: curve(0.086, 0.1, 1), t: 0.036, bev: 0.007 })),
  }),
  dish: () => ({
    F: 0.062, lip: DISH_LIP, barrel: DISH_BARREL, polished: true,
    face: around(5, (a) => spoke(a, { r0: 0.045, r1: 0.2435, w: (s) => lerp(0.034, 0.027, s), f: () => 0.062, t: 0.02, bev: 0.005, groove: 0.005 })),
    dark: around(30, (a) => bolt(0.2475, a, 0.0965, 0.0026, 0.006, 8)),
  }),
  aero: () => ({
    F: 0.098,
    face: [
      ...around(7, (a) => spoke(a, { r0: 0.05, n: 16, ang: (s) => 0.22 * s, w: (s, r) => r * (Math.PI / 7) - lerp(0.002, 0.011, s), f: curve(0.096, 0.106, 1), t: 0.02, bev: 0.004, div: 12 })),
    ],
  }),
  offroad: () => {
    const shape = new THREE.Shape().absarc(0, 0, 0.243, 0, TAU)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      shape.holes.push(new THREE.Path().absarc(0.165 * Math.cos(a), 0.165 * Math.sin(a), 0.04, 0, TAU, true))
    }
    const plate = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3, curveSegments: 40 })
    plate.deleteAttribute('uv')
    plate.deleteAttribute('normal')
    return {
      F: 0.088, crease: 0.2, // tekis yuza teshik faskasi bilan qo'shilib to'lqinlanmasin
      face: [plate.rotateY(Math.PI / 2).translate(0.06, 0, 0), lathe([[0.236, 0.08], [0.236, 0.112], [0.24, 0.117], [0.262, 0.117], [0.2665, 0.112], [0.2665, 0.1]])],
      dark: around(16, (a) => bolt(0.2505, a, 0.1185, 0.006, 0.009)),
    }
  },
  // Y-kegay: bitta oyoq ikkiga ajraladi
  ysplit: () => {
    const x = (r) => lerp(0.08, 0.103, Math.max(0, (r - 0.05) / 0.2) ** 1.5)
    const arm = (r0, r1) => ({ r0, r1, f: (s) => x(lerp(r0, r1, s)), t: 0.026, bev: 0.004 })
    return {
      F: 0.08,
      face: around(7, (a) => [
        spoke(a, { ...arm(0.045, 0.165), w: (s) => lerp(0.0185, 0.0165, s) }),
        ...[-1, 1].map((d) => spoke(a, { ...arm(0.14, 0.251), off: (s) => d * lerp(0.007, 0.047, s), w: (s) => lerp(0.0095, 0.0085, s) + 0.005 * Math.max(0, s - 0.8) * 5 })),
      ]),
    }
  },
  // V-kegay: juftlar gupchakda birga, chetda ochilgan
  vee: () => ({
    F: 0.08,
    face: around(5, (a) => [-1, 1].map((d) => spoke(a, { r0: 0.045, ang: (s) => d * 0.36 * s, w: (s) => lerp(0.0165, 0.0115, s), f: curve(0.08, 0.103), t: 0.028, bev: 0.0045 }))),
  }),
  // Kama: keng va ingichka egri tig' almashib keladi
  blade: () => ({
    F: 0.082,
    face: around(5, (a) => [
      spoke(a, { n: 20, r0: 0.045, ang: (s) => 0.42 * s ** 1.4, w: (s) => lerp(0.017, 0.031, s), f: curve(0.082, 0.104), t: 0.03, bev: 0.006 }),
      spoke(a + TAU / 10 + 0.03, { n: 20, r0: 0.045, ang: (s) => 0.42 * s ** 1.4, w: (s) => lerp(0.0075, 0.0095, s), f: curve(0.078, 0.099), t: 0.022, bev: 0.003 }),
    ]),
  }),
  // Chuqur lab ichida to'r
  deepmesh: () => ({
    F: 0.064, lip: DISH_LIP, barrel: DISH_BARREL, polished: true,
    face: around(10, (a) => [-1, 1].map((d) => spoke(a, { r1: 0.2435, ang: (s) => d * 0.46 * s, w: (s) => lerp(0.0078, 0.0066, s), f: () => 0.064 - (d > 0 ? 0.0008 : 0), t: 0.02, bev: 0.0028 }))),
    dark: around(40, (a) => bolt(0.2475, a, 0.0965, 0.0026, 0.006, 8)),
  }),
  // Klassik: qalin likopcha, atrofida cho'ziq darchalar, yaltiroq lab
  classic: () => {
    const shape = new THREE.Shape().absarc(0, 0, 0.2435, 0, TAU)
    for (let i = 0; i < 10; i++) {
      const pts = Array.from({ length: 28 }, (_, k) => {
        const t = (k / 28) * TAU
        const r = 0.176 + 0.045 * Math.cos(t)
        const a = (i / 10) * TAU + (Math.sin(t) * lerp(0.022, 0.039, (r - 0.131) / 0.09)) / r
        return new THREE.Vector2(r * Math.cos(a), r * Math.sin(a))
      })
      shape.holes.push(new THREE.Path(pts.reverse()))
    }
    const plate = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 3, curveSegments: 48 })
    plate.deleteAttribute('uv')
    plate.deleteAttribute('normal')
    return { F: 0.078, crease: 0.2, lip: DISH_LIP, barrel: DISH_BARREL, polished: true, face: [plate.rotateY(Math.PI / 2).translate(0.05, 0, 0)] }
  },
  // faqat tugmadagi rasm uchun: sahnada zavod disklarining o'z mesh'i turadi
  stock: () => ({
    F: 0.084,
    face: around(9, (a) => spoke(a, { ang: (s) => 0.35 * s, w: (s) => lerp(0.008, 0.03, s), f: curve(0.084, 0.105), bev: 0.003 })),
  }),
}

const bare = (g) => {
  const o = g.index ? g.toNonIndexed() : g
  for (const k of Object.keys(o.attributes)) if (k !== 'position') o.deleteAttribute(k)
  return o
}
// toCreasedNormals 0.01 birlikdan yaqin nuqtalarni bitta deb oladi — metrda bu 1 sm, mayda faskalar qo'shilib ketadi.
// Shuning uchun normallar 100 barobar kattalashtirilgan shaklda hisoblanadi.
const join = (list, crease = 0.55) =>
  toCreasedNormals(mergeGeometries(list.map(bare)).scale(100, 100, 100), crease).scale(0.01, 0.01, 0.01)

const cache = {}
function design(id) {
  if (cache[id]) return cache[id]
  const d = DESIGNS[id]()
  const lip = lathe(d.lip ?? LIP, 96)
  return (cache[id] = {
    F: d.F,
    face: join([...d.face, hub(d.F), ...(d.polished ? [] : [lip])], d.crease),
    lip: d.polished ? join([lip]) : null,
    barrel: join([lathe(d.barrel ?? BARREL)]),
    dark: join([...nuts(d.F), ...(d.dark ?? [])]),
  })
}

/* ── Sahnadagi g'ildiraklar ── */

/** wheels — guruhlar (markazi g'ildirak o'qida), kit — mashinaning wheelKit'i (tire/brake/badge — material yoki mesh nomlari). setModel(id) — disk modeli, resize(dyuym, radius) — o'lcham (har kadrda chaqirsa bo'ladi) */
export function createWheels(wheels, rimMat, kit) {
  const mats = {
    face: rimMat,
    lip: new THREE.MeshStandardMaterial({ color: '#e9ecef', metalness: 1, roughness: 0.12, side: THREE.DoubleSide }),
    barrel: new THREE.MeshStandardMaterial({ color: '#24272b', metalness: 0.8, roughness: 0.42, side: THREE.DoubleSide }),
    dark: new THREE.MeshStandardMaterial({ color: '#3a3e44', metalness: 1, roughness: 0.3 }),
  }
  const is = (m, names) => names.some((n) => [m.name, m.userData.orig.material.name].some((q) => (n instanceof RegExp ? n.test(q) : n === q)))
  const fit = kit.fit ?? 1
  const list = wheels.map((w) => {
    const c = w.o.position.clone()
    const by = (fn) => w.o.children.filter(fn)
    const tire = by((m) => is(m, kit.mesh.tire))[0]
    const set = new THREE.Group()
    set.visible = false
    const parts = Object.fromEntries(
      Object.entries(mats).map(([k, m]) => {
        const mesh = new THREE.Mesh(new THREE.BufferGeometry(), m)
        mesh.name = `rim_${k}`
        mesh.userData.orig = { material: m, x: 0, y: 0, rotX: 0 }
        mesh.castShadow = mesh.receiveShadow = true
        set.add(mesh)
        return [k, mesh]
      }),
    )
    // balon nuqtalari: [indeks, radius, cos, sin] — faqat shu g'ildirakniki (atributlar to'rttasiga umumiy edi)
    const pos = (tire.geometry.attributes.position = tire.geometry.attributes.position.clone())
    const pts = [...(tire.geometry.index ? new Set(tire.geometry.index.array) : Array(pos.count).keys())].map((i) => {
      const y = pos.getY(i) - c.y
      const z = pos.getZ(i) - c.z
      const r = Math.hypot(y, z)
      return [i, r, y / r, z / r]
    })
    const side = Math.sign(c.x)
    const badge = by((m) => is(m, kit.mesh.badge))
    const xs = (ms) => ms.flatMap((m) => {
      const a = m.geometry.attributes.position
      return Array.from(m.geometry.index?.array ?? Array(a.count).keys(), (i) => (a.getX(i) - c.x) * side)
    })
    const out = {
      w, c, pos, pts, set, parts, side, badge,
      stock: by((m) => m !== tire && m !== set && !badge.includes(m) && !is(m, kit.mesh.brake)),
      brakes: by((m) => is(m, kit.mesh.brake)),
      r0: pts.reduce((s, p) => Math.min(s, p[1]), 9), // balonning zavod radiuslari: ichki, tashqi
      R0: pts.reduce((s, p) => Math.max(s, p[1]), 0),
      wide: xs([tire]).reduce((s, x) => Math.max(s, x), 0) / HALF, // keng balonda disk ham chuqurroq
      badgeX: xs(badge).reduce((s, x) => Math.min(s, x), 9),
    }
    w.o.add(set)
    return out
  })
  const R0 = list[0].R0
  let last = ''
  let own = false

  const api = {
    R0,
    k: 1, // disk o'lchami zavodnikiga nisbatan (yuklangan disklar ham shunga masshtablanadi)
    // id: RIM_MODELS kaliti yoki 'none' — zavod diski ham, bizniki ham yashiriladi (yuklangan disk turibdi)
    setModel(id) {
      own = id !== 'stock' && id !== 'none'
      const moved = id !== 'stock'
      const d = own && design(id)
      for (const l of list) {
        l.set.visible = own
        for (const m of l.stock) m.visible = !moved
        if (own) for (const k in l.parts) (l.parts[k].visible = !!d[k]) && (l.parts[k].geometry = d[k])
        // tormoz kegaylarga tegmasin; belgi yangi gupchak qopqog'iga o'tadi
        for (const m of l.brakes) m.position.x = -l.c.x - (moved ? l.side * 0.026 : 0)
        for (const m of l.badge) m.visible = id !== 'none'
        for (const m of l.badge) m.position.x = -l.c.x + (own ? l.side * (d.F * l.wide + 0.0051 - l.badgeX) : 0)
      }
    },
    // inch, grow — zavod diametriga nisbatan: disk (dyuym) va balon (koeffitsiyent)
    resize(inch, grow) {
      const key = `${inch.toFixed(4)}|${grow.toFixed(5)}|${own}`
      if (key === last) return
      last = key
      const k = (api.k = inch / kit.stock.inch)
      const radial = (m, c, s) => {
        m.scale.set(1, s, s)
        m.position.y = -c.y * s
        m.position.z = -c.z * s
      }
      for (const l of list) {
        const R = l.R0 * grow
        const bead = (own ? BEAD * fit : l.r0) * k
        l.set.scale.set(l.side * l.wide, k * fit, k * fit)
        for (const m of [...l.stock, ...l.badge]) radial(m, l.c, k)
        for (const m of l.brakes) radial(m, l.c, Math.min(1, k)) // kichik diskka katta tormoz sig'maydi
        for (const [i, r, cos, sin] of l.pts) {
          const q = bead + ((r - l.r0) / (l.R0 - l.r0)) * (R - bead)
          l.pos.setY(i, l.c.y + q * cos)
          l.pos.setZ(i, l.c.z + q * sin)
        }
        l.pos.needsUpdate = true
        l.w.o.position.y = R // g'ildirak doim yerga tegib turadi
      }
    },
  }
  return api
}

/* ── Tugmadagi rasm: disk old tomondan (o'sha 3D shakldan 2D chiziladi) ── */

const thumbs = {}
export function rimThumb(id, size = 112) {
  if (thumbs[id]) return thumbs[id]
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  const H = size / 2
  const k = (H - 2) / 0.325
  const disc = (r, fill) => {
    g.fillStyle = fill
    g.beginPath()
    g.arc(H, H, r * k, 0, TAU)
    g.fill()
  }
  disc(0.325, '#17191c')
  disc(0.262, '#33383d')
  disc(0.24, '#0b0c0e')
  const d = design(id)
  const L = new THREE.Vector3(0.62, 0.62, -0.48)
  const tris = []
  for (const [part, tone] of [['face', 205], ['lip', 235], ['dark', 60]]) {
    const p = d[part]?.attributes.position
    const n = d[part]?.attributes.normal
    for (let i = 0; p && i < p.count; i += 3) {
      const nx = (n.getX(i) + n.getX(i + 1) + n.getX(i + 2)) / 3
      if (nx < 0.05) continue
      const light = nx * L.x + n.getY(i) * L.y + n.getZ(i) * L.z
      const v = Math.round(tone * Math.min(1.2, Math.max(0.22, 0.3 + light)))
      tris.push([p.getX(i) + p.getX(i + 1) + p.getX(i + 2), `rgb(${v},${v},${Math.min(255, v + 6)})`, [0, 1, 2].map((j) => [H - p.getZ(i + j) * k, H - p.getY(i + j) * k])])
    }
  }
  tris.sort((a, b) => a[0] - b[0])
  g.lineWidth = 0.6
  for (const [, col, [a, b, e]] of tris) {
    g.fillStyle = g.strokeStyle = col
    g.beginPath()
    g.moveTo(...a)
    g.lineTo(...b)
    g.lineTo(...e)
    g.closePath()
    g.fill()
    g.stroke()
  }
  return (thumbs[id] = c.toDataURL())
}
