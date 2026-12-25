import { create } from 'zustand'
import { CARS, DEFAULT_BUILD, FINISHES, NEON_COLORS, PAINTS, RIMS, RIM_MODELS, VINYLS } from '../data'
import { partsFor } from '../parts'
import { activeCar, useActiveCar, useStore } from '../store'
import { classOf, classTime, timeClass } from './klass'
import { STOCK_POWER, powerIds, randomPower } from './power'
import { raceCar } from './modes'
import { LEVELS, kindOf, specOf } from './specs'
import { tickTime } from './netsim'
import { COUNTDOWN, DT, TRACK, aiInput, aiPlan, autoShift, createRacer, runOut, step } from './sim'
import { MAX_PLAYERS, TRACKS } from './tracks'

// ─────────────────────────────────────────────────────────────────────────────
//  Poyga holati.
//    useRace — React uchun (bosqich, raqib, natija): kam o'zgaradi
//    live    — har kadrda o'zgaradigan jonli holat (fizika, vaqt, boshqaruv): React'siz o'qiladi
//  Bosqichlar: map (karta tanlash) → setup (raqib tanlash) → count (3-2-1) → run → result
//
//  2–4 mashina: racers[0] — siz, qolganlari — raqiblar.
//  Kompyuterga qarshi: raqibning kirishi live.inputs[i](r, t) dan. Onlayn: live.net (online.js) raqiblar holatini va vaqtni tarmoqdan beradi.
// ─────────────────────────────────────────────────────────────────────────────

const KEY = 'uz-poyga-rekord-2' // fizika o'zgarsa raqam oshiriladi: eski vaqtlar bilan solishtirib bo'lmaydi
export const READY_CARS = CARS.filter((c) => c.url)

const records = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {}
  } catch {
    return {}
  }
}
// nam yo'lda vaqtlar boshqa: rekordi ham alohida
const recordKey = (carId, length, wet) => (length === TRACK ? carId : `${carId}@${Math.round(length)}`) + (wet ? '~nam' : '')
export const recordOf = (carId, length, track) => records()[recordKey(carId, length, TRACKS[track].wet)] ?? null

/* ── Raqib mashinasining ko'rinishi: har safar boshqacha tuning ── */

const any = (list) => list[Math.floor(Math.random() * list.length)]
const chance = (p) => Math.random() < p
const LETTERS = 'ABCDEFGHJKLMNOPRSTUVXYZ'

function rivalBuild(car, avoid, power) {
  const parts = { ...DEFAULT_BUILD.parts }
  for (const slot of ['front', 'skirts', 'rear', 'spoiler']) {
    const list = partsFor(car, slot)
    if (list.length && chance(0.6)) parts[slot] = any(list).id
  }
  return {
    ...DEFAULT_BUILD, parts,
    paint: any(PAINTS.filter((p) => p.hex !== avoid)).hex,
    finish: any(Object.keys(FINISHES)),
    vinyl: chance(0.35) ? any(Object.keys(VINYLS)) : 'off',
    vinylColor: any(['#eef0f2', '#0b0b0d', '#f2c20f']),
    rim: any(Object.keys(RIMS).filter((r) => r !== 'custom')),
    rimModel: car.wheelKit ? any(Object.keys(RIM_MODELS)) : 'stock',
    tint: any([0, 0.35, 0.7]),
    drop: any([0, 2, 3, 4]),
    neon: chance(0.5),
    neonColor: any(NEON_COLORS).hex,
    power,
    plateRegion: any(['01', '10', '30', '40', '60', '80']),
    plateText: any([...LETTERS]) + String(100 + Math.floor(Math.random() * 900)) + any([...LETTERS]) + any([...LETTERS]),
  }
}

// Raqibning o'z do'koni: Car.jsx uni CarStore orqali oladi. inst — model faylining ikkinchi nusxasi
// (URL oxiridagi #... tarmoqqa bormaydi, lekin alohida sahna bo'lib o'qiladi: ikkita bir xil mashina ham poyga qila oladi)
function rivalStore(carId, i, power) {
  const me = useStore.getState()
  const car = CARS.find((c) => c.id === carId)
  const mine = me.build.paint === 'stock' ? activeCar(me).defaultPaint : me.build.paint
  const build = rivalBuild(car, mine, { ...power, nitro: me.build.power.nitro }) // nitrosi siznikidek: klassga kirmaydi, lekin poygani hal qiladi
  return create(() => ({ carId, build, lights: true, doors: {}, shop: [], screen: 'race', inst: `#raqib${i}` }))
}

