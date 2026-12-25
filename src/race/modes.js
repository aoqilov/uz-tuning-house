import { CLASSES, classOf } from './klass.js'
import { STOCK_POWER } from './power.js'

// ─────────────────────────────────────────────────────────────────────────────
//  Onlayn xona qoidasi: kim qaysi mashinada poyga qiladi. Brauzer ham, server ham (server/rooms.mjs) shu faylni ishlatadi.
//  Xonada: mode — MODES dan biri, klass — faqat 'klass' da, car — faqat 'teng' da (qolganda null)
// ─────────────────────────────────────────────────────────────────────────────

export const MODES = {
  erkin: { label: 'Erkin', desc: 'Kim xohlasa, qaysi mashinada' },
  klass: { label: 'Klass', desc: 'Juda tez mashina kirmaydi' },
  teng: { label: 'Teng', desc: 'Hammaga bitta mashina' },
}

// S gacha cheklash — cheklamaslik bilan bir xil, shuning uchun u yo'q
export const LIMITS = CLASSES.map((c) => c.id).slice(0, -1)
const rank = (id) => CLASSES.findIndex((c) => c.id === id)

/** Odamning mashinasi ({ car, build }) shu xonada poyga qila oladimi: klassi belgilanganidan tez bo'lmasin */
export const fits = (room, { car, build }) => room.mode !== 'klass' || rank(classOf(car, build)) <= rank(room.klass)

const STOCK = { power: STOCK_POWER, gears: '' }
/** Poygaga qaysi mashina, qaysi kuchaytirish bilan chiqadi */
export function raceCar(room, { car, build }) {
  if (room.mode === 'teng') return { car: room.car, build: STOCK }
  // klass vaqti nitrosiz hisoblanadi, shuning uchun nitro hammada bir xil: zavoddagi kichik ballon
  if (room.mode === 'klass') return { car, build: { ...build, power: { ...build.power, nitro: 'stock' } } }
  return { car, build }
}

export const limitText = (klass) => (klass === LIMITS[0] ? `${klass} klass` : `${klass} va undan sekin klasslar`)
