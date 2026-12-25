// ─────────────────────────────────────────────────────────────────────────────
//  Poyga ko'rsatkichlari (ko'rinishga aloqasi yo'q). Tezlanish haqiqiy mashinaga moslangan: npm run race:check
//    kind    — turi: turbo | na (atmosfera) | hybrid | ev — qaysi kuchaytirish tushishi shunga bog'liq (power.js)
//    real    — haqiqiy sinov yoki pasport raqamlari: t100 (0–100 km/soat), t60 (0–60 mil), t402, t1000 — soniya;
//              speeds — [[km/soat, soniya], ...]: sinovda yuqori tezliklar ham o'lchangan bo'lsa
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
  // real: Matiz 1.0 MT Best pasporti (drom.ru) — 63 o.k., 87.3 Nm, 770 kg, 15.2 s, 145 km/soat ("За рулём" sinovida 15.9 s).
  // Uzatma nisbatlari taxminiy: zavod jadvali topilmadi
  matiz: {
    kind: 'na', eff: 0.77, real: { t100: 15.2 },
    mass: 845, radius: 0.266, drive: 'fwd', mu: 0.88, cda: 0.68, idle: 850, redline: 6200,
    torque: [[800, 58], [1800, 73], [3000, 83], [4200, 87], [5400, 82], [6000, 72], [6300, 64]],
    gears: [3.42, 1.95, 1.28, 0.89, 0.76], final: 4.1, shift: 0.48, launch: [2700, 3600], voice: { cyl: 4, ev: 0 }, hp: 63,
  },
  // real: MotorWeek sinovi, 2013 Spark 1.2 5MT — 0–60 mil 11.3 s, 402 m 18.2 s. Pasporti (auto.ru): 84 o.k., 111 Nm, 12.1 s, 164 km/soat; vazni 1029 kg (edmunds).
  // Uzatma nisbatlari taxminiy: zavod jadvali topilmadi
  spark: {
    kind: 'na', eff: 0.92, real: { t60: 11.3, t402: 18.2 },
    mass: 1105, radius: 0.292, drive: 'fwd', mu: 0.9, cda: 0.7, idle: 850, redline: 6500,
    torque: [[800, 72], [1800, 92], [3000, 104], [4000, 109], [4800, 111], [5600, 105], [6400, 92], [6600, 86]],
    gears: [3.54, 1.86, 1.28, 0.95, 0.76], final: 4.2, shift: 0.45, launch: [2800, 3700], voice: { cyl: 4, ev: 0 }, hp: 84,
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
  // real: K5 GT Line 2.5 GDI, 2020 (auto.ru katalogi) — 194 o.k., 246 Nm, 1575 kg, 8AT, 8.6 s.
  // Uzatma nisbatlari 1.6T niki (kiamedia.com): 2.5 niki topilmadi
  'kia-k5': {
    kind: 'na', eff: 0.85, real: { t100: 8.6 },
    mass: 1650, radius: 0.334, drive: 'fwd', mu: 1, cda: 0.62, idle: 800, redline: 6600,
    torque: [[800, 150], [2000, 212], [3000, 235], [4000, 246], [5000, 238], [6100, 223], [6600, 200]],
    gears: [4.717, 2.906, 1.864, 1.423, 1.224, 1.0, 0.79, 0.635], final: 3.367, shift: 0.2, launch: [2700, 3600], voice: { cyl: 4, ev: 0 }, hp: 194,
  },
  // real: Wheels (whichcar.com.au), R34 V-Spec — 0–100 4.9 s, 0–400 m 13.1 s. Pasport kuchi 280 o.k., 392 Nm, 1560 kg, Getrag 6 pog'onali quti
  'skyline-r34': {
    kind: 'turbo', eff: 0.88, real: { t100: 4.9, t402: 13.1 },
    mass: 1635, radius: 0.327, drive: 'awd', mu: 0.95, cda: 0.7, idle: 950, redline: 8000,
    torque: [[1000, 190], [2500, 310], [3500, 372], [4400, 392], [5500, 366], [6800, 290], [8000, 225]],
    gears: [3.827, 2.36, 1.685, 1.312, 1.0, 0.793], final: 3.545, shift: 0.32, launch: [4400, 5600], voice: { cyl: 6, ev: 0 }, hp: 280,
  },
  // real: Car and Driver, 1993-yil mart, Supra Turbo 6 pog'onali (supercars.net dagi nusxasi) — 0–60 mil 4.6 s, 402 m 13.1 s, chegarasi 160 mil/soat (257 km/soat),
  // speeds — o'sha sinovdagi 0–100, 0–130 va 0–150 mil/soat. 320 o.k., 427 Nm, 1579 kg; quti Getrag V160, bosh uzatma 3.133 (AQSH va Yevropa)
  'supra-a80': {
    kind: 'turbo', eff: 0.9, vmax: 257, real: { t60: 4.6, t402: 13.1, speeds: [[160.9, 11.1], [209.2, 19.9], [241.4, 29.6]] },
    mass: 1654, radius: 0.322, drive: 'rwd', mu: 1.08, cda: 0.62, idle: 750, redline: 6800,
    torque: [[800, 200], [1500, 290], [2500, 375], [3500, 415], [4000, 427], [4800, 420], [5600, 407], [6200, 350], [6800, 290]],
    gears: [3.827, 2.36, 1.685, 1.312, 1.0, 0.793], final: 3.133, shift: 0.3, launch: [3600, 4800], voice: { cyl: 6, ev: 0 }, hp: 320,
  },
  // real: 0–60 mil 5.1 s — Type RS (1998–2002, 280 o.k., 1280 kg), autozine.org; 402 m 13.37 s — Best Car sinovi (1991, 255 o.k. versiyasi), bestcarweb.jp.
  // 280 o.k. 6500 da, 314 Nm 5000 da (gazoo.com); uzatmalari — carfromjapan.com. Ikki turbina navbat bilan ishlaydi: 4500 atrofida tortish pasayadi
  'rx7-fd': {
    kind: 'turbo', eff: 0.85, real: { t60: 5.1, t402: 13.37 },
    mass: 1355, radius: 0.319, drive: 'rwd', mu: 0.99, cda: 0.56, idle: 850, redline: 8000,
    torque: [[1000, 150], [2000, 235], [3000, 285], [4000, 290], [4500, 272], [5000, 314], [6000, 311], [6500, 303], [7000, 276], [7500, 245], [8000, 205]],
    gears: [3.483, 2.015, 1.391, 1.0, 0.719], final: 4.3, shift: 0.34, launch: [4400, 5800], voice: { cyl: 4, ev: 0 }, hp: 280,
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
export function statsOf(carId, build, wet = false) {
  const key = `${wet}|${carId}|${JSON.stringify(build.power)}|${build.gears}`
  if (!cache.has(key)) {
    if (cache.size > 2000) cache.clear() // server uzoq ishlaydi: xotira to'lib bormasin
    const spec = specOf(carId, build)
    const { t100, t1000 } = measure(spec, undefined, wet)
    cache.set(key, { hp: spec.hp, t100, t1000 })
  }
  return cache.get(key)
}

// Raqib mahorati: react — kechikish (s), launch — yashil zona o'rtasidan og'ish (ulush),
// shift — qizil chiziqqa nisbatan almashtirish nuqtasi [dan, gacha], nos — nitro yoqish tezligi (km/soat) [dan, gacha],
// feather — nam yo'lda qancha shataksiraganda gazni qo'yib yuboradi (0…1) [dan, gacha]
export const LEVELS = {
  oson: { label: 'Oson', desc: 'Yangi haydovchi', react: [0.3, 0.55], launch: 0.3, shift: [0.76, 0.88], nos: [120, 170], feather: [0.75, 1] },
  orta: { label: "O'rta", desc: "Ko'cha poygachisi", react: [0.1, 0.24], launch: 0.13, shift: [0.88, 0.97], nos: [70, 110], feather: [0.35, 0.6] },
  qiyin: { label: 'Qiyin', desc: 'Usta', react: [0.06, 0.14], launch: 0.05, shift: [0.945, 0.985], nos: [55, 70], feather: [0.12, 0.25] },
}
