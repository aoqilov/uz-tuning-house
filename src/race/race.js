import { create } from 'zustand'
import { CARS, DEFAULT_BUILD, FINISHES, NEON_COLORS, PAINTS, RIMS, RIM_MODELS, VINYLS } from '../data'
import { partsFor } from '../parts'
import { activeCar, useStore } from '../store'
import { randomPower, stageCount } from './power'
import { LEVELS, MATCH, kindOf, specOf } from './specs'
import { DT, TRACK, aiInput, aiPlan, autoShift, createRacer, runOut, step } from './sim'
import { MAX_PLAYERS, TRACKS } from './tracks'

// ─────────────────────────────────────────────────────────────────────────────
//  Poyga holati.
//    useRace — React uchun (bosqich, raqib, natija): kam o'zgaradi
//    live    — har kadrda o'zgaradigan jonli holat (fizika, vaqt, boshqaruv): React'siz o'qiladi
//  Bosqichlar: map (karta tanlash) → setup (raqib tanlash) → count (3-2-1) → run → result
//
//  2–4 mashina: racers[0] — siz, qolganlari — raqiblar.
//  Onlayn uchun: har bir raqibning kirishi faqat live.inputs[i](r, t) orqali olinadi. Hozir u — kompyuter rejasi.
// ─────────────────────────────────────────────────────────────────────────────

export const COUNTDOWN = 3.6 // s, yashil chiroqgacha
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

function rivalBuild(car, avoid, stages) {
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
    power: randomPower(kindOf(car.id), stages),
    plateRegion: any(['01', '10', '30', '40', '60', '80']),
    plateText: any([...LETTERS]) + String(100 + Math.floor(Math.random() * 900)) + any([...LETTERS]) + any([...LETTERS]),
  }
}

// Raqibning o'z do'koni: Car.jsx uni CarStore orqali oladi. inst — model faylining ikkinchi nusxasi
// (URL oxiridagi #... tarmoqqa bormaydi, lekin alohida sahna bo'lib o'qiladi: ikkita bir xil mashina ham poyga qila oladi)
function rivalStore(carId, i) {
  const me = useStore.getState()
  const car = CARS.find((c) => c.id === carId)
  const mine = me.build.paint === 'stock' ? activeCar(me).defaultPaint : me.build.paint
  // raqib ham siznikidek ko'p qism bilan kuchaytirilgan: tuning qilgan sari raqib ham kuchayadi
  const build = rivalBuild(car, mine, stageCount(me.build.power, kindOf(me.carId)))
  return create(() => ({ carId, build, lights: true, doors: {}, shop: [], screen: 'race', inst: `#raqib${i}` }))
}
const newRival = (id, i) => ({ id, store: rivalStore(id, i) })
// Raqiblar ro'yxatini kerakli songacha to'ldiradi: iloji bo'lsa takrorlanmagan mashinalar bilan
function fill(list, players) {
  const out = list.slice(0, players - 1)
  while (out.length < players - 1) {
    const used = new Set([useStore.getState().carId, ...out.map((r) => r.id)])
    const free = READY_CARS.filter((c) => !used.has(c.id))
    out.push(newRival(any(free.length ? free : READY_CARS).id, out.length + 1))
  }
  return out
}

/* ── Jonli holat ── */

const noInput = () => ({ gas: false, shift: false, nos: false })
export const live = {
  t: -COUNTDOWN, acc: 0, racers: [], input: noInput(), auto: false,
  inputs: [], // inputs[i](r, t) — i-raqibning kirishi (0 — siz, bo'sh)
  get you() {
    return this.racers[0]
  },
  // chizish uchun: ikki qadam orasidagi silliq qiymatlar (view[i].x, v) va g'ildirak burilishi
  view: Array.from({ length: MAX_PLAYERS }, () => ({ x: 0, v: 0, a: 0, spinF: 0, spinR: 0, pitch: 0, slip: 0, nos: 0, aqua: 0, skid: 0, yaw: 0, sway: 0 })),
  listeners: new Set(), // (hodisa, ma'lumot) → HUD va tovush
}
const emit = (name, data) => live.listeners.forEach((f) => f(name, data))
export const onRace = (f) => {
  live.listeners.add(f)
  return () => live.listeners.delete(f)
}

const firstRival = () => {
  const id = useStore.getState().carId
  return MATCH[id] ?? id
}

/** Mashinalar startda turgan bosqichlar: fizika hisoblanmaydi */
export const idle = (phase) => phase === 'map' || phase === 'setup'

