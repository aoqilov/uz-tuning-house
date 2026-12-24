// ─────────────────────────────────────────────────────────────────────────────
//  Poyga ko'rsatkichlari (ko'rinishga aloqasi yo'q). Raqamlar real mashinalarga yaqin, lekin o'yin uchun taxminiy.
//    mass    — haydovchi bilan, kg            drive — fwd | rwd | awd
//    torque  — [[aylanish, Nm], ...]          gears, final — uzatmalar soni (bitta bo'lsa — elektro, almashtirilmaydi)
//    launch  — start uchun yashil zona, ayl/daq    shift — uzatma almashtirish vaqti, s (a'lo almashtirilsa 2 barobar tez)
//    voice   — tovush: cyl — silindrlar, ev — elektro ulushi 0..1
//  Bu yerda yo'q mashina DEFAULT bilan poygaga chiqadi.
// ─────────────────────────────────────────────────────────────────────────────

const DEFAULT = {
  mass: 1450, radius: 0.32, drive: 'fwd', mu: 1.02, cda: 0.66, idle: 850, redline: 6400,
  torque: [[800, 110], [1800, 160], [3500, 200], [4800, 195], [6000, 165], [6500, 145]],
  gears: [3.73, 2.05, 1.32, 0.97, 0.76], final: 3.94, shift: 0.42, launch: [3000, 3900], voice: { cyl: 4, ev: 0 }, hp: 140,
}

const SPECS = {
  // Haqiqiysida pog'onali quti yo'q (E-CVT): o'yinda almashtirish qiziq bo'lsin deb 6 pog'ona berilgan
  'byd-song-plus': {
    mass: 1865, radius: 0.36, drive: 'fwd', mu: 1.06, cda: 0.76, idle: 900, redline: 6500,
    torque: [[800, 300], [2000, 325], [4000, 325], [5000, 290], [6000, 245], [6600, 215]],
    gears: [3.95, 2.45, 1.68, 1.26, 0.98, 0.78], final: 3.55, shift: 0.3, launch: [2700, 3600], voice: { cyl: 4, ev: 0.45 }, hp: 214,
  },
  malibu: {
    mass: 1495, radius: 0.35, drive: 'fwd', mu: 1.02, cda: 0.63, idle: 800, redline: 6500,
    torque: [[800, 120], [1600, 215], [2200, 250], [4600, 250], [5700, 201], [6600, 160]],
    gears: [4.58, 2.96, 1.91, 1.45, 1.0, 0.75], final: 3.05, shift: 0.4, launch: [2900, 3800], voice: { cyl: 4, ev: 0 }, hp: 163,
  },
  ferrari: {
    mass: 1560, radius: 0.345, drive: 'rwd', mu: 1.32, cda: 0.7, idle: 1000, redline: 9000,
    torque: [[1000, 300], [3000, 430], [4500, 490], [6000, 540], [8000, 510], [9000, 450]],
    gears: [3.08, 2.19, 1.63, 1.29, 1.03, 0.84, 0.69], final: 4.9, shift: 0.2, launch: [4200, 5400], voice: { cyl: 8, ev: 0 }, hp: 570,
  },
}

export const specOf = (carId) => SPECS[carId] ?? DEFAULT

// Dastlab taklif qilinadigan teng raqib (ro'yxatda yo'q bo'lsa — xuddi shu model)
export const MATCH = { 'byd-song-plus': 'malibu', malibu: 'byd-song-plus' }

// Raqib mahorati: react — kechikish (s), launch — yashil zona o'rtasidan og'ish (ulush),
// shift — qizil chiziqqa nisbatan almashtirish nuqtasi [dan, gacha], nos — nitro yoqish tezligi (km/soat) [dan, gacha]
export const LEVELS = {
  oson: { label: 'Oson', desc: 'Yangi haydovchi', react: [0.3, 0.55], launch: 0.3, shift: [0.76, 0.88], nos: [120, 170] },
  orta: { label: "O'rta", desc: "Ko'cha poygachisi", react: [0.1, 0.24], launch: 0.13, shift: [0.88, 0.97], nos: [70, 110] },
  qiyin: { label: 'Qiyin', desc: 'Usta', react: [0.06, 0.14], launch: 0.05, shift: [0.945, 0.985], nos: [55, 70] },
}
