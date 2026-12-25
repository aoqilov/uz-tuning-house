import { NOS, peakPower } from './sim.js'

// ─────────────────────────────────────────────────────────────────────────────
//  Kuchaytirish: qaysi qism qaysi turdagi mashinaga tushadi va fizikani qancha o'zgartiradi. Narxlar — taxminiy (so'm).
//    kind (specs.js): turbo — turbo benzin, na — atmosfera benzin, hybrid — gibrid, ev — elektro
//    gain — burovchi momentga qo'shimcha (ulush) [1-bosqich, 2-bosqich]; turda yozilmagan bo'lsa, qism u mashinaga taklif qilinmaydi
//    set(spec, bosqich) — momentdan boshqa o'zgarishlar
//  Build'da: power: { ecu: 'stock' | 's1' | 's2', ... }
// ─────────────────────────────────────────────────────────────────────────────

const ALL = ['turbo', 'na', 'hybrid', 'ev']
const s = (label, desc, price) => ({ label, desc, price })

export const POWER = {
  ecu: {
    label: 'Chip tyuning', icon: 'chip', view: 'lamps',
    gain: { turbo: [0.15, 0.22], na: [0.03, 0.05], hybrid: [0.06, 0.1], ev: [0.05, 0.09] },
    stages: (kind) => {
      const limit = (n) => (kind === 'hybrid' || kind === 'ev' ? `, tezlik chegarasi +${n} km/soat` : '')
      return [s('1-bosqich', `Zavod dvigatelga mos dastur${limit(15)}`, 3_500_000), s('2-bosqich', `Kuchliroq dastur${limit(30)}`, 6_000_000)]
    },
    set: (p, i) => p.vmax && { vmax: p.vmax + [15, 30][i] },
  },
  air: {
    label: 'Kirish va chiqarish', icon: 'exhaust', view: 'part_rear',
    gain: { turbo: [0.04, 0.08], na: [0.02, 0.05], hybrid: [0.02, 0.04] },
    stages: () => [s('Sport filtr', 'Havo kirishi erkinroq', 2_500_000), s("To'liq trakt", "Filtr, quvur va to'g'ri oqimli glushitel", 14_000_000)],
  },
  boost: {
    icon: 'turbo', view: 'part_hood',
    label: { turbo: 'Turbina', na: 'Nadduv', hybrid: 'Kuch elektronikasi', ev: 'Kuch elektronikasi' },
    gain: { turbo: [0.18, 0.35], na: [0.3, 0.45], hybrid: [0.1, 0.18], ev: [0.1, 0.18] },
    stages: (kind) =>
      ({
        turbo: [s('Kattaroq turbina', "O'rta aylanishdan tortadi", 28_000_000), s('Turbina va interkuler', 'Forsunkalar bilan birga', 52_000_000)],
        na: [s('Kompressor', 'Bosim bilan havo beradi', 140_000_000), s('Ikki turbina', "Yuqori aylanishda eng ko'p kuch", 260_000_000)],
      })[kind] ?? [s('Kuchli inverter', "Motorga ko'proq tok beradi", 35_000_000), s('Inverter va batareya', 'Katta tokli batareya moduli bilan', 60_000_000)],
  },
  gearbox: {
    label: 'Uzatmalar qutisi', icon: 'gearbox', view: 'part_side', kinds: ['turbo', 'na'],
    stages: () => [s('Tez almashtirish', "Uzatma 30% tezroq o'tadi", 9_000_000), s('Sport quti', "Uzatma ikki barobar tez o'tadi", 19_000_000)],
    set: (p, i) => ({ shift: p.shift * [0.7, 0.5][i] }),
  },
  tires: {
    label: 'Poyga balonlari', icon: 'tire', view: 'tires',
    stages: () => [s('Yarim slik', "Yo'lni 10% yaxshiroq ushlaydi", 12_000_000), s('Drag slik', '25% yaxshiroq ushlaydi. Faqat trek uchun', 18_000_000)],
    set: (p, i) => ({ mu: p.mu * [1.1, 1.25][i] }),
  },
  weight: {
    label: 'Yengillashtirish', icon: 'weight', view: 'part_side',
    stages: () => [s('−50 kg', 'Yengil disk va akkumulyator', 8_000_000), s('−120 kg', "Karbon qismlar, orqa o'rindiqsiz", 22_000_000)],
    set: (p, i) => ({ mass: p.mass - [50, 120][i] }),
  },
  nitro: {
    label: 'Nitro', icon: 'nitro', view: 'part_rear', stock: 'Kichik ballon',
    stages: () => [s('Katta ballon', '4 soniya emas, 6 soniya. Faqat trek uchun', 9_000_000), s('Ikki ballon', '6 soniya va kuchliroq. Faqat trek uchun', 16_000_000)],
    set: (_, i) => ({ nos: { time: 6, power: [NOS.power, 0.45][i] } }),
  },
}
export const STOCK_POWER = Object.fromEntries(Object.keys(POWER).map((id) => [id, 'stock']))

export const fits = (id, kind) => (POWER[id].gain ? !!POWER[id].gain[kind] : (POWER[id].kinds ?? ALL).includes(kind))
export const powerIds = (kind) => Object.keys(POWER).filter((id) => fits(id, kind))
export const powerLabel = (id, kind) => POWER[id].label[kind] ?? POWER[id].label
// Bosqich: -1 — zavod, 0 yoki 1 — o'rnatilgan
const stage = (power, id, kind) => (fits(id, kind) ? ['s1', 's2'].indexOf(power?.[id]) : -1)

/** O'rnatilgan qismlar: [{ id, label, desc, price }] */
export const powerParts = (power, kind) =>
  powerIds(kind).flatMap((id) => {
    const i = stage(power, id, kind)
    return i < 0 ? [] : [{ id, name: powerLabel(id, kind), ...POWER[id].stages(kind)[i] }]
  })

/** Zavod ko'rsatkichlari + kuchaytirish → poyga fizikasi uchun yangi ko'rsatkichlar */
export function tuned(spec, power) {
  const { kind, redline } = spec
  const gain = (id) => POWER[id].gain[kind]?.[stage(power, id, kind)] ?? 0
  const base = 1 + gain('ecu') + gain('air')
  const boost = gain('boost')
  // turbina past aylanishda hali bosim bermaydi; elektr motorda kuch birdan keladi
  const spool = (n) => (kind === 'turbo' || kind === 'na' ? Math.min(1, Math.max(0.4, n / (redline * 0.5))) : 1)
  const out = { ...spec, torque: spec.torque.map(([n, t]) => [n, t * (base + boost * spool(n))]) }
  for (const id of powerIds(kind)) {
    const i = stage(power, id, kind)
    if (i >= 0) Object.assign(out, POWER[id].set?.(out, i))
  }
  out.hp = Math.round((spec.hp * peakPower(out)) / peakPower(spec))
  return out
}

/** Raqib uchun: n ta bosqichni tasodifiy qismlarga bo'lib beradi */
export function randomPower(kind, n) {
  const power = { ...STOCK_POWER }
  const free = powerIds(kind).flatMap((id) => [id, id])
  for (let k = 0; k < n && free.length; k++) {
    const [id] = free.splice(Math.floor(Math.random() * free.length), 1)
    power[id] = power[id] === 'stock' ? 's1' : 's2'
  }
  return power
}
export const stageCount = (power, kind) => powerIds(kind).reduce((n, id) => n + stage(power, id, kind) + 1, 0)
