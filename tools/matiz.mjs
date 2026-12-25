// Matiz (M150) modelini saytga tayyorlash:  npm run matiz
// Asl modelda: mashinadan 2 m pastda zaxira tyuning qismlari yotibdi, "black" va "fail" materiallari panjarada ham, eshik ichida ham,
// tagida ham ishlatilgan, salon qobig'i (panel, shift, pol) bitta bo'lak. Bu yerda ular joyi va o'lchamiga qarab ajratiladi,
// g'ildirak zavod o'lchamiga keltiriladi. Daewoo belgilari o'rniga Chevrolet belgisi va yozuvi yasaladi.
import { statSync } from 'node:fs'
import * as THREE from 'three'
import { at, getIO, open, strip, triangles } from './model/lib.mjs'
import { addGeometry, splitByRole, toSite } from './model/split.mjs'

const OUT = at('models/matiz/matiz-raw.glb')
const LENGTH = 3.497 // zavod uzunligi, m
const TIRE = { r: 0.266, bead: 0.168 } // zavodniki 155/65 R13; modelda disk kattaroq chizilgan (15 dyuymcha)

const MATS = {
  Trim: { color: '#0f1012', metal: 0, rough: 0.55, plain: true },
  Underbody: { color: '#08090a', metal: 0, rough: 0.95, plain: true },
  Metal: { color: '#8d9196', metal: 0.9, rough: 0.42, plain: true },
  Window: { color: '#20242a', metal: 0, rough: 0.05, alpha: 0.35, plain: true },
  Mirror: { color: '#c8ced4', metal: 1, rough: 0.04, plain: true },
  Badge: { color: '#c9cdd1', metal: 1, rough: 0.22, plain: true },
  Chrome: { color: '#c9cdd1', metal: 1, rough: 0.2, plain: true },
  // faralar
  HeadGlass: { color: '#dfe6ec', metal: 0, rough: 0.03, alpha: 0.12, plain: true },
  LampChrome: { color: '#d5dade', metal: 1, rough: 0.16, plain: true },
  LampBlack: { color: '#1b1d20', metal: 0.2, rough: 0.35, plain: true },
  HeadLED: { color: '#dfe5ea', metal: 0.6, rough: 0.14, plain: true },
  Turn: { color: '#e07a1a', metal: 0, rough: 0.25, plain: true },
  TailLamp: { color: '#a01016', metal: 0, rough: 0.25, plain: true },
  TailStop: { color: '#7a0c0e', metal: 0, rough: 0.3, plain: true },
  // salon: asl rangi deyarli qora, ustidan bo'yash uchun ochroq
  Seat: { color: '#3f4044', metal: 0, rough: 0.78, plain: true },
  Dash: { color: '#3a3b3f', metal: 0, rough: 0.75, plain: true },
  Console: { color: '#2b2c2f', metal: 0, rough: 0.6, plain: true },
  DashTrim: { color: '#151618', metal: 0, rough: 0.5, plain: true },
  DoorPanel: { color: '#3a3b3f', metal: 0, rough: 0.78, plain: true },
  Headliner: { color: '#8d8c88', metal: 0, rough: 0.92, plain: true },
  Floor: { color: '#1c1d1f', metal: 0, rough: 0.95, plain: true },
  Cabin: { color: '#323337', metal: 0, rough: 0.85, plain: true },
  Steering: { color: '#1f2022', metal: 0, rough: 0.55, plain: true },
  SteeringHub: { color: '#1f2022', metal: 0, rough: 0.62, plain: true },
  Buckle: { color: '#a01016', metal: 0, rough: 0.5, plain: true },
  // g'ildirak
  Tire: { color: '#121314', metal: 0, rough: 0.88 },
  Rim: { color: '#b9bdc2', metal: 0.85, rough: 0.32, plain: true },
  Caliper: { color: '#5d6166', metal: 0.6, rough: 0.5, plain: true },
}

// kuzov bilan yaxlit tom: ustidagi ikki qora tasma orasidan ajratiladi
const roof = ([x, y, z]) => (y > 1.3 && Math.abs(x) < 0.5 && z > -0.32 && z < 1.22 ? 'RoofPaint' : 'CarPaint')
// salon qobig'i: panel, shift, pol va ustunlar bitta bo'lak
const cabin = ([, y, z]) => {
  if (y > 1.3) return 'Headliner'
  if (z < -0.4 && y > 0.52 && y < 1.02) return 'Dash'
  return y < 0.5 ? 'Floor' : 'Cabin'
}

