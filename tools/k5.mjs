// Kia K5 modelini saytga tayyorlash:  npm run k5
// Asl modelda: bitta material (qora) panjara, tom, tag va bamper pastida birdek ishlatilgan; rul o'ng tomonda, ekran yo'lovchi oldida;
// g'ildirak yonida ortiqcha belgi, mashinadan tashqarida bo'sh ramka bor. Bu yerda shular to'g'rilanadi.
import { statSync } from 'node:fs'
import { at, getIO, open, strip } from './model/lib.mjs'
import { moveMaterial, splitByRole } from './model/split.mjs'

const OUT = at('models/kia-k5/kia-k5-raw.glb')
const LENGTH = 4.905 // zavod uzunligi, m

const MATS = {
  Tire: { color: '#121314', metal: 0, rough: 0.88, plain: true },
  Rim: { color: '#3c3f44', metal: 0.85, rough: 0.34, thin: 0.0007 },
  Trim: { color: '#101113', metal: 0, rough: 0.5 },
  Underbody: { color: '#08090a', metal: 0, rough: 0.95 },
  Mirror: { color: '#c8ced4', metal: 1, rough: 0.04, plain: true },
  HeadLED: { color: '#dfe6ec', metal: 0.3, rough: 0.12, alpha: 1 },
  HeadHousing: { color: '#b9bec4', metal: 0.9, rough: 0.24 },
  TailHousing: { color: '#c9cdd1', metal: 0.8, rough: 0.25 },
  TailLED: { color: '#e6dcdc', metal: 0.2, rough: 0.3 },
  Reflector: { color: '#7c0508', metal: 0, rough: 0.2, alpha: 1, plain: true },
  Chrome: { color: '#c9cdd1', metal: 1, rough: 0.2 },
  Skid: { color: '#9a9ea3', metal: 0.85, rough: 0.4 },
  Logo: { color: '#d5dade', metal: 1, rough: 0.2 },
  // salon: asl rangi deyarli qora, ustidan bo'yash uchun ochroq
  Seat: { color: '#3a3a3d', metal: 0, rough: 0.72, plain: true, thin: 0.0012 },
  Dash: { color: '#3d3f43', metal: 0, rough: 0.7, plain: true },
  Cabin: { color: '#2e3033', metal: 0, rough: 0.88, plain: true },
  DoorPanel: { color: '#3a3b3e', metal: 0, rough: 0.75, plain: true },
  Steering: { color: '#1f2022', metal: 0, rough: 0.55, plain: true },
  Screen: { color: '#0b0d11', metal: 0, rough: 0.12, plain: true, both: true }, // asl suratida boshqa mashinaning interfeysi chizilgan
}

function role({ mat, node, n, c, d }) {
  const [x, y, z] = [Math.abs(c[0]), c[1], c[2]]
  switch (mat) {
    case 'wheels.6': return 'Rim'
    case 'material_0': case 'material_3': return 'Tire'
    case 'material_1': return 'BrakeDisk'
    case 'material_4': return 'Steering'
    case 'material_6': return 'Screen'
    case 'Seat_Leather_white.0': return 'Seat'
    case 'insta_ua1k': return y > 0.7 ? 'TailGlass' : 'Reflector'
    case 'insta_ua1k.001': return x > 0.9 ? 'Turn' : 'Logo'
    case 'insta_ua1k.002': return 'Trim'
    case 'insta_ua1k.003': return 'Turn'
    case 'insta_ua1k.004':
      if (z < -1.5) return 'HeadHousing'
      if (node === 'Object_102') return n === 1508 || n === 852 ? 'TailLED' : 'TailHousing'
      return node === 'Object_116' && d[0] > 0.5 ? 'Skid' : 'Chrome'
    case 'insta_ua1k.005':
      if (node === 'Object_94') return 'Underbody'
      return ['Object_38', 'Object_76', 'Object_78'].includes(node) ? 'RoofGlass' : 'GlossBlack'
    case 'insta_ua1k.006': return 'CarPaint'
    case 'insta_ua1k.007': return 'Window'
    case 'insta_ua1k.008':
      if (z > 0) return 'TailClear'
      return node === 'Object_100' && n !== 208 ? 'HeadLED' : 'HeadGlass' // uchta linza va "bumerang" kunduzgi chiroq
    case 'insta_ua1k.009': return x > 0.9 ? 'Mirror' : 'DoorPanel'
    case 'insta_ua1k.010': return n === 120 ? 'Dash' : 'Cabin'
    case 'insta_ua1k.011': return 'Amber'
  }
  throw new Error(`material tanilmadi: ${mat}`)
}

const doc = await open(at('models/kia-k5/source.glb'))
strip(doc, '^material_[25]$|^chassis')
moveMaterial(doc, LENGTH, 'material_4', [-0.88, 0, 0]) // rul chapga
moveMaterial(doc, LENGTH, 'material_6', [0.47, 0.07, 0.12], 0.62) // ekran panel o'rtasiga; tik edi, yotiq bo'ladi
const report = await splitByRole(doc, LENGTH, role, MATS)
await (await getIO()).write(OUT, doc)
console.log(report)
console.log(`${OUT}: ${(statSync(OUT).size / 1e6).toFixed(1)} MB`)
