// Mashina modellarining litsenziyasi va qaysi saytga chiqishi.
// Brauzer, server (server/rooms.mjs) va yig'ish (vite.config.js) birga ishlatadi, shuning uchun bu yerda import yo'q.
//   by  — CC BY: tijoratda ham mumkin, muallif ko'rsatiladi (data.js → credit)
//   nc  — CC BY-NC yoki BY-NC-SA: faqat notijorat
//   yoq — litsenziyasi noma'lum: internetga chiqarilmaydi. Ro'yxatga yozilmagan mashina ham shunday hisoblanadi
export const LICENCES = {
  'byd-song-plus': { licence: 'nc', files: 'byd-' }, // files — modellari qaysi nom bilan boshlanadi (yozilmasa — id)
  malibu: { licence: 'nc' },
  'nexia-2': { licence: 'by' },
  'leapmotor-c10': { licence: 'by' },
  'kia-k5': { licence: 'by' },
  'skyline-r34': { licence: 'by' },
  'supra-a80': { licence: 'nc' },
  'rx7-fd': { licence: 'by' },
  matiz: { licence: 'yoq' }, // Sketchfab Standard: faylni boshqalar yuklab oladigan joyga qo'yish taqiqlangan
  spark: { licence: 'yoq' }, // o'zimiz yasaganmiz, lekin shakli pullik modelning (SQUIR) reklama rasmlaridan o'lchangan: internetga chiqarish — egasining qarori
  ferrari: { licence: 'yoq' },
  'zeekr-001': { licence: 'yoq' },
}

// Sayt turi — yig'ishda SITE o'zgaruvchisi bilan tanlanadi
//   uy         — shu kompyuter va uydagi Wi-Fi: hamma mashina
//   notijoriy  — internetda, pul ishlanmaydi: buyurtma va reklama joyi taklifi chiqmaydi
//   tijoriy    — internetda, buyurtma va reklama bilan: faqat CC BY modellar
export const SITES = { uy: ['by', 'nc', 'yoq'], notijoriy: ['by', 'nc'], tijoriy: ['by'] }

// yig'ilgan saytda vite.config.js qo'yadi; dev rejimida, serverda va vositalarda — hammasi ochiq
export const SITE = typeof __SITE__ === 'undefined' ? 'uy' : __SITE__

export const allowed = (car, site = 'uy') => SITES[site].includes(LICENCES[car]?.licence ?? 'yoq')

// public/models va public/parts dagi fayl shu saytga chiqadimi
export function fileAllowed(name, site = 'uy') {
  const car = Object.keys(LICENCES).find((id) => name.startsWith(LICENCES[id].files ?? id))
  return site === 'uy' || allowed(car, site)
}