/* ── Klass raqiblari ── */

// Mashinaning kuchaytirish variantlari: zavod holatidan hammasi o'rnatilganigacha. Bir marta hisoblanadi (mashinaga ~10 ms)
const pools = new Map()
function variants(id) {
  if (!pools.has(id)) {
    const kind = kindOf(id)
    const most = powerIds(kind).length * 2
    const list = [STOCK_POWER, randomPower(kind, most), ...Array.from({ length: (most - 1) * 3 }, (_, i) => randomPower(kind, 1 + Math.floor(i / 3)))]
    pools.set(id, list.map((power) => ({ power, time: classTime(id, { power }) })))
  }
  return pools.get(id)
}
const myClass = () => {
  const { carId, build } = useStore.getState()
  return classOf(carId, build)
}

/** Shu klassda poyga qila oladigan mashinalar: [{ id, power, time }]. O'z klassingizda kuchi siznikiga yaqin qilib tanlanadi */
function fieldOf(klass) {
  const { carId, build } = useStore.getState()
  const own = klass === myClass()
  const mine = classTime(carId, build)
  return READY_CARS.flatMap(({ id }) => {
    let fit = variants(id).filter((v) => timeClass(v.time) === klass)
    if (own && id === carId) fit = [...fit, { power: build.power, time: mine }] // sizniki bilan bir xil mashina har doim bor
    if (own) fit = fit.sort((a, b) => Math.abs(a.time - mine) - Math.abs(b.time - mine)).slice(0, 3)
    return fit.length ? [{ id, ...any(fit) }] : []
  })
}
// Navbatdagi raqib: hali yo'q mashinalardan; o'z klassingizda — vaqti siznikiga yaqinidan, boshqasida — tasodifiy
function nextRival(field, taken) {
  const { carId, build } = useStore.getState()
  const mine = classTime(carId, build)
  const gap = (c) => Math.abs(c.time / mine - 1)
  const left = field.filter((c) => !taken.includes(c.id))
  const free = left.length ? left : field
  if (timeClass(free[0].time) !== myClass()) return any(free)
  const other = free.filter((c) => c.id !== carId)
  const close = other.filter((c) => gap(c) < 0.035)
  if (close.length) return any(close)
  // teng raqib yo'q: xuddi shu mashina (Matiz — Matiz), u ham band bo'lsa — eng yaqini
  return [...free].sort((a, b) => gap(a) - gap(b))[0]
}
const newRival = (c, i) => ({ id: c.id, store: rivalStore(c.id, i, c.power) })
// Raqiblar ro'yxatini kerakli songacha to'ldiradi: iloji bo'lsa takrorlanmagan mashinalar bilan
function fill(list, players, field) {
  const out = list.slice(0, players - 1)
  while (out.length < players - 1) out.push(newRival(nextRival(field, out.map((r) => r.id)), out.length + 1))
  return out
}

/* ── Jonli holat ── */

const noInput = () => ({ gas: false, shift: false, nos: false })
export const live = {
  n: 0, t: -COUNTDOWN, acc: 0, racers: [], input: noInput(), auto: false,
  inputs: [], // inputs[i](r, t) — i-raqibning kirishi (0 — siz, bo'sh)
  net: null, // onlayn poyga ketayotganda — online.js → connect
  beat: 0, // oxirgi hisob vaqti, performance.now()
  get you() {
    return this.racers[0]
  },
  // chizish uchun: ikki qadam orasidagi silliq qiymatlar (view[i].x, v) va g'ildirak burilishi
  view: Array.from({ length: MAX_PLAYERS }, () => ({ x: 0, v: 0, a: 0, spinF: 0, spinR: 0, pitch: 0, slip: 0, nos: 0, aqua: 0, skid: 0, yaw: 0, sway: 0 })),
  listeners: new Set(), // (hodisa, ma'lumot) → HUD va tovush
}
export const emit = (name, data) => live.listeners.forEach((f) => f(name, data))
export const onRace = (f) => {
  live.listeners.add(f)
  return () => live.listeners.delete(f)
}

