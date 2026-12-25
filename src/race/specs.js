// ─────────────────────────────────────────────────────────────────────────────
//  Poyga ko'rsatkichlari (ko'rinishga aloqasi yo'q). Tezlanish haqiqiy mashinaga moslangan: npm run race:check
//    kind    — turi: turbo | na (atmosfera) | hybrid | ev — qaysi kuchaytirish tushishi shunga bog'liq (power.js)
//    real    — haqiqiy sinov yoki pasport raqamlari: t100 (0–100 km/soat), t60 (0–60 mil), t402, t1000 — soniya
//    eff     — dvigatel kuchining g'ildirakka yetib boradigan ulushi; real ga shu bilan moslanadi
//    vmax    — zavod tezlik chegarasi, km/soat (bo'lsa)
//    mass    — haydovchi bilan, kg            drive — fwd | rwd | awd
//    torque  — [[aylanish, Nm], ...]          gears, final — uzatmalar soni (bitta bo'lsa — elektro, almashtirilmaydi)
//    launch  — start uchun yashil zona, ayl/daq    shift — uzatma almashtirish vaqti, s (a'lo almashtirilsa 2 barobar tez)
//    voice   — tovush: cyl — silindrlar, ev — elektro ulushi 0..1
//  Bu yerda yo'q mashina DEFAULT bilan poygaga chiqadi.
// ─────────────────────────────────────────────────────────────────────────────

import { readGears } from './gears.js'
import { powerParts, tuned } from './power.js'
import { measure } from './sim.js'

const DEFAULT = {
  kind: 'na', eff: 0.88,
  mass: 1450, radius: 0.32, drive: 'fwd', mu: 1.02, cda: 0.66, idle: 850, redline: 6400,
  torque: [[800, 110], [1800, 160], [3500, 200], [4800, 195], [6000, 165], [6500, 145]],
  gears: [3.73, 2.05, 1.32, 0.97, 0.76], final: 3.94, shift: 0.42, launch: [3000, 3900], voice: { cyl: 4, ev: 0 }, hp: 140,
}

const SPECS = {
  // Haqiqiysida pog'onali quti yo'q (E-CVT): o'yinda almashtirish qiziq bo'lsin deb 6 pog'ona berilgan.
  // real: Seal U DM-i FWD pasporti (auto-data.net) — 218 o.k., 8.9 s, 170 km/soat
  'byd-song-plus': {
    kind: 'hybrid', eff: 0.805, vmax: 170, real: { t100: 8.9 },
    mass: 2015, radius: 0.36, drive: 'fwd', mu: 0.97, cda: 0.76, idle: 900, redline: 6500,
    torque: [[800, 300], [2000, 325], [4000, 325], [5000, 290], [6000, 245], [6600, 215]],
    gears: [3.95, 2.45, 1.68, 1.26, 0.98, 0.78], final: 3.55, shift: 0.3, launch: [2700, 3600], voice: { cyl: 4, ev: 0.45 }, hp: 218,
  },
  // real: Car and Driver, 2016 Malibu LT 1.5T — 0–60 mil 8.0–8.2 s, 402 m 16.4 s
  malibu: {
    kind: 'turbo', eff: 0.82, real: { t60: 8.2, t402: 16.4 },
    mass: 1508, radius: 0.35, drive: 'fwd', mu: 0.97, cda: 0.63, idle: 800, redline: 6500,
    torque: [[800, 120], [1600, 215], [2200, 250], [4600, 250], [5700, 201], [6600, 160]],
    gears: [4.58, 2.96, 1.91, 1.45, 1.0, 0.75], final: 3.05, shift: 0.4, launch: [2900, 3800], voice: { cyl: 4, ev: 0 }, hp: 163,
  },
  // real: Nexia N150 1.6 16V pasporti (auto-data.net) — 109 o.k., 150 Nm, 1025 kg, 11.0 s, 185 km/soat.
  // Uzatma nisbatlari taxminiy: 1.6 li mexanik qutining rasmiy jadvali topilmadi
  'nexia-2': {
    kind: 'na', eff: 0.79, real: { t100: 11 },
    mass: 1100, radius: 0.289, drive: 'fwd', mu: 0.92, cda: 0.65, idle: 850, redline: 6300,
    torque: [[800, 95], [1800, 124], [3000, 142], [4000, 150], [5000, 145], [5800, 132], [6400, 112]],
    gears: [3.545, 1.952, 1.276, 0.892, 0.707], final: 3.944, shift: 0.45, launch: [2700, 3600], voice: { cyl: 4, ev: 0 }, hp: 109,
  },
  // real: Quattroruote, 458 Italia
  ferrari: {
    kind: 'na', eff: 0.9, real: { t100: 3.3, t200: 9.7, t402: 11, t1000: 19.8 },
    mass: 1560, radius: 0.345, drive: 'rwd', mu: 1.32, cda: 0.7, idle: 1000, redline: 9000,
    torque: [[1000, 300], [3000, 430], [4500, 490], [6000, 540], [8000, 510], [9000, 450]],
    gears: [3.08, 2.19, 1.63, 1.29, 1.03, 0.84, 0.69], final: 4.9, shift: 0.2, launch: [4200, 5400], voice: { cyl: 8, ev: 0 }, hp: 570,
  },
  // real: C10 BEV 69.9 kWh pasporti (auto-data.net) — 218 o.k., 320 Nm, 1980 kg, 7.5 s, 170 km/soat.
  // Reduktor nisbati pasportda yo'q (taxminiy)
  'leapmotor-c10': {
    kind: 'ev', eff: 0.97, vmax: 170, real: { t100: 7.5 },
    mass: 2055, radius: 0.357, drive: 'rwd', mu: 1, cda: 0.74, idle: 0, redline: 16000,
    torque: [[0, 320], [4775, 320], [6000, 255], [8000, 191], [10000, 152], [12000, 126], [14000, 106], [16000, 88]],
    gears: [11.5], final: 1, shift: 0, launch: [6600, 8500], voice: { cyl: 0, ev: 1 }, hp: 218,
  },
  // real: pasport, 001 Performance AWD — 3.8 s, 200 km/soat
  'zeekr-001': {
    kind: 'ev', eff: 0.97, vmax: 200, real: { t100: 3.8 },
    mass: 2365, radius: 0.38, drive: 'awd', mu: 1.02, cda: 0.62, idle: 0, redline: 17600,
    torque: [[0, 686], [5570, 686], [7000, 546], [9000, 424], [11000, 347], [13000, 294], [17600, 217]],
    gears: [11.2], final: 1, shift: 0, launch: [7200, 9400], voice: { cyl: 0, ev: 1 }, hp: 544,
  },
}

