// Nissan Skyline GT-R (R34) modelini saytga tayyorlash:  npm run skyline
// Asl modelda materiallar "Material.001" kabi nomlangan va bitta material bir nechta vazifada ishlatilgan.
// Bu yerda bo'laklar joyi va o'lchamiga qarab nomlanadi; g'ildirak ichiga tormoz diski va supporti yasaladi (modelda yo'q edi).
import { statSync } from 'node:fs'
import * as THREE from 'three'
import { at, getIO, open, strip } from './model/lib.mjs'
import { addGeometry, splitByRole } from './model/split.mjs'

const OUT = at('models/skyline-r34/skyline-r34-raw.glb')
const LENGTH = 4.6 // zavod uzunligi, m

const MATS = {
  WingTop: { color: '#101113', metal: 0.2, rough: 0.35, plain: true }, // qanotning ustki tig'i (haqiqiysida karbon)
  Splitter: { color: '#0d0e10', metal: 0.1, rough: 0.5 },
  Window: { color: '#040506', metal: 0, rough: 0.03, alpha: 1, plain: true }, // salon yo'q: ichi ko'rinmasin
  WindowTrim: { color: '#0c0d0e', metal: 0, rough: 0.55 },
  LampBlack: { color: '#17191c', metal: 0.2, rough: 0.4 },
  LampChrome: { color: '#d5dade', metal: 1, rough: 0.18 },
  HeadLED: { color: '#e4eaef', metal: 0.6, rough: 0.12 },
  Chrome: { color: '#c9cdd1', metal: 1, rough: 0.22 },
  Underbody: { color: '#08090a', metal: 0, rough: 0.95 },
  Mirror: { color: '#c8ced4', metal: 1, rough: 0.04, plain: true },
  Rim: { color: '#9a9ea3', metal: 0.9, rough: 0.34 }, // zavod diski och kulrang
  RimBarrel: { color: '#4a4d52', metal: 0.8, rough: 0.45, plain: true },
}

const LAMP_DEPTH = 0.45 // kosaning shu chuqurligidan ichkarisi — yonadigan qism

// tomning yon qirrasi (suv tarnovi) shu chiziqda
const roofEdge = (z) => 0.462 - Math.max(0, z + 0.1) * 0.034

function role({ mat, n, c, d }) {
  const [x, y, z] = [Math.abs(c[0]), c[1], c[2]]
  switch (mat) {
    case 'Material.001':
      if (z > 1.9 && y > 1) return 'WingPaint' // zavod qanoti: boshqa spoyler qo'yilsa yashirish uchun alohida
      if (n > 10000) return ([px, py, pz]) => (py > 1.2 && pz > -0.7 && pz < 1.2 && Math.abs(px) < roofEdge(pz) ? 'RoofPaint' : 'CarPaint')
      return 'CarPaint'
    case 'Material': return 'HeadGlass'
    case 'Material.002': return y < 0.3 ? 'Splitter' : y < 0.8 ? 'LampBlack' : 'WindowTrim'
    case 'Material.003':
      if (d[0] < 0.01) return x > 0.7 ? null : 'WheelBack' // kegay ortidagi qora doira o'rniga tormoz ko'rinadi
      return 'Underbody'
    case 'Material.004':
      if (y < 0.4) return 'Chrome' // glushitel
      if (x < 0.3) return 'Logo'
      if (d[2] < 0.03 || x > 0.62) return 'LampChrome'
      // ikki katta kosaning tubi yonadi (chetki kichigi — gabarit, xromligicha qoladi)
      return ([, , pz]) => (pz > z - d[2] / 2 + d[2] * LAMP_DEPTH ? 'HeadLED' : 'LampChrome')
    case 'Material.005': return y > 1 ? 'WingTop' : 'LampChrome'
    case 'Material.006': return x > 0.6 && d[0] < 0.25 && d[2] < 0.12 ? 'Mirror' : 'Window'
    case 'Material.008': return 'Grille'
    case 'Material.009': return 'TailLamp'
    case 'Material.010': return n > 500 ? 'Tire' : 'RimBarrel'
    case 'Material.011': return z < 0 ? 'Turn' : y > 0.8 ? 'TailStop' : 'Reflector'
    case 'Material.012': return 'Rim'
    case 'Material.013': return 'LogoBack'
    case 'Material.015': return 'LogoRed'
    case 'Material.032': return 'Badge'
  }
  throw new Error(`material tanilmadi: ${mat}`)
}

const doc = await open(at('models/skyline-r34/source.glb'))
strip(doc)
const report = await splitByRole(doc, LENGTH, role, MATS)

// Tormoz: ventilyatsiyali disk, gupchak va oldinga qaragan support
for (const [cx, cz] of [[-1, -1.38], [1, -1.38], [-1, 1.28], [1, 1.28]]) {
  const put = (g) => g.rotateZ(Math.PI / 2).translate(cx * 0.695, 0.325, cz)
  addGeometry(doc, LENGTH, 'BrakeDisk', put(new THREE.CylinderGeometry(0.162, 0.162, 0.03, 56)), { color: '#8b8f94', metal: 0.9, rough: 0.36 })
  addGeometry(doc, LENGTH, 'BrakeDisk', put(new THREE.CylinderGeometry(0.078, 0.078, 0.06, 32)), { color: '#8b8f94', metal: 0.9, rough: 0.36 })
  const s = new THREE.Shape().absarc(0, 0, 0.176, -0.42, 0.42, false).absarc(0, 0, 0.108, 0.42, -0.42, true)
  const caliper = new THREE.ExtrudeGeometry(s, { depth: 0.066, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3, curveSegments: 14 })
  // support diskning orqasida (old o'qda) yoki oldida (orqa o'qda) turadi
  caliper.translate(0, 0, -0.033).rotateY(cz < 0 ? -Math.PI / 2 : Math.PI / 2).translate(cx * 0.7, 0.325, cz)
  addGeometry(doc, LENGTH, 'Caliper', caliper, { color: '#8f7330', metal: 0.45, rough: 0.42 })
}

await (await getIO()).write(OUT, doc)
console.log(report)
console.log(`${OUT}: ${(statSync(OUT).size / 1e6).toFixed(1)} MB`)