/** Mashinalar startda turgan bosqichlar: fizika hisoblanmaydi */
export const idle = (phase) => phase === 'map' || phase === 'setup'

const FREE = { mode: 'erkin' } // kompyuterga qarshi: cheklovsiz

export const useRace = create((set, get) => ({
  phase: 'map',
  online: false, // xonada: karta, raqiblar va startni online.js boshqaradi
  resume: false, // kuchaytirish do'konidan qaytganda karta qayta so'ralmaydi
  ready: false, // hamma mashinalar yuklandi
  laid: false, // karta (trassa) chizishga tayyor
  track: 'karimov', // tracks.js → TRACKS
  length: TRACK, // m
  players: 2, // siz bilan birga nechta mashina
  klass: 'D', // raqiblar klassi: poygaga kirganda — sizniki, xohlasangiz boshqasi (klass.js)
  field: [], // shu klassdagi raqiblar: [{ id, power, time }]
  rule: FREE, // onlayn xona qoidasi (modes.js → raceCar): server ham mashinalarni shu bilan hisoblaydi
  own: null, // "Teng mashina" xonasida o'z mashinangiz o'rniga chiqadigani: { id, store, key } (online.js); odatda null — garajdagisi
  rivals: [], // [{ id, store }] — store: raqib do'koni (zustand); onlayn yana: who, name, key (online.js)
  level: 'orta',
  auto: false,
  camera: 0,
  result: null,

  enter: () => {
    set((s) => ({ online: false, rule: FREE, own: null, phase: s.resume ? 'setup' : 'map' })) // resume bu yerda o'chirilmaydi: StrictMode enter() ni ikki marta chaqiradi
    get().setKlass(myClass())
  },
  setKlass: (klass) => {
    set({ klass, field: fieldOf(klass) })
    get().setRivals([])
  },
  // birinchi raqibni siz tanlaysiz, qolganlari tasodifiy
  setRival: (id) => get().setRivals([newRival(get().field.find((c) => c.id === id), 1), ...get().rivals.slice(1)]),
  // tanlangan mashina qoladi, tuningi va qolgan raqiblar boshqa bo'ladi
  shuffle: () => {
    const field = fieldOf(get().klass)
    set({ field })
    get().setRivals([newRival(field.find((c) => c.id === get().rivals[0].id), 1)])
  },
  setPlayers: (players) => players !== get().players && (set({ players }), get().setRivals(get().rivals)),
  setRivals: (list) => {
    set((s) => ({ rivals: fill(list, s.players, s.field), ready: false }))
    get().reset(idle(get().phase) ? get().phase : 'setup')
  },
  setTrack: (track) => {
    set({ track })
    get().setPlayers(Math.min(get().players, TRACKS[track].max))
    get().reset(get().phase) // quruq yoki nam yo'l: poygachilar shu kartaga moslanadi
  },
  setLength: (length) => {
    set({ length })
    get().reset('setup')
  },
  setReady: (ready) => set({ ready }),
  setLevel: (level) => set({ level }),
  setAuto: (auto) => set({ auto }),
  nextCamera: () => set((s) => ({ camera: (s.camera + 1) % 3 })),

  // Hamma mashinalar start chizig'iga qaytadi
  reset: (phase) => {
    const me = driven()
    const { rivals, length, track, rule } = get()
    live.racers = [me, ...rivals.map((r) => r.store.getState())].map(({ carId, build }) => {
      const it = raceCar(rule, { car: carId, build })
      return createRacer(specOf(it.car, it.build), length, !!TRACKS[track].wet)
    })
    before = null
    live.net = null
    live.n = 0
    live.t = -COUNTDOWN
    live.acc = 0
    live.input = { ...live.input, shift: false }
    for (const v of live.view) Object.assign(v, { x: 0, v: 0, a: 0, pitch: 0, slip: 0, nos: 0, aqua: 0, skid: 0, yaw: 0, sway: 0 })
    set({ phase, result: null })
  },
  start: () => {
    if (!get().ready || !get().laid) return
    set({ resume: false })
    get().reset('count')
    live.auto = get().auto
    live.inputs = live.racers.map((r, i) => {
      const plan = i && aiPlan(r.spec, LEVELS[get().level], Math.random)
      return i ? (me, t) => aiInput(plan, me, t) : null
    })
    emit('count')
  },
  setup: () => get().reset('setup'),
  openMap: () => {
    set({ resume: false })
    get().reset('map')
  },
}))

