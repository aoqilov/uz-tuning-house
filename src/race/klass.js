import { kindOf, statsOf } from './specs.js'

// ─────────────────────────────────────────────────────────────────────────────
//  Klasslar: mashinaning 1000 m vaqtiga qarab (quruq yo'l, nitrosiz, xatosiz haydalganda) o'zi hisoblanadi.
//  Kuchaytirilgan mashina yuqoriroq klassga o'tadi. Motor turi (elektro, gibrid…) klass emas — alohida belgi.
//  Sof JS: server ham ishlatishi mumkin.
// ─────────────────────────────────────────────────────────────────────────────

// sekinidan tezigacha; under — shu soniyadan tez bo'lsa, kamida shu klass
export const CLASSES = [
  { id: 'D', under: Infinity, color: '#d3dde0' },
  { id: 'C', under: 31, color: '#56c1ff' },
  { id: 'B', under: 26, color: '#8ee02f' },
  { id: 'A', under: 22, color: '#ffb020' },
  { id: 'S', under: 19, color: '#ff5a4d' },
]
export const timeClass = (t1000) => CLASSES.findLast((c) => t1000 < c.under).id

/** Klassni belgilaydigan vaqt: uzatmalarni ataylab yomon sozlab, pastroq klassga tushib bo'lmaydi */
export function classTime(carId, build) {
  const t = statsOf(carId, { power: build.power, gears: '' }).t1000
  return build.gears ? Math.min(t, statsOf(carId, build).t1000) : t
}
export const classOf = (carId, build) => timeClass(classTime(carId, build))

export const KINDS = { na: 'Benzin', turbo: 'Turbo benzin', hybrid: 'Gibrid', ev: 'Elektro' }
export const DRIVES = { fwd: 'Old', rwd: 'Orqa', awd: "To'rttala" }

// "Mashina tanlash" ekranidagi bo'limlar: test(mashina, uning tuningi)
export const CAR_FILTERS = [
  { id: 'all', label: 'Hammasi', test: () => true },
  ...CLASSES.map(({ id }) => ({ id, label: id, name: `${id} klass`, test: (c, build) => !!c.url && classOf(c.id, build) === id })),
  { id: 'ev', label: 'Elektro', test: (c) => !!c.url && kindOf(c.id) === 'ev' },
]