function role({ mat, node, n, c, d }) {
  const [x, y, z] = [Math.abs(c[0]), c[1], c[2]]
  const door = node.startsWith('door')
  if (mat.startsWith('Brake_disck')) return 'BrakeDisk'
  if (mat.startsWith('brake_disc')) return 'Caliper'
  switch (mat) {
    case 'wheelrim': return n === 702 ? null : 'Rim' // 702 — Daewoo belgisi
    case 'tire': return 'Tire'
    case 'Car_Paint': return node.startsWith('hood') ? 'HoodPaint' : node.startsWith('trunk') ? 'TrunkPaint' : n > 5000 ? roof : 'CarPaint'
    case 'Car_windshield_glass': return node.startsWith('lights') ? 'HeadGlass' : 'Window'
    case 'mirrors': return 'Mirror'
    case 'Car_antichrome':
      if (z < 0 || (c[0] > 0.3 && y < 0.975)) return null // kapotdagi belgi va "DAEWOO" yozuvi
      return x > 0.3 && y < 0.975 ? 'Badge' : 'Trim' // "Matiz" yozuvi; orqa tozalagich, tutqich — qora
    case 'material': return 'TailStop' // oyna ostidagi qo'shimcha stop-signal
    case 'material_15': return 'HeadGlass' // nomer chiroqlari
    // chiroqlar
    case 'body': return 'LampChrome'
    case 'chassis.001': return 'HeadLED'
    case 'body.7': return 'LampChrome'
    case 'turn_signals': case 'front_turn_signals': case 'rear_turn_signals': return 'Turn'
    case 'rear_lamp': return 'TailLamp'
    case 'rear_brake_light': return 'TailLamp'
    case 'Material': return 'TailHousing'
    case 'Car_windshield_glass_rearlights': return 'TailGlass'
    case 'rear_light_glass': return n > 100 ? 'TailLens' : 'TailClear' // katta dumaloq (yonadi) va kichigi — orqaga yurish chirog'i
    case 'Chrome':
      if (!node.startsWith('lights')) return 'Chrome'
      return z > -1.45 && z < 0 ? 'HeadLED' : 'LampChrome' // lampa va qaytargichning tubi yonadi
    // salon
    case 'Leather_base': return n === 1326 ? 'Steering' : n === 192 ? 'DashTrim' : 'Seat'
    case 'interior_carbon': return 'Console'
    case 'material_30': case 'material_32': case 'material_36': return 'DashTrim'
    case 'Material.011': return 'Buckle'
    case 'Car_plastic_dark':
      if (n > 2000) return cabin
      if (y > 1.1) return 'Headliner' // tutqichlar, soyabon, ko'zgu
      if (y < 0.5) return 'Floor'
      return z < -0.4 ? 'Dash' : 'Cabin'
    case 'material_35': return node.startsWith('engine') && z < -0.9 ? 'Underbody' : 'Metal' // glushitel va pedallar
    case 'fail': return n === 488 ? null : !door && z > -0.5 ? 'SteeringHub' : 'Trim' // ko'zgu qobig'i, tutqich, oldi oyna osti, tozalagichlar
    case 'black':
      if (node.startsWith('engine') || node.startsWith('hood')) return 'Underbody'
      if (node.startsWith('lights')) return 'LampBlack'
      if (node.startsWith('trunk')) return n > 500 ? 'Cabin' : 'Trim'
      if (door) return x < 0.655 && y < 0.72 && n > 150 ? 'DoorPanel' : 'Trim'
      if (n === 1228) return 'Underbody'
      if (n === 192) return 'LampBlack'
      if (n === 212) return 'Console' // tunnel ustidagi uzun quti
      return z < -1 && y > 0.6 ? 'Underbody' : 'Trim'
  }
  throw new Error(`material tanilmadi: ${mat}`)
}