/** Poygadagi mashinam holati: { carId, build, … } */
export const driven = () => (useRace.getState().own?.store ?? useStore).getState()
/** ... va uning sozlamasi (data.js), React uchun */
export function useRaceCar() {
  const id = useRace((s) => s.own?.id)
  const car = useActiveCar()
  return id ? CARS.find((c) => c.id === id) : car
}

/* ── Har kadrda ── */

const snap = () => live.racers.map((r) => ({ x: r.x, v: r.v }))
let before = null

// Eng yaxshi vaqt saqlanadi (onlayn poygada ham)
function saveBest(you) {
  const key = recordKey(driven().carId, you.track, you.wet)
  const was = records()[key] ?? null
  const record = was === null || you.finish < was
  if (record)
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...records(), [key]: you.finish }))
    } catch {}
  return { record, was, best: record ? you.finish : was }
}

function finishRace() {
  const { you } = live
  const best = saveBest(you)
  // onlayn: o'rinni server aytadi (online.js → judge)
  if (live.net) return useRace.setState({ phase: 'result', result: { online: true, ...best } })
  // raqib hali yetib kelmagan bo'lsa — vaqti oxirigacha hisoblab olinadi (fizika aniq, natija o'zgarmaydi)
  const others = live.racers.slice(1).map((r, i) => (r.finish === null ? runOut(r, live.inputs[i + 1], live.t) : r))
  const info = (r) => ({ finish: r.finish, t100: r.t100, t402: r.t402, trap: r.trap, react: r.react, start: r.start, shifts: r.shifts })
  const place = 1 + others.filter((r) => r.finish <= you.finish).length
  useRace.setState({ phase: 'result', result: { place, you: info(you), rivals: others.map(info), ...best } })
  emit('result', place === 1)
}

// Bir qadamda nima o'zgargani: uzatma almashtirish va ko'lmak
const mark = () => live.racers.map((r) => ({ gear: r.gear, aqua: r.aqua > 0 }))
function changes(old) {
  live.racers.forEach((r, i) => r.aqua > 0 && !old[i].aqua && emit('puddle', i))
  live.racers.forEach((r, i) => {
    if (r.finish !== null || r.gear <= old[i].gear) return
    if (i) emit('rivalShift', i)
    else emit('shift', live.auto ? null : r.shifts.at(-1))
  })
}

