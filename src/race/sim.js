// ─────────────────────────────────────────────────────────────────────────────
//  Drag poyga fizikasi. Sof JS: React, three va brauzerga bog'liq emas, tasodif ham yo'q.
//  Bir xil kirish (input) → doim bir xil natija. Onlaynda ikkala tomon (yoki server) shu faylni ishlatadi:
//  raqibning AI rejasi o'rniga tarmoqdan kelgan input beriladi, qolgani o'zgarmaydi.
//
//  Vaqt t — yashil chiroqdan, s (undan oldin manfiy). x — bosib o'tilgan yo'l, m. Qadam doim DT.
//  input: { gas, shift, nos } — shift bir qadamlik (tugma bosilgan payt)
// ─────────────────────────────────────────────────────────────────────────────

export const TRACK = 1000
export const DT = 1 / 120
const G = 9.81
const NOS_TIME = 4 // to'la ballon necha soniyaga yetadi
const NOS_POWER = 0.32 // dvigatel quvvatiga nisbatan
const REV_DOWN = 0.42 // neytralda gaz qo'yib yuborilsa aylanish tushishi, qizil chiziq ulushi/s
export const PERFECT = [0.92, 0.985] // qizil chiziqqa nisbatan: shu oraliqda almashtirilsa — a'lo

