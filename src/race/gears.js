import { PERFECT, curve, grip, measure, peakPower } from './sim.js'

// ─────────────────────────────────────────────────────────────────────────────
//  Dvigatel kuchini uzatmalarga taqsimlash. Uzatma yangi kuch bermaydi, borini bo'ladi:
//    qisqa uzatma (katta nisbat) — ko'p tortadi, lekin past tezlikda tugaydi; uzun uzatma — aksincha.
//  Qoidalar (rules):
//    1) 1-uzatma kuchi balon ushlay oladigan kuchga yaqin bo'lsin: ko'p bo'lsa shataksiraydi, kam bo'lsa start sust
//    2) almashtirganda aylanish kuchli zonaga tushsin: yangi uzatmada dvigatel kuchining katta qismi qolsin
//    3) oxirgi uzatma marradagi tezlikkacha yetsin
//  Build'da: gears: 'malibu:4.58,2.96,...' ('' — zavod). Boshqa mashinaga o'tilsa, hisobga olinmaydi.
//  Interfeysda nisbat o'rniga uning tezligi turadi: shu uzatma qizil chiziqda necha km/soat beradi.
// ─────────────────────────────────────────────────────────────────────────────

const STEP = [1.08, 1.95] // qo'shni uzatmalar orasidagi farq: eng kami va eng ko'pi
const RANGE = [0.6, 1.7] // zavod tezligiga nisbatan har bir uzatma chegarasi
const SHIFT = (PERFECT[0] + PERFECT[1]) / 2 // almashtirish nuqtasi, qizil chiziq ulushi

const k = (spec) => (spec.redline / 60) * 2 * Math.PI * (spec.radius / spec.final) * 3.6
/** Har bir uzatmaning eng yuqori tezligi, km/soat */
export const gearSpeeds = (spec, gears = spec.gears) => gears.map((r) => k(spec) / r)
const toGears = (spec, speeds) => speeds.map((v) => +(k(spec) / v).toFixed(4))

export const packGears = (carId, spec, speeds) => `${carId}:${toGears(spec, speeds).join()}`
/** Saqlangan satr → nisbatlar; boshqa mashinaniki yoki buzilgan bo'lsa — null */
export function readGears(carId, stock, text) {
  const [id, list] = (text || '').split(':')
  if (id !== carId || !list) return null
  const g = list.split(',').map(Number)
  const fine = g.length === stock.gears.length && g.every((r, i) => {
    const x = stock.gears[i] / r
    return x > RANGE[0] - 0.01 && x < RANGE[1] + 0.01 && (!i || r < g[i - 1])
  })
  return fine ? g : null
}

/** i-uzatma tezligini qaysi oraliqda surish mumkin (qo'shnilari va zavod chegarasi) */
export function gearLimits(stock, speeds, i) {
  const base = gearSpeeds(stock)[i]
  const lo = Math.max(base * RANGE[0], i ? speeds[i - 1] * STEP[0] : 0, speeds[i + 1] ? speeds[i + 1] / STEP[1] : 0)
  const hi = Math.min(base * RANGE[1], i ? speeds[i - 1] * STEP[1] : Infinity, speeds[i + 1] ? speeds[i + 1] / STEP[0] : Infinity)
  return [Math.min(lo, speeds[i]), Math.max(hi, speeds[i])]
}
const allowed = (stock, speeds) => {
  const base = gearSpeeds(stock)
  return speeds.every((v, i) => v >= base[i] * RANGE[0] && v <= base[i] * RANGE[1] && (!i || (v >= speeds[i - 1] * STEP[0] && v <= speeds[i - 1] * STEP[1])))
}
/** Hammasini birga uzaytirish yoki qisqartirish; chegaradan chiqsa — o'zgarmaydi */
export function scaleGears(stock, speeds, by) {
  const next = speeds.map((v) => v * by)
  return allowed(stock, next) ? next : speeds
}

/** Uzatmadagi tortish kuchi (N) shu tezlikda; uzatma bu tezlikda ishlamasa — null */
export function pull(spec, i, kmh) {
  const rpm = (spec.redline * kmh) / gearSpeeds(spec)[i]
  if (rpm > spec.redline) return null
  // startda aylanishni tishlashish ushlab turadi
  const at = i ? rpm : Math.max(rpm, (spec.launch[0] + spec.launch[1]) / 2)
  if (at < spec.redline * 0.25) return null
  return (curve(spec.torque, at) * spec.gears[i] * spec.final * spec.eff) / spec.radius
}
/** Dvigatel shu tezlikda ko'pi bilan bera oladigan kuch (N): quvvat / tezlik */
export const ceiling = (spec, kmh) => (peakPower(spec) * spec.eff) / Math.max(kmh / 3.6, 0.1)