export function tick(dt) {
  const { phase } = useRace.getState()
  const { you, racers, view, net } = live
  live.beat = performance.now()
  if (!you) return
  const run = !idle(phase)
  if (run) {
    if (net) {
      const old = mark()
      net.rivals()
      changes(old)
      live.acc = net.now() - live.t // vaqt hammada bitta: ekran qotib qolsa ham poyga kutmaydi
    } else live.acc += Math.min(dt, 0.1) // oyna yashirilib qaytilsa — poyga sakramaydi, to'xtab turgandek bo'ladi
    before ??= snap()
    while (live.acc >= DT) {
      before = snap()
      const { launched, finish } = you
      const old = mark()
      const t0 = live.t
      const mine = live.auto ? { ...live.input, shift: autoShift(you) } : live.input
      net?.input(live.n, mine)
      if (net) step(you, mine, t0)
      else racers.forEach((r, i) => step(r, i ? live.inputs[i](r, t0) : mine, t0))
      live.input.shift = false
      live.t = tickTime(++live.n)
      live.acc -= DT
      for (let n = 3; n > 0; n--) if (t0 < -n && live.t >= -n) emit('beep', n)
      if (t0 < 0 && live.t >= 0) {
        useRace.setState({ phase: 'run' })
        emit('go')
      }
      if (!launched && you.launched) emit('start', you.start)
      changes(old)
      // onlaynda o'rin hali noma'lum (null): raqibning yozuvi yo'lda bo'lishi mumkin
      if (finish === null && you.finish !== null) emit('finish', net ? null : racers.filter((r) => r.finish !== null && r.finish <= you.finish).length)
    }
    net?.send(live.n)
    if (you.finish !== null && phase === 'run' && live.t > you.finish + 1.6) finishRace()
  } else before = null

  const k = live.acc / DT
  racers.forEach((r, i) => {
    const w = view[i]
    const b = before?.[i]
    const far = net?.runs[i - 1]
    w.x = far ? far.x : b && run ? b.x + (r.x - b.x) * k : r.x
    w.v = far ? far.v : b && run ? b.v + (r.v - b.v) * k : r.v
    const roll = (w.v / r.spec.radius) * dt
    const skid = r.launched ? r.slip * 38 * dt : 0
    w.spinF -= roll + (r.spec.drive !== 'rwd' ? skid : 0)
    w.spinR -= roll + (r.spec.drive !== 'fwd' ? skid : 0)
    // tezlanishda mashina orqasiga cho'kadi, almashtirishda va tormozda oldinga engashadi
    const want = r.launched ? Math.max(-0.02, Math.min(0.024, r.a * 0.0024)) : r.rpm > r.spec.idle * 1.3 ? Math.sin(live.t * 60) * 0.0012 : 0
    w.pitch += (want - w.pitch) * Math.min(1, dt * 7)
    w.slip += (r.slip - w.slip) * Math.min(1, dt * 10)
    w.nos += ((r.nosOn ? 1 : 0) - w.nos) * Math.min(1, dt * 14)
    w.a = r.a
    if (!r.wet) return
    // nam yo'l: sachragan suv sekin bosiladi; shataksiragan mashinaning orqasi chayqaladi, lekin polosasidan chiqmaydi
    w.aqua = Math.max(r.aqua, w.aqua - dt * 2.6)
    w.skid += (r.skid - w.skid) * Math.min(1, dt * 9)
    const loose = Math.min(1, w.skid * (r.spec.drive === 'fwd' ? 0.55 : 1) + r.aqua * 0.5) * Math.min(1, w.v / 6)
    const s = live.t * 1.9 + i * 2.1
    w.yaw += (loose * (Math.sin(s * 2.7) * 0.034 + Math.sin(s * 4.3) * 0.014) - w.yaw) * Math.min(1, dt * 6)
    w.sway += (loose * Math.sin(s * 2.1 + 0.7) * 0.2 - w.sway) * Math.min(1, dt * 3)
  })
}

/* ── Boshqaruv ── */

const GAS = new Set(['ArrowUp', 'KeyW'])
const SHIFT = new Set(['Space', 'ArrowRight', 'KeyD'])
const NOS = new Set(['ShiftLeft', 'ShiftRight', 'KeyN'])

export function bindKeys() {
  const set = (e, on) => {
    const { phase, nextCamera } = useRace.getState()
    if (phase !== 'count' && phase !== 'run') return false
    if (GAS.has(e.code)) live.input.gas = on
    else if (NOS.has(e.code)) live.input.nos = on
    else if (SHIFT.has(e.code)) live.input.shift ||= on && !e.repeat && phase === 'run'
    else if (e.code === 'KeyC') on && !e.repeat && nextCamera()
    else return false
    return true
  }
  const down = (e) => set(e, true) && e.preventDefault()
  const up = (e) => {
    // tugma poyga tugagach qo'yib yuborilsa ham gaz "yopishib" qolmasin
    if (GAS.has(e.code)) live.input.gas = false
    if (NOS.has(e.code)) live.input.nos = false
  }
  const clear = () => Object.assign(live.input, noInput())
  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', clear)
  return () => {
    clear()
    window.removeEventListener('keydown', down)
    window.removeEventListener('keyup', up)
    window.removeEventListener('blur', clear)
  }
}

if (import.meta.env.DEV) window.__race = { useRace, live }