export function curve(list, x) {
  if (x <= list[0][0]) return list[0][1]
  for (let i = 1; i < list.length; i++)
    if (x <= list[i][0]) {
      const [[x0, y0], [x1, y1]] = [list[i - 1], list[i]]
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
    }
  return list[list.length - 1][1]
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const peakPower = (s) => Math.max(...s.torque.map(([n, t]) => (n * t * Math.PI) / 30))
export const rpmAt = (s, gear, v) => (v / (2 * Math.PI * s.radius)) * 60 * s.gears[gear] * s.final

export const createRacer = (spec) => ({
  spec, x: 0, v: 0, a: 0, gear: 0, rpm: spec.idle, power: peakPower(spec),
  launched: false, start: null, // start: 'zor' | 'sust' | 'shataks'
  clutch: 0, bog: 0, spin: 0, // startdagi xato: sust — tortish kam, spin — g'ildirak shataksirashi
  cut: 0, boost: 0, limiter: false,
  nos: 1, nosOn: false, slip: 0,
  react: null, t100: null, t402: null, finish: null, trap: 0, top: 0,
  shifts: [], // har bir almashtirish: 'zor' | 'erta' | 'yaxshi' | 'kech'
})

// Yetakchi g'ildiraklarga tushadigan og'irlik ulushi (tezlanishda og'irlik orqaga o'tadi)
const load = (drive, a) => (drive === 'awd' ? 1 : drive === 'rwd' ? 0.58 + 0.2 * (a / G) : 0.61 - 0.2 * (a / G))

function launch(r, t) {
  const { launch: [lo, hi], redline } = r.spec
  r.launched = true
  r.react = Math.max(0, t)
  r.clutch = r.rpm
  if (r.rpm < lo) {
    r.bog = clamp((lo - r.rpm) / lo, 0.12, 1)
    r.start = 'sust'
  } else if (r.rpm > hi) {
    r.spin = clamp((r.rpm - hi) / (redline - hi), 0.12, 1)
    r.start = 'shataks'
  } else r.start = 'zor'
}

export function step(r, input, t) {
  const s = r.spec
  const dt = DT
  const { redline, idle } = s

  // Startda: neytralda gaz beriladi. Yashil chiroqda gaz bosilgan bo'lsa — jo'naydi
  if (!r.launched) {
    r.rpm = clamp(r.rpm + (input.gas ? 0.5 : -REV_DOWN) * redline * dt, idle, redline)
    r.limiter = r.rpm >= redline
    if (t >= 0 && input.gas) launch(r, t)
    return
  }

  const done = r.finish !== null
  if (!done && input.shift && !r.cut && r.gear < s.gears.length - 1) {
    const k = r.rpm / redline
    const q = k > PERFECT[1] ? 'kech' : k >= PERFECT[0] ? 'zor' : k >= 0.8 ? 'yaxshi' : 'erta'
    r.shifts.push(q)
    r.cut = s.shift * (q === 'zor' ? 0.5 : q === 'kech' ? 1.4 : 1)
    r.boost = q === 'zor' ? 0.5 : 0
    r.gear++
  }

  let F = 0
  const sync = rpmAt(s, r.gear, r.v)
  const drag = 0.5 * 1.2 * s.cda * r.v * r.v + 0.013 * s.mass * G * Math.min(1, r.v)
  r.limiter = false
  r.nosOn = false

  if (done) {
    // marradan keyin o'zi tormozlaydi
    F = -7.4 * s.mass * Math.min(1, r.v / 2)
    while (r.gear > 0 && rpmAt(s, r.gear, r.v) < redline * 0.32) r.gear--
    r.rpm += (Math.max(idle, rpmAt(s, r.gear, r.v)) - r.rpm) * Math.min(1, dt * 9)
    r.slip = 0
  } else {
    // tishlashish: birinchi uzatmada aylanish g'ildirakka yetib olguncha ushlab turiladi
    r.clutch = Math.max(idle * 1.5, r.clutch - redline * 0.22 * dt)
    const hold = s.gears.length > 1 && r.gear === 0 ? r.clutch : 0
    const want = Math.max(sync, hold, idle)
    r.rpm += (Math.min(want, redline * 1.01) - r.rpm) * Math.min(1, dt * (r.cut ? 14 : 30))
    if (r.cut > 0) r.cut = Math.max(0, r.cut - dt)
    else if (sync >= redline) r.limiter = true
    else if (input.gas) {
      const ratio = s.gears[r.gear] * s.final
      F = ((curve(s.torque, Math.max(want, 0)) * ratio * 0.9) / s.radius) * (1 - 0.85 * r.bog)
      if (r.boost) F *= 1.06
      if (input.nos && r.nos > 0) {
        r.nosOn = true
        r.nos = Math.max(0, r.nos - dt / NOS_TIME)
        F += (NOS_POWER * r.power) / Math.max(r.v, 9)
      }
    }
    r.boost = Math.max(0, r.boost - dt)
    r.bog = Math.max(0, r.bog - dt * 0.4)
    r.spin = Math.max(0, r.spin - dt * 0.5)
    // yer bilan tishlashish chegarasi; oshsa — g'ildirak shataksiraydi va kuch kamayadi
    const limit = s.mu * s.mass * G * load(s.drive, r.a) * (1 - 0.5 * r.spin)
    const over = Math.max(0, F / limit - 1)
    if (over > 0) F = limit * (1 - 0.16 * Math.min(1, over))
    r.slip += (clamp(over * 1.2 + r.spin, 0, 1) - r.slip) * Math.min(1, dt * 12)
  }

  r.a = (F - drag) / (s.mass * 1.05)
  const v0 = r.v
  r.v = Math.max(0, r.v + r.a * dt)
  r.x += ((v0 + r.v) / 2) * dt
  r.top = Math.max(r.top, r.v)
  const now = t + dt
  if (r.t100 === null && r.v >= 100 / 3.6) r.t100 = now
  if (r.t402 === null && r.x >= 402.336) r.t402 = now - (r.x - 402.336) / r.v
  if (!done && r.x >= TRACK) {
    r.finish = now - (r.x - TRACK) / r.v
    r.trap = r.v
  }
}

/* ── Raqib (kompyuter) ── reja poyga boshida bir marta tuziladi, keyin tasodif yo'q ── */

export function aiPlan(spec, level, rnd) {
  const pick = ([a, b]) => a + (b - a) * rnd()
  const [lo, hi] = spec.launch
  const react = pick(level.react)
  return {
    react,
    rpm: ((lo + hi) / 2) * (1 + level.launch * (rnd() * 2 - 1)) + react * REV_DOWN * spec.redline, // kechikkanda aylanish tushib ulguradi
    shift: spec.gears.map(() => pick(level.shift)),
    nos: pick(level.nos) / 3.6,
  }
}

export const aiInput = (p, r, t) => ({
  gas: r.launched || t >= p.react || (t < 0 && r.rpm < p.rpm),
  shift: r.rpm >= p.shift[r.gear] * r.spec.redline,
  nos: r.v >= p.nos,
})

// Avtomat quti (o'yinchi tanlasa): ishonchli, lekin a'lo almashtirmaydi
export const autoShift = (r) => r.rpm >= r.spec.redline * 0.9

// Poygani oxirigacha hisoblab, natijasini oladi (raqib hali yo'lda bo'lsa ham jadvalda vaqti chiqadi)
export function runOut(racer, inputOf, t) {
  const r = structuredClone(racer)
  for (let i = 0; r.finish === null && i < 120 / DT; i++, t += DT) step(r, inputOf(r, t), t)
  return r
}