const doc = await open(at('models/matiz/source.glb'))
strip(doc)
const root = doc.getRoot()
// modelning oldi −Z da; split.mjs esa +Z ni kutadi (boshqa modellardagidek) — 180° buriladi
const scene = root.listScenes()[0]
const turn = doc.createNode('turn').setRotation([0, 1, 0, 0])
for (const c of scene.listChildren()) scene.removeChild(c), turn.addChild(c)
scene.addChild(turn)
// mashinadan pastda yotgan zaxira qismlar: boshqa fara, glushitel, yorliqlar
for (const node of root.listNodes()) {
  if (!node.getMesh()) continue
  const m = node.getWorldMatrix()
  const v = []
  let top = -Infinity
  for (const p of node.getMesh().listPrimitives()) {
    const P = p.getAttribute('POSITION')
    for (let i = 0; i < P.getCount(); i++) P.getElement(i, v), (top = Math.max(top, m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]))
  }
  if (top < -0.8) node.setMesh(null)
}
// G'ildirak: disk va tormoz markazga qarab kichrayadi, balon diskdan tashqi chetigacha cho'ziladi
const world = (node, fn) => {
  const m = node.getWorldMatrix()
  const inv = new THREE.Matrix4().fromArray(m).invert()
  const q = new THREE.Vector3()
  for (const p of node.getMesh().listPrimitives()) {
    const P = p.getAttribute('POSITION')
    for (let i = 0; i < P.getCount(); i++) {
      q.fromArray(P.getElement(i, [])).applyMatrix4(new THREE.Matrix4().fromArray(m))
      if (fn(q)) P.setElement(i, q.applyMatrix4(inv).toArray())
    }
  }
}
for (const side of ['LF', 'RF', 'LB', 'RB']) {
  const list = root.listNodes().filter((n) => n.getMesh() && n.getName().startsWith(`wheel ${side}`))
  const tire = list.find((n) => n.getName().includes('_tire_'))
  const box = new THREE.Box3()
  world(tire, (q) => void box.expandByPoint(q))
  const c = box.getCenter(new THREE.Vector3())
  let r0 = 9, R0 = 0
  world(tire, (q) => void ((r0 = Math.min(r0, Math.hypot(q.y - c.y, q.z - c.z))), (R0 = Math.max(R0, Math.hypot(q.y - c.y, q.z - c.z)))))
  for (const n of list)
    world(n, (q) => {
      const r = Math.hypot(q.y - c.y, q.z - c.z)
      if (r < 1e-6) return false
      const k = (n === tire ? TIRE.bead + ((r - r0) / (R0 - r0)) * (TIRE.r - TIRE.bead) : (r * TIRE.bead) / r0) / r
      q.y = c.y + (q.y - c.y) * k
      q.z = c.z + (q.z - c.z) * k
      return true
    })
}
// yorug'lik o'tkazish effekti (transmission) sahnani ikki marta chizdiradi — oddiy shaffoflik yetadi
for (const m of root.listMaterials()) m.setExtension('KHR_materials_transmission', null)

const report = await splitByRole(doc, LENGTH, role, MATS)

// ── Chevrolet belgilari ──
// Shakl (u, v — belgi tekisligi, w — qalinligi) yuzaga nur bilan tushiriladi: kapot va eshik egriligiga yopishib turadi
const { site } = toSite(doc, LENGTH)
const skin = triangles(doc)
function stick(geo, mat, look, at0, on) {
  const pos = skin.filter((t) => t.mat === on).flatMap(({ v }) => Array.from({ length: v.length / 3 }, (_, i) => site(v.slice(i * 3, i * 3 + 3))).flat())
  const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  const [U, V] = look.map((a) => new THREE.Vector3(...a).normalize())
  const N = U.clone().cross(V)
  const g = geo.index ? geo.toNonIndexed() : geo
  const P = g.attributes.position
  const q = new THREE.Vector3()
  const ray = new THREE.Raycaster()
  for (let i = 0; i < P.count; i++) {
    const w = P.getZ(i)
    q.set(...at0).addScaledVector(U, P.getX(i)).addScaledVector(V, P.getY(i)).addScaledVector(N, 0.08)
    ray.set(q, N.clone().negate())
    const hit = ray.intersectObject(mesh)[0]
    if (!hit) throw new Error(`belgi ${on} yuzasiga tushmadi: ${at0}`)
    P.setXYZ(i, ...hit.point.addScaledVector(N, w))
  }
  g.computeVertexNormals()
  addGeometry(doc, LENGTH, mat, g, BADGE[mat])
}
const BADGE = {
  Badge: { color: '#c9cdd1', metal: 1, rough: 0.22 }, BadgeGold: { color: '#c08a24', metal: 0.85, rough: 0.34 },
  RimBadge: { color: '#c9cdd1', metal: 1, rough: 0.22 }, RimBadgeGold: { color: '#c08a24', metal: 0.85, rough: 0.34 },
}
const solid = (shapes, depth) => new THREE.ExtrudeGeometry(shapes, { depth: depth + 0.001, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.001)
const poly = (pts, k = 1) => new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a * k, b * k)))
// "Kapalak": o'rtasi baland, yonlari past, qirralari o'ngga qiya. half — yarim eni, m; inset — hoshiya eni
function bowtie(half, inset = 0) {
  const i = inset / half
  const [bar, mid] = [0.2 - i, 0.335 - i]
  const x = (at1, y) => at1 + y * 0.55
  const [c, e] = [0.36 - i, 0.89 - i * 1.15]
  const pts = [[x(-e, bar), bar], [x(-c, bar), bar], [x(-c, mid), mid], [x(c, mid), mid], [x(c, bar), bar], [x(e, bar), bar]]
  return poly([...pts, ...pts.map(([a, b]) => [-a, -b])].reverse(), half)
}
function emblem(half, look, at0, on, wheel = '') {
  const t = half * 0.045
  stick(solid(bowtie(half), t), `${wheel}Badge`, look, at0, on)
  stick(solid(bowtie(half, half * 0.055), t * 1.5), `${wheel}BadgeGold`, look, at0, on)
}
emblem(0.06, [[-1, 0, 0], [0, 0.7256, 0.6881]], [0, 0.6616, -1.616], 'HoodPaint')
emblem(0.02, [[1, 0, 0], [0, 1, 0]], [-0.3242, 0.8908, -0.429], 'SteeringHub')
for (const [sx, z] of [[-1, -1.0984], [1, -1.0984], [-1, 1.2514], [1, 1.2513]]) emblem(0.02, [[0, 0, -sx], [0, 1, 0]], [sx * 0.755, 0.2667, z], 'Rim', 'Rim')

