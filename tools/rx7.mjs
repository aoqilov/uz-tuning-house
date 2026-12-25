// Mazda RX-7 (FD) modelini saytga tayyorlash:  npm run rx7
// Asl modelda materiallar "Material.001" kabi nomlangan va bitta material bir nechta vazifada ishlatilgan.
// Bu yerda bo'laklar joyi va o'lchamiga qarab nomlanadi. Yashirin faralari (Popup…) alohida nomlanadi:
// chiroq yonganda saytda ko'tariladi (src/scene/popup.js). Salon o'rnida qora oyna; tormoz va disk ichi yasaladi.
import { statSync } from 'node:fs'
import * as THREE from 'three'
import { at, getIO, open, strip } from './model/lib.mjs'
import { addGeometry, splitByRole } from './model/split.mjs'

const OUT = at('models/rx7-fd/rx7-fd-raw.glb')
const LENGTH = 4.285 // zavod uzunligi (1998–2002), m

const MATS = {
  Window: { color: '#040506', metal: 0, rough: 0.03, alpha: 1, plain: true }, // salon yo'q: ichi ko'rinmasin
  WindowTrim: { color: '#0c0d0e', metal: 0, rough: 0.55 },
  Splitter: { color: '#0d0e10', metal: 0.1, rough: 0.5 },
  TailPanel: { color: '#060607', metal: 0, rough: 0.06 },
  LampBlack: { color: '#141619', metal: 0.2, rough: 0.4 },
  TailGlass: { color: '#1a0507', metal: 0, rough: 0.04, alpha: 0.42 },
  TailLamp: { color: '#c4141a', metal: 0, rough: 0.25, plain: true },
  TailTurn: { color: '#b4541a', metal: 0, rough: 0.25, plain: true },
  Turn: { color: '#e07a1a', metal: 0, rough: 0.25, plain: true },
  HeadLED: { color: '#dfe5ea', metal: 0.7, rough: 0.14 },
  Badge: { color: '#c9cdd1', metal: 1, rough: 0.22 },
  Mirror: { color: '#c8ced4', metal: 1, rough: 0.04, plain: true },
  Exhaust: { color: '#a9adb1', metal: 1, rough: 0.28, both: true },
  Underbody: { color: '#08090a', metal: 0, rough: 0.95 },
  Rim: { color: '#d9dcdf', metal: 0.85, rough: 0.3 },
  LugHole: { color: '#0a0a0b', metal: 0, rough: 0.8 },
}

// Kapot va yukxona qopqog'ining choki, yarmi: [z, x]
const TRUNK = [[0.685, 0], [0.69, 0.21], [0.7, 0.33], [0.715, 0.43], [0.735, 0.5], [0.765, 0.55], [0.81, 0.597], [0.87, 0.637], [0.93, 0.665], [1, 0.68], [1.07, 0.684], [1.2, 0.676], [1.5, 0.648], [1.86, 0.607], [1.9, 0.5], [2, 0.5]]
const width = (list, z) => {
  const i = list.findIndex(([q]) => q >= z)
  if (i <= 0) return i ? 0 : list[0][1]
  const [[a, p], [b, q]] = [list[i - 1], list[i]]
  return p + ((z - a) / (b - a)) * (q - p)
}
const panel = ([px, y, z]) => {
  const x = Math.abs(px)
  if (z < -0.5 && y > 0.5 && x < (z < -1.6 ? 0.62 : 0.683)) return 'HoodPaint'
  if (z > 0.685 && y > 0.75 && x < width(TRUNK, z)) return 'TrunkPaint'
  return 'CarPaint'
}

function role({ mat, node, n, c, d }) {
  const [x, y, z] = [Math.abs(c[0]), c[1], c[2]]
  switch (mat) {
    case 'Material.007':
      if (node === 'Object_8') return 'PopupPaint'
      if (z > 1.8 && y > 0.85) return 'WingPaint' // zavod qanoti: boshqa spoyler qo'yilsa yashirish uchun alohida
      return n > 5000 ? panel : 'CarPaint'
    case 'Material.002': return 'PopupGlass'
    case 'Material.006':
      if (node === 'Object_6') return 'PopupBox'
      if (y < 0.4) return 'Splitter'
      return z > 1.8 ? 'LampBlack' : 'WindowTrim'
    case 'Material.009':
      if (node === 'Object_7') return 'HeadLED'
      return x > 0.7 ? 'Mirror' : 'Badge'
    case 'Material.003': return y < 0.6 ? 'LampBlack' : z > 1.9 ? 'TailPanel' : 'Window'
    case 'Material.008': return 'LampGlass'
    case 'Material.016': return 'TailGlass'
    case 'Material.017': return 'TailLamp'
    case 'Material.018': return z < 0 ? 'Turn' : 'TailTurn'
    case 'Material.019': return z < 0 ? 'Turn' : y > 0.8 ? 'TailStop' : 'Reflector'
    case 'Material.001': return z > 1.6 ? 'Exhaust' : null // o'rindiq va panel: qora oyna ortida ko'rinmaydi
    case 'Material': case 'Material.005': return 'Underbody'
    case 'Material.011': return 'Tire'
    case 'Material.014': return 'Rim'
    case 'Material.015': return d[1] > 0.2 ? null : 'LugHole' // kegay ortidagi qora doira o'rniga tormoz ko'rinadi
  }
  throw new Error(`material tanilmadi: ${mat}`)
}

const doc = await open(at('models/rx7-fd/source.glb'))
strip(doc)
const report = await splitByRole(doc, LENGTH, role, MATS)

// Disk ichi (halqa), ventilyatsiyali tormoz diski, gupchak va support
const RING = [[0.234, 0.095], [0.234, -0.12], [0.228, -0.12], [0.228, 0.095], [0.234, 0.095]] // [radius, eni bo'yicha joyi]
for (const [cx, cz] of [[-1, -1.3], [1, -1.3], [-1, 1.14], [1, 1.14]]) {
  const put = (g) => g.rotateZ((-cx * Math.PI) / 2).translate(cx * 0.72, 0.333, cz)
  addGeometry(doc, LENGTH, 'RimBarrel', put(new THREE.LatheGeometry(RING.map(([r, y]) => new THREE.Vector2(r, y)), 64)), { color: '#4a4d52', metal: 0.8, rough: 0.45 })
  addGeometry(doc, LENGTH, 'BrakeDisk', put(new THREE.CylinderGeometry(0.157, 0.157, 0.03, 56)), { color: '#8b8f94', metal: 0.9, rough: 0.36 })
  addGeometry(doc, LENGTH, 'BrakeDisk', put(new THREE.CylinderGeometry(0.076, 0.076, 0.06, 32)), { color: '#8b8f94', metal: 0.9, rough: 0.36 })
  const s = new THREE.Shape().absarc(0, 0, 0.172, -0.42, 0.42, false).absarc(0, 0, 0.106, 0.42, -0.42, true)
  const caliper = new THREE.ExtrudeGeometry(s, { depth: 0.066, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3, curveSegments: 14 })
  // support diskning orqasida (old o'qda) yoki oldida (orqa o'qda) turadi
  caliper.translate(0, 0, -0.033).rotateY(cz < 0 ? -Math.PI / 2 : Math.PI / 2).translate(cx * 0.725, 0.333, cz)
  addGeometry(doc, LENGTH, 'Caliper', caliper, { color: '#74787d', metal: 0.6, rough: 0.4 })
}

await (await getIO()).write(OUT, doc)
console.log(report)
console.log(`${OUT}: ${(statSync(OUT).size / 1e6).toFixed(1)} MB`)
