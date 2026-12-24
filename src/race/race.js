import { create } from 'zustand'
import { CARS, DEFAULT_BUILD, FINISHES, NEON_COLORS, PAINTS, RIMS, RIM_MODELS, VINYLS } from '../data'
import { partsFor } from '../parts'
import { activeCar, useStore } from '../store'
import { LEVELS, MATCH, specOf } from './specs'
import { DT, aiInput, aiPlan, autoShift, createRacer, runOut, step } from './sim'

// ─────────────────────────────────────────────────────────────────────────────
//  Poyga holati.
//    useRace — React uchun (bosqich, raqib, natija): kam o'zgaradi
//    live    — har kadrda o'zgaradigan jonli holat (fizika, vaqt, boshqaruv): React'siz o'qiladi
//  Bosqichlar: setup (raqib tanlash) → count (3-2-1) → run → result
//
//  Onlayn uchun: raqibning kirishi faqat live.rivalInput(r, t) orqali olinadi. Hozir u — kompyuter rejasi.
// ─────────────────────────────────────────────────────────────────────────────

export const COUNTDOWN = 3.6 // s, yashil chiroqgacha
const KEY = 'uz-poyga-rekord'
export const READY_CARS = CARS.filter((c) => c.url)

const records = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {}
  } catch {
    return {}
  }
}
export const recordOf = (carId) => records()[carId] ?? null

/* ── Raqib mashinasining ko'rinishi: har safar boshqacha tuning ── */

const any = (list) => list[Math.floor(Math.random() * list.length)]
const chance = (p) => Math.random() < p
const LETTERS = 'ABCDEFGHJKLMNOPRSTUVXYZ'

function rivalBuild(car, avoid) {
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
    plateRegion: any(['01', '10', '30', '40', '60', '80']),
    plateText: any([...LETTERS]) + String(100 + Math.floor(Math.random() * 900)) + any([...LETTERS]) + any([...LETTERS]),
  }
}

// Raqibning o'z do'koni: Car.jsx uni CarStore orqali oladi. inst — model faylining ikkinchi nusxasi
// (URL oxiridagi #... tarmoqqa bormaydi, lekin alohida sahna bo'lib o'qiladi: ikkita bir xil mashina ham poyga qila oladi)
function rivalStore(carId) {
  const me = useStore.getState()
  const car = CARS.find((c) => c.id === carId)
  const mine = me.build.paint === 'stock' ? activeCar(me).defaultPaint : me.build.paint
  const build = rivalBuild(car, mine)
  return create(() => ({ carId, build, lights: true, doors: {}, shop: [], screen: 'race', inst: '#raqib' }))
}

/* ── Jonli holat ── */

const noInput = () => ({ gas: false, shift: false, nos: false })
export const live = {
  t: -COUNTDOWN, acc: 0, you: null, rival: null, input: noInput(), auto: false,
  rivalInput: () => noInput(),
  // chizish uchun: ikki qadam orasidagi silliq qiymatlar (view[i].x, v) va g'ildirak burilishi
  view: [0, 1].map(() => ({ x: 0, v: 0, a: 0, spinF: 0, spinR: 0, pitch: 0, slip: 0, nos: 0 })),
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

export const useRace = create((set, get) => ({
  phase: 'setup',
  ready: false, // ikkala mashina ham yuklandi
  rivalId: null,
  rival: null, // raqib do'koni (zustand)
  level: 'orta',
  auto: false,
  camera: 0,
  result: null,

  enter: () => {
    get().setRival(firstRival())
    get().reset('setup')
  },
  setRival: (rivalId) => {
    set({ rivalId, rival: rivalStore(rivalId), ready: false })
    get().reset('setup')
  },
  setReady: (ready) => set({ ready }),
  setLevel: (level) => set({ level }),
  setAuto: (auto) => set({ auto }),
  nextCamera: () => set((s) => ({ camera: (s.camera + 1) % 3 })),

  // Ikkala mashina start chizig'iga qaytadi
  reset: (phase) => {
    live.you = createRacer(specOf(useStore.getState().carId))
    live.rival = createRacer(specOf(get().rivalId))
    live.t = -COUNTDOWN
    live.acc = 0
    live.input = { ...live.input, shift: false }
    for (const v of live.view) Object.assign(v, { x: 0, v: 0, a: 0, pitch: 0, slip: 0, nos: 0 })
    set({ phase, result: null })
  },
  start: () => {
    if (!get().ready) return
    get().reset('count')
    live.auto = get().auto
    const plan = aiPlan(live.rival.spec, LEVELS[get().level], Math.random)
    live.rivalInput = (r, t) => aiInput(plan, r, t)
    emit('count')
  },
  setup: () => get().reset('setup'),
}))

/* ── Har kadrda ── */

const snap = (r) => ({ x: r.x, v: r.v })
let before = null

function finishRace() {
  const { you, rival } = live
  const carId = useStore.getState().carId
  // raqib hali yetib kelmagan bo'lsa — vaqti oxirigacha hisoblab olinadi (fizika aniq, natija o'zgarmaydi)
  const other = rival.finish === null ? runOut(rival, live.rivalInput, live.t) : rival
  const best = recordOf(carId)
  const record = best === null || you.finish < best
  if (record)
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...records(), [carId]: you.finish }))
    } catch {}
  const info = (r) => ({ finish: r.finish, t100: r.t100, t402: r.t402, trap: r.trap, react: r.react, start: r.start, shifts: r.shifts })
  const win = you.finish < other.finish
  useRace.setState({ phase: 'result', result: { win, you: info(you), rival: info(other), record, best: record ? you.finish : best, was: best } })
  emit('result', win)
}

export function tick(dt) {
  const { phase } = useRace.getState()
  const { you, rival, view } = live
  if (!you || !rival) return
  if (phase !== 'setup') {
    live.acc += Math.min(dt, 0.1) // oyna yashirilib qaytilsa — poyga sakramaydi, to'xtab turgandek bo'ladi
    before ??= [snap(you), snap(rival)]
    while (live.acc >= DT) {
      before = [snap(you), snap(rival)]
      const old = { gear: you.gear, launched: you.launched, finish: you.finish, rgear: rival.gear, rl: rival.launched }
      const t0 = live.t
      const mine = live.auto ? { ...live.input, shift: autoShift(you) } : live.input
      step(you, mine, t0)
      step(rival, live.rivalInput(rival, t0), t0)
      live.input.shift = false
      live.t += DT
      live.acc -= DT
      for (let n = 3; n > 0; n--) if (t0 < -n && live.t >= -n) emit('beep', n)
      if (t0 < 0 && live.t >= 0) {
        useRace.setState({ phase: 'run' })
        emit('go')
      }
      if (!old.launched && you.launched) emit('start', you.start)
      if (you.finish === null && you.gear > old.gear) emit('shift', live.auto ? null : you.shifts.at(-1))
      if (rival.finish === null && rival.gear > old.rgear) emit('rivalShift')
      if (old.finish === null && you.finish !== null) emit('finish', rival.finish === null)
    }
    if (you.finish !== null && phase === 'run' && live.t > you.finish + 1.6) finishRace()
  } else before = null

  const k = live.acc / DT
  ;[you, rival].forEach((r, i) => {
    const w = view[i]
    const b = before?.[i]
    w.x = b && phase !== 'setup' ? b.x + (r.x - b.x) * k : r.x
    w.v = b && phase !== 'setup' ? b.v + (r.v - b.v) * k : r.v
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