export const KNOWN = Object.keys(SPECS)
/** build — kuchaytirilgan (build.power) va uzatmalari sozlangan (build.gears) holatdagi ko'rsatkichlar */
export const specOf = (carId, build) => {
  const stock = SPECS[carId] ?? DEFAULT
  if (!build) return stock
  const spec = tuned(stock, build.power)
  const gears = readGears(carId, stock, build.gears)
  return gears ? { ...spec, gears } : spec
}
export const hasOwnGears = (carId, build) => !!readGears(carId, specOf(carId), build.gears)
export const kindOf = (carId) => specOf(carId).kind
export const partsOf = (carId, power) => powerParts(power, kindOf(carId))

// Ko'rsatish uchun: ot kuchi, 0–100 va 1000 m (nitrosiz, xatosiz haydalganda)
const cache = new Map()
export function statsOf(carId, build) {
  const key = `${carId}|${JSON.stringify(build.power)}|${build.gears}`
  if (!cache.has(key)) {
    const spec = specOf(carId, build)
    const { t100, t1000 } = measure(spec)
    cache.set(key, { hp: spec.hp, t100, t1000 })
  }
  return cache.get(key)
}

// Dastlab taklif qilinadigan teng raqib (ro'yxatda yo'q bo'lsa — xuddi shu model)
export const MATCH = { 'byd-song-plus': 'malibu', malibu: 'byd-song-plus' }

// Raqib mahorati: react — kechikish (s), launch — yashil zona o'rtasidan og'ish (ulush),
// shift — qizil chiziqqa nisbatan almashtirish nuqtasi [dan, gacha], nos — nitro yoqish tezligi (km/soat) [dan, gacha]
export const LEVELS = {
  oson: { label: 'Oson', desc: 'Yangi haydovchi', react: [0.3, 0.55], launch: 0.3, shift: [0.76, 0.88], nos: [120, 170] },
  orta: { label: "O'rta", desc: "Ko'cha poygachisi", react: [0.1, 0.24], launch: 0.13, shift: [0.88, 0.97], nos: [70, 110] },
  qiyin: { label: 'Qiyin', desc: 'Usta', react: [0.06, 0.14], launch: 0.05, shift: [0.945, 0.985], nos: [55, 70] },
}
