import { SLOTS } from './slots'

// Detallar ro'yxati o'zi yig'iladi: src/parts/list/<id>.json + public/parts/<id>.glb
// Bitta detal bir nechta mashinaga tushishi mumkin — cars: { "<mashina id>": { fit, hide } }.
// Ro'yxatda yo'q mashinada detal umuman ko'rinmaydi. universal: true — yangi mashinaga ham moslanishi kerak.
const files = import.meta.glob('./list/*.json', { eager: true, import: 'default' })

export const PARTS = Object.entries(files).map(([path, m]) => {
  const id = path.match(/([^/]+)\.json$/)[1]
  return { ...m, id, url: `/parts/${id}.glb` }
})

export const partsFor = (car, slot) => PARTS.filter((p) => p.slot === slot && p.cars?.[car.id])

// Shu mashinaga o'rnatilgan detal (yo'q yoki bu mashinaga tushmasa — null, ya'ni zavod holati)
export const partOf = (b, car, slot) =>
  b.parts[slot] === 'stock' ? null : (partsFor(car, slot).find((p) => p.id === b.parts[slot]) ?? null)

export const activeParts = (b, car) => Object.keys(SLOTS).map((s) => partOf(b, car, s)).filter(Boolean)
export const hasTrim = (part) => Object.values(part.materials ?? {}).includes('trim')

// Bo'limdagi (panel) slotlar — faqat shu mashinada detali borlari
export const slotsIn = (car, panel) => Object.keys(SLOTS).filter((s) => SLOTS[s].panel === panel && partsFor(car, s).length)
