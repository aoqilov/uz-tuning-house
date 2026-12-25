// Toyota Supra (A80) modelini saytga tayyorlash:  npm run supra
// Asl modelda bitta material bir nechta joyda ishlatilgan (Glass — oyna, fara va orqa chiroq; Rubber — balon va zichlagichlar),
// ichida ko'rinmas quti ham bor. Bu yerda bo'laklar vazifasiga qarab nomlanadi, qolgan joyi o'zgarmaydi.
import { statSync } from 'node:fs'
import sharp from 'sharp'
import { at, getIO, open, strip } from './model/lib.mjs'
import { splitByRole } from './model/split.mjs'

const OUT = at('models/supra-a80/supra-a80-raw.glb')
const LENGTH = 4.515 // zavod uzunligi, m

const MATS = {
  Tire: { color: '#121314', metal: 0, rough: 0.88 },
  Rim: { color: '#b4b8bd', metal: 0.9, rough: 0.3 },
  BrakeDisk: { color: '#8b8f94', metal: 0.9, rough: 0.36 },
  Caliper: { color: '#5b5f64', metal: 0.7, rough: 0.42 },
  Trim: { color: '#0e0f10', metal: 0, rough: 0.55 },
  Grille: { color: '#0b0c0d', metal: 0.2, rough: 0.5 },
  Underbody: { color: '#08090a', metal: 0, rough: 0.95 },
  Mirror: { color: '#c8ced4', metal: 1, rough: 0.04 },
  Logo: { color: '#d5dade', metal: 1, rough: 0.16 },
  Chrome: { color: '#c9cdd1', metal: 1, rough: 0.2 },
  LampBlack: { color: '#111214', metal: 0.1, rough: 0.45 },
  LampChrome: { color: '#d5dade', metal: 1, rough: 0.16 },
  HeadLED: { color: '#e4eaef', metal: 0.4, rough: 0.12, alpha: 1, plain: true },
  TailLED: { color: '#8e0a0d', metal: 0.2, rough: 0.2, plain: true },
  Turn: { color: '#d9640f', metal: 0.1, rough: 0.25, plain: true },
  Stitch: { color: '#6a6c70', metal: 0, rough: 0.8 },
}

// salon charmi va matosi: teksturasi oqartiriladi, rangi esa materialga yoziladi — konfiguratorda istalgan rangga bo'yalsin
const SKIN = ['Seat', 'RearSeat', 'SeatInsert', 'Dash', 'DashTop', 'DoorPanel', 'DoorInsert', 'Steering', 'SteeringHub', 'Cabin', 'Carpet']
const LIGHT = 225

function role({ mat, node, c }) {
  const [x, y, z] = [Math.abs(c[0]), c[1], c[2]]
  switch (mat) {
    case 'Paint':
      // ko'zgu eshik bilan yaxlit: alohida bo'yash uchun ajratiladi
      if (node === 'Object_92' || node === 'Object_182') return ([px, py, pz]) => (Math.abs(px) > 0.825 && py > 0.815 && pz < -0.15 ? 'MirrorPaint' : 'CarPaint')
      // kapot va orqa eshik qo'shni bo'laklarga tegib turadi: alohida bo'yalishi uchun nomi boshqa
      if (node === 'Object_73') return 'HoodPaint'
      if (node === 'Object_212') return 'HatchPaint'
      return 'CarPaint'
    case 'Rubber': return ['Object_122', 'Object_151'].includes(node) ? 'Tire' : 'Trim'
    case 'Aluminium': return 'Rim'
    case 'Brake_Disc': return 'BrakeDisk'
    case 'Brake_Caliper': return 'Caliper'
    case 'Glass': return y > 0.95 ? 'Window' : z < 0 ? 'HeadGlass' : 'TailGlass'
    case 'Material': return z < 0 ? 'HeadGlass' : 'TailGlass'
    case 'Material.005': return 'HeadGlass'
    case 'Bright_White_Light': return 'HeadLED'
    case 'Material.004': return z < 0 ? 'HeadLED' : 'LampChrome' // orqadagisi — orqaga yurish chirog'i
    case 'Light_Chrome': case 'Material.006': return 'LampChrome'
    case 'Headlight_Backface': return 'LampBlack'
    case 'Bright_Red_Light': case 'Material.002': case 'Trunk_Stoplight': return 'TailLED'
    case 'Orange_Light': case 'orange': return 'Turn'
    case 'Headlight_Glass_Border': case 'Plastic': case 'Material.003': case 'Black': return 'Trim'
    case 'null': return x > 0.63 && y > 0.9 ? 'Trim' : null // qolgani osma ichida, ko'rinmaydi
    case 'material_0': return null // to'la shaffof quti
    case 'Grille': return node === 'Object_6' ? 'Underbody' : 'Grille'
    case 'Base': case 'Engine': case 'Bumper_Chassis': case 'Skirt_Chassis': case 'Material.009': return 'Underbody'
    case 'Badge': return 'Logo'
    case 'Exhaust': return 'Chrome'
    case 'Chrome': return 'Mirror'
    case 'Material.008': case 'back_seat': return mat === 'back_seat' ? 'RearSeat' : 'Seat'
    case 'Interior_2': return 'SeatInsert' // o'rindiq o'rtasi, sarg'ish charm
    case 'Dookgt': return 'Stitch'
    case 'Plastik_dashboard': return 'Dash'
    case 'Plastik_Dashboard_2': return 'DashTop'
    case 'Dar_1': return 'DoorPanel'
    case 'Dar_2.1': case 'Dar_2.2': return 'DoorInsert'
    case 'Farman': return 'SteeringHub'
    case 'Daste_farman': return 'Steering'
    case 'Parchii': return 'Cabin'
    case 'Kafpoosh': return 'Carpet'
    case 'Interior': case 'Trunk': return 'TrunkInner'
    case 'Metal': return 'GaugeRing'
    case 'black': return 'GaugeBlack'
    case 'glass': return 'GaugeGlass'
    case 'Narengi': return 'Needle'
    case 'Pedal': return 'Pedal'
    // asboblar, magnitola, konditsioner: asl suratlari bilan
    case 'Speed_kilometer': case 'Rpm_kilometer': case 'Fuel_meter': case 'Radio': case 'Cooler': case 'Up_Cooler': case 'dariche_cooler': case 'White': return mat
  }
  throw new Error(`material tanilmadi: ${mat}`)
}

const doc = await open(at('models/supra-a80/source.glb'))
strip(doc)
const report = await splitByRole(doc, LENGTH, role, MATS)
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const mean = new Map()
for (const m of doc.getRoot().listMaterials().filter((q) => SKIN.includes(q.getName()))) {
  const t = m.getBaseColorTexture()
  if (!mean.has(t)) {
    const c = (await sharp(t.getImage()).stats()).channels.slice(0, 3).map((q) => q.mean)
    mean.set(t, c)
    t.setImage(await sharp(t.getImage()).removeAlpha().linear(c.map((v) => LIGHT / v), [0, 0, 0]).png().toBuffer()).setMimeType('image/png')
  }
  const f = m.getBaseColorFactor()
  m.setBaseColorFactor([...mean.get(t).map((v, i) => (f[i] * lin(v / 255)) / lin(LIGHT / 255)), 1])
}
await (await getIO()).write(OUT, doc)
console.log(report)
console.log(`${OUT}: ${(statSync(OUT).size / 1e6).toFixed(1)} MB`)