// Harflar: W × H katakda, chiziq qalinligi S
const [W, H, S] = [0.0186, 0.0195, 0.0044]
const box = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
const round = (path, x0, y0, x1, y1, r) => path.moveTo(x0 + r, y0).lineTo(x1 - r, y0).quadraticCurveTo(x1, y0, x1, y0 + r).lineTo(x1, y1 - r).quadraticCurveTo(x1, y1, x1 - r, y1).lineTo(x0 + r, y1).quadraticCurveTo(x0, y1, x0, y1 - r).lineTo(x0, y0 + r).quadraticCurveTo(x0, y0, x0 + r, y0)
const ring = (y0, y1, r) => {
  const s = round(new THREE.Shape(), 0, y0, W, y1, r)
  s.holes.push(round(new THREE.Path(), S, y0 + S, W - S, y1 - S, r * 0.45))
  return s
}
const C = new THREE.Shape().moveTo(W, 0).lineTo(W, S).lineTo(S * 1.5, S).quadraticCurveTo(S, S, S, S * 1.5).lineTo(S, H - S * 1.5).quadraticCurveTo(S, H - S, S * 1.5, H - S).lineTo(W, H - S)
  .lineTo(W, H).lineTo(S * 1.4, H).quadraticCurveTo(0, H, 0, H - S * 1.4).lineTo(0, S * 1.4).quadraticCurveTo(0, 0, S * 1.4, 0).lineTo(W, 0)
const LETTERS = {
  C: [C],
  H: [box(0, 0, S, H), box(W - S, 0, W, H), box(S, (H - S) / 2, W - S, (H + S) / 2)],
  E: [box(0, 0, S, H), box(S, 0, W, S), box(S, H - S, W, H), box(S, (H - S) / 2, W * 0.92, (H + S) / 2)],
  V: [poly([[0, H], [W / 2 - S * 0.55, 0], [W / 2 + S * 0.55, 0], [W, H], [W - S * 1.15, H], [W / 2, S * 1.3], [S * 1.15, H]])],
  R: [ring(H * 0.36, H, S), box(0, 0, S, H * 0.5), poly([[W * 0.42, H * 0.4], [W - S * 1.3, 0], [W, 0], [W * 0.42 + S * 1.5, H * 0.4]])],
  O: [ring(0, H, S * 1.4)],
  L: [box(0, 0, S, H), box(S, 0, W, S)],
  T: [box(0, H - S, W, H), box((W - S) / 2, 0, (W + S) / 2, H - S)],
}
const PITCH = 0.0228
;[...'CHEVROLET'].forEach((ch, i) => {
  // yozuv chizig'i eskisinikidek: tashqariga qarab 1.9° pasayadi
  const at0 = [0.3 + i * PITCH, 0.9312 - i * PITCH * 0.033, 1.64]
  for (const s of LETTERS[ch]) stick(solid(s, 0.0022), 'Badge', [[1, -0.033, 0], [0, 0.9, -0.42]], at0, 'TrunkPaint')
})
await (await getIO()).write(OUT, doc)
console.log(report)
console.log(`${OUT}: ${(statSync(OUT).size / 1e6).toFixed(1)} MB`)