const powerShare = (spec, rpm) => (curve(spec.torque, rpm) * rpm * Math.PI) / 30 / peakPower(spec)

// Qoidalarning chegaralari
const START = [0.85, 1.12] // 1-uzatma kuchi / balon ushlay oladigan kuch
const KEEP = 0.8 // almashtirgandan keyin qoladigan kuch ulushi
const SPARE = 1.015 // oxirgi uzatma marradagi tezlikdan shuncha uzun bo'lsin

function judge(spec) {
  const m = measure(spec)
  const speeds = gearSpeeds(spec)
  const top = Math.max(...Array.from({ length: 20 }, (_, n) => pull(spec, 0, (speeds[0] * n) / 20) ?? 0))
  let keep = 1
  let at = 0
  for (let i = 1; i < m.gear; i++) {
    const share = powerShare(spec, (SHIFT * spec.redline * spec.gears[i]) / spec.gears[i - 1])
    if (share < keep) (keep = share), (at = i)
  }
  return { m, over: top / grip(spec), keep, at, spare: speeds.at(-1) / m.trap }
}

/** Uchta qoida bo'yicha baho: list — [{ ok, text }], used — marraga nechanchi uzatmada yetadi */
export function rules(spec) {
  const { m, over, keep, at, spare } = judge(spec)
  const pct = (x) => `${Math.round(x * 100)}%`
  const v = Math.round(gearSpeeds(spec).at(-1))
  return {
    used: m.gear,
    list: [
      over > START[1] ? { ok: false, text: `1-uzatma juda kuchli: balon ko'taradiganidan ${pct(over - 1)} ortiq, g'ildirak shataksiraydi. Uni uzaytiring` }
        : over < START[0] ? { ok: false, text: `1-uzatma juda uzun: balon imkonining ${pct(1 - over)} i bekor ketyapti. Uni qisqartiring` }
          : { ok: true, text: '1-uzatma kuchi balonga mos' },
      keep < KEEP ? { ok: false, text: `${at} → ${at + 1} da kuchning ${pct(keep)} i qoladi. Bu ikki uzatmani yaqinlashtiring` }
        : { ok: true, text: `Almashtirganda kuchning kamida ${pct(keep)} i qoladi` },
      spare < SPARE ? { ok: false, text: `Oxirgi uzatma marragacha yetmayapti: ${v} km/soatda tugaydi. Uni uzaytiring` }
        : { ok: true, text: `Marraga ${m.gear}-uzatmada yetadi, ${Math.round(m.trap)} km/soat` },
    ],
  }
}

/** Hozirgi kuchga eng mos taqsimot: qoidalar ichida 1000 metr vaqti kamaymay qolguncha uzatmalar navbat bilan suriladi */
export function bestGears(spec, stock) {
  const time = (speeds) => {
    const { m, over, keep, spare } = judge({ ...spec, gears: toGears(spec, speeds) })
    // qoida buzilsa — jarima, soniyada; chegaradan ozgina ichkarida to'xtaydi
    const off = Math.max(0, over - START[1] + 0.02) + Math.max(0, START[0] + 0.02 - over) + Math.max(0, KEEP + 0.02 - keep) + Math.max(0, SPARE + 0.01 - spare)
    return m.t1000 + off * 8
  }
  let best = gearSpeeds(stock)
  let t = time(best)
  for (const d of [0.08, 0.04, 0.02, 0.01])
    for (let go = true, n = 0; go && n < 12; n++) {
      go = false
      const tries = [1 + d, 1 - d].flatMap((x) => [best.map((v) => v * x), ...best.map((_, i) => best.map((v, j) => (j === i ? v * x : v)))])
      for (const c of tries) {
        if (!allowed(stock, c)) continue
        const u = time(c)
        if (u < t - 1e-4) (t = u), (best = c), (go = true)
      }
    }
  // marragacha yetib borilmaydigan uzatmalar oldingilarining davomi bo'lib tursin
  const { m } = judge({ ...spec, gears: toGears(spec, best) })
  const base = gearSpeeds(stock)
  for (let i = m.gear; i < best.length; i++) {
    const v = Math.min(base[i] * RANGE[1], Math.max(base[i] * RANGE[0], best[i - 1] * (i > 1 ? best[i - 1] / best[i - 2] : 1.3)))
    best = best.map((x, j) => (j === i ? v : x))
  }
  return best
}