export const useRace = create((set, get) => ({
  phase: 'map',
  resume: false, // kuchaytirish do'konidan qaytganda karta qayta so'ralmaydi
  ready: false, // hamma mashinalar yuklandi
  laid: false, // karta (trassa) chizishga tayyor
  track: 'karimov', // tracks.js → TRACKS
  length: TRACK, // m
  players: 2, // siz bilan birga nechta mashina
  rivals: [], // [{ id, store }] — store: raqib do'koni (zustand)
  level: 'orta',
  auto: false,
  camera: 0,
  result: null,

  enter: () => {
    set((s) => ({ phase: s.resume ? 'setup' : 'map' })) // resume bu yerda o'chirilmaydi: StrictMode enter() ni ikki marta chaqiradi
    get().setRival(firstRival())
  },
  // birinchi raqibni siz tanlaysiz, qolganlari tasodifiy
  setRival: (id) => get().setRivals([newRival(id, 1), ...get().rivals.slice(1)]),
  shuffle: () => get().setRivals([newRival(get().rivals[0].id, 1)]),
  setPlayers: (players) => players !== get().players && (set({ players }), get().setRivals(get().rivals)),
  setRivals: (list) => {
    set((s) => ({ rivals: fill(list, s.players), ready: false }))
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
    const me = useStore.getState()
    const { rivals, length, track } = get()
    live.racers = [specOf(me.carId, me.build), ...rivals.map((r) => specOf(r.id, r.store.getState().build))].map((spec) => createRacer(spec, length, !!TRACKS[track].wet))
    before = null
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

/* ── Har kadrda ── */

const snap = () => live.racers.map((r) => ({ x: r.x, v: r.v }))
let before = null

function finishRace() {
  const { you } = live
  const key = recordKey(useStore.getState().carId, you.track, you.wet)
  // raqib hali yetib kelmagan bo'lsa — vaqti oxirigacha hisoblab olinadi (fizika aniq, natija o'zgarmaydi)
  const others = live.racers.slice(1).map((r, i) => (r.finish === null ? runOut(r, live.inputs[i + 1], live.t) : r))
  const best = records()[key] ?? null
  const record = best === null || you.finish < best
  if (record)
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...records(), [key]: you.finish }))
    } catch {}
  const info = (r) => ({ finish: r.finish, t100: r.t100, t402: r.t402, trap: r.trap, react: r.react, start: r.start, shifts: r.shifts })
  const place = 1 + others.filter((r) => r.finish <= you.finish).length
  useRace.setState({ phase: 'result', result: { place, you: info(you), rivals: others.map(info), record, best: record ? you.finish : best, was: best } })
  emit('result', place === 1)
}

export function tick(dt) {
  const { phase } = useRace.getState()
  const { you, racers, view } = live
  if (!you) return
  const run = !idle(phase)
  if (run) {
    live.acc += Math.min(dt, 0.1) // oyna yashirilib qaytilsa — poyga sakramaydi, to'xtab turgandek bo'ladi
    before ??= snap()
    while (live.acc >= DT) {
      before = snap()
      const old = { launched: you.launched, finish: you.finish, gears: racers.map((r) => r.gear), aqua: racers.map((r) => r.aqua > 0) }
      const t0 = live.t
      const mine = live.auto ? { ...live.input, shift: autoShift(you) } : live.input
      racers.forEach((r, i) => step(r, i ? live.inputs[i](r, t0) : mine, t0))
      live.input.shift = false
      live.t += DT
      live.acc -= DT
      for (let n = 3; n > 0; n--) if (t0 < -n && live.t >= -n) emit('beep', n)
      if (t0 < 0 && live.t >= 0) {
        useRace.setState({ phase: 'run' })
        emit('go')
      }
      if (!old.launched && you.launched) emit('start', you.start)
      racers.forEach((r, i) => r.aqua > 0 && !old.aqua[i] && emit('puddle', i))
      racers.forEach((r, i) => {
        if (r.finish !== null || r.gear <= old.gears[i]) return
        if (i) emit('rivalShift', i)
        else emit('shift', live.auto ? null : r.shifts.at(-1))
      })
      if (old.finish === null && you.finish !== null) emit('finish', racers.filter((r) => r.finish !== null && r.finish <= you.finish).length)
    }
    if (you.finish !== null && phase === 'run' && live.t > you.finish + 1.6) finishRace()
  } else before = null

  const k = live.acc / DT
  racers.forEach((r, i) => {
    const w = view[i]
    const b = before?.[i]
    w.x = b && run ? b.x + (r.x - b.x) * k : r.x
    w.v = b && run ? b.v + (r.v - b.v) * k : r.v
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
