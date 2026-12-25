import { COUNTDOWN, DT, step } from './sim.js'

// ─────────────────────────────────────────────────────────────────────────────
//  Onlayn poyga hisobi. Brauzer ham, server ham (server/rooms.mjs) shu faylni ishlatadi.
//  Har kim o'z mashinasini o'zida hisoblaydi va tarmoqqa faqat tugmalari o'zgarishini yuboradi: [[qadam, tugmalar], ...].
//  Fizika (sim.js) bir xil kirishda doim bir xil natija beradi, shuning uchun server va raqiblar aynan o'sha poygani qayta hisoblaydi.
//  Vaqt qadamlarda: n-qadam yashil chiroqqa nisbatan tickTime(n) soniyada boshlanadi.
// ─────────────────────────────────────────────────────────────────────────────

export const tickTime = (n) => n * DT - COUNTDOWN
export const tickAt = (t) => Math.floor((t + COUNTDOWN) / DT + 1e-6)

const SHIFT = 2
const pack = (i) => (i.gas ? 1 : 0) | (i.shift ? SHIFT : 0) | (i.nos ? 4 : 0)
const INPUTS = Array.from({ length: 8 }, (_, b) => ({ gas: !!(b & 1), shift: !!(b & SHIFT), nos: !!(b & 4) }))

/** Yuboruvchi tomon: tugma holati o'zgargan qadamlarni yozib boradi. shift bir qadamlik, qolgani qo'yib yuborilguncha turadi */
export const createLog = () => ({ held: 0, list: [] })
export function record(log, n, input) {
  const b = pack(input)
  if (b === log.held) return
  log.list.push([n, b])
  log.held = b & ~SHIFT
}

/** Qabul qiluvchi tomon: tasdiqlangan holat (racer, n-qadamgacha) va hali hisoblanmagan yozuvlar. want — yuboruvchi shu qadamgacha hammasini aytgan */
export const createRun = (racer) => ({ racer, n: 0, held: 0, want: 0, last: -1, queue: [] })

const whole = (v, max) => Number.isInteger(v) && v >= 0 && v <= max
/** Kelgan yozuvlarni navbatga qo'yadi. Takrori (qayta ulanganda hammasi boshidan yuboriladi) tashlanadi; buzuq bo'lsa — false */
export function feed(run, list, n) {
  if (!whole(n, 1e6) || !Array.isArray(list) || list.length > 3000) return false
  const fresh = []
  let last = run.last
  for (const e of list) {
    if (!Array.isArray(e) || !whole(e[0], 1e6) || !whole(e[1], 7)) return false
    if (e[0] <= last) continue
    if (e[0] < run.want || e[0] >= n) return false // "o'zgarish yo'q" deb aytilgan qadamni keyin o'zgartirib bo'lmaydi
    fresh.push([e[0], e[1]])
    last = e[0]
  }
  run.queue.push(...fresh)
  run.last = last
  run.want = Math.max(run.want, n)
  return true
}

function one(run) {
  let b = run.held
  if (run.queue.length && run.queue[0][0] === run.n) {
    b = run.queue.shift()[1]
    run.held = b & ~SHIFT
  }
  step(run.racer, INPUTS[b], tickTime(run.n))
  run.n++
}
/** Aytilgan yozuvlar bo'yicha hisoblaydi, limit-qadamdan oshmaydi. Marradan keyin mashina o'zi to'xtaydi: yozuv kerak emas */
export function advance(run, limit) {
  while (run.n < limit && (run.n < run.want || run.racer.finish !== null)) one(run)
}

const BLIND = 3 / DT // aloqa uzilsa, taxmin shuncha qadamdan nariga bormaydi: mashina to'xtab turadi
/** Hali kelmagan qadamlar taxmini: gaz va nitro oxirgi holatida turadi deb, n-qadamdagi holat. Tasdiqlangani o'zgarmaydi */
export function ahead(run, n) {
  const r = { ...run.racer, shifts: [...run.racer.shifts] }
  for (let i = run.n; i < Math.min(n, run.n + BLIND); i++) step(r, INPUTS[run.held], tickTime(i))
  return r
}
/** Ekranda ko'rsatish uchun: t vaqtdagi (n-qadam ichida) holat va silliq o'rni. Yozuv soatdan oldinda bo'lsa — orqaga hisoblanadi */
export function view(run, n, t) {
  const r = ahead(run, n)
  const at = Math.max(run.n, n)
  return { r, x: n > run.n + BLIND ? r.x : r.x + r.v * (t - tickTime(at)) }
}
