import { create } from 'zustand'
import { CARS, DEFAULT_BUILD, PAINTS } from '../data'
import { myId, useRoom } from '../net/room'
import { clockGap, listen, say } from '../net/socket'
import { safeBuild, useStore } from '../store'
import { advance, createLog, createRun, feed, record, tickAt, view } from './netsim'
import { emit, live, tick, useRace } from './race'
import { DT } from './sim'

// ─────────────────────────────────────────────────────────────────────────────
//  Onlayn poyga: xona (net/room.js) → sahna, birga start, raqiblarning yurishi, natija.
//  O'z mashinangiz odatdagidek shu yerda hisoblanadi, faqat vaqt server soatidan olinadi. Raqiblar — tarmoqdan kelgan tugmalar
//  yozuvidan (netsim.js); hali yetib kelmagan ulushi taxmin qilinadi, taxmin xato chiqsa mashina joyiga silliq suriladi.
// ─────────────────────────────────────────────────────────────────────────────

/* ── Xona → sahna ── faqat startda turganda; poyga ketayotganda kutadi ── */

let shown = '' // sahnada turgan holat
const stateOf = (room) => `${room?.code}~${room?.rev}`
let timer = 0

// "Teng mashina": hammaga xona egasi tanlagan mashina, zavod holatida. O'zinikidan faqat rangi va nomeri o'tadi.
// Rang takrorlansa, keyingi odamga boshqasi beriladi: kim kimligi ko'rinsin (hammada bir xil tartibda, demak bir xil ranglar)
function dress(room) {
  if (room.mode !== 'teng') return room.members
  const factory = CARS.find((c) => c.id === room.car).defaultPaint
  const used = new Set()
  return room.members.map((m) => {
    const { paint: own, finish, plateType, plateRegion, plateText } = safeBuild(m.build)
    const hex = (p) => (p === 'stock' ? factory : p).toLowerCase()
    const paint = used.has(hex(own)) ? PAINTS.find((p) => !used.has(hex(p.hex))).hex : own
    used.add(hex(paint))
    return { ...m, car: room.car, build: { ...DEFAULT_BUILD, paint, finish, plateType, plateRegion, plateText } }
  })
}
const lookOf = (m) => JSON.stringify([m.car, m.build])
// slot: 0 — o'zim (faqat "Teng mashina" da), 1–3 — raqiblar
function rival(m, slot) {
  const store = create(() => ({ carId: m.car, build: safeBuild(m.build), lights: true, doors: {}, shop: [], screen: 'race', inst: slot ? `#raqib${slot}` : '' }))
  return { id: m.car, who: m.id, name: m.first, slot, look: lookOf(m), key: `${m.id}|${shown}`, store }
}
function sync() {
  const { room } = useRoom.getState()
  const s = useRace.getState()
  if (!room || !s.online || s.phase !== 'setup') return
  if (stateOf(room) !== shown) {
    shown = stateOf(room)
    const all = dress(room)
    const others = all.filter((m) => m.id !== myId())
    const me = room.mode === 'teng' ? all.find((m) => m.id === myId()) : null
    const own = me && (s.own?.look === lookOf(me) ? s.own : rival(me, 0))
    // o'zgarmagan raqib qayta yuklanmaydi
    const kept = others.map((m) => s.rivals.find((r) => r.who === m.id && r.look === lookOf(m)))
    const free = [1, 2, 3].filter((n) => !kept.some((r) => r?.slot === n))
    const rivals = others.map((m, i) => kept[i] ?? rival(m, free.shift()))
    useRace.setState({ track: room.track, length: room.length, players: rivals.length + 1, own, rivals })
    useRace.getState().reset('setup')
    return // reset holatni o'zgartirdi: sync qayta chaqiriladi
  }
  // Hammasi yuklandimi: sahna yangi mashinalarni ko'rib ulgurishi uchun bir oz kutib, keyin aytiladi
  clearTimeout(timer)
  if (!s.ready || !s.laid || room.members.find((m) => m.id === myId())?.loaded) return
  const [was, loaded] = [shown, room.rev]
  timer = setTimeout(() => {
    const now = useRace.getState()
    if (now.online && now.phase === 'setup' && now.ready && now.laid && shown === was) say('room.me', { loaded })
  }, 400)
}
useRace.subscribe(sync)
useRoom.subscribe((s, was) => {
  if (s.room) sync()
  else if (was.room && useRace.getState().online) {
    // xonadan chiqildi yoki chiqarildi
    useRace.setState({ online: false })
    useStore.getState().closeRace()
  }
  if (s.board !== was.board) judge()
})

/** Poyga ekrani xona bilan ochildi */
export function openLobby() {
  shown = ''
  live.net = null
  useRace.setState({ online: true, phase: 'setup', resume: false, result: null })
  sync()
}
export function quitRace() {
  say('room.quit')
  useRace.getState().reset('setup')
}

/* ── Poyga ── */

listen('go', ({ r, at }) => {
  const s = useRace.getState()
  if (!s.online || s.phase !== 'setup' || stateOf(useRoom.getState().room) !== shown) return say('room.quit')
  useRace.setState({ rule: useRoom.getState().room })
  s.reset('count')
  useRoom.setState({ board: null })
  live.auto = s.auto
  live.net = connect(r, at - clockGap(), useRace.getState().rivals)
  emit('count')
})
listen('in', ({ id, r, list, n }) => live.net?.r === r && live.net.hear(id, list, n))
listen('open', () => live.net?.again())

function connect(r, at, rivals) {
  const log = createLog()
  const runs = rivals.map(({ who }, i) => ({ who, run: createRun(live.racers[i + 1]), fresh: false, off: 0, x: 0, v: 0 }))
  let sent = 0
  let said = 0
  let last = 0
  return {
    r, runs,
    over: false, // server natijamni hisoblab bo'ldi
    heard: false,
    now: () => (performance.now() - at) / 1000,
    input: (n, input) => record(log, n, input),
    hear(id, list, n) {
      const o = runs.find((x) => x.who === id)
      if (!o || !feed(o.run, list, n)) return
      advance(o.run, o.run.want)
      o.fresh = true
    },
    // raqiblarning shu lahzadagi holati
    rivals() {
      const t = this.now()
      const n = tickAt(t)
      const dt = t - last
      last = t
      runs.forEach((o, i) => {
        if (o.run.racer.finish !== null) advance(o.run, n)
        const { r, x } = view(o.run, n, t)
        // yangi xabar taxminni o'zgartirsa, mashina sakramaydi: farq (off) sekin yo'qoladi
        if (o.fresh) o.off = o.x + o.v * dt - x
        if (Math.abs(o.off) > 8) o.off = 0
        o.off *= Math.exp(-dt * 5)
        o.fresh = false
        o.x = x + o.off
        o.v = r.v
        live.racers[i + 1] = r
      })
    },
    send(n) {
      const now = performance.now()
      if (this.over || now - said < (log.list.length > sent ? 15 : 50)) return
      if (!say('in', { r, n, list: log.list.slice(sent) })) return
      sent = log.list.length
      said = now
    },
    again: () => (sent = 0), // aloqa uzilganda yo'lda yo'qolgani bo'lishi mumkin: hammasi qayta yuboriladi
  }
}
// oyna yashirilsa brauzer kadr chizmaydi: poyga hisobi baribir to'xtamasin, raqiblar kutib qolmasin
setInterval(() => live.net && performance.now() - live.beat > 300 && tick(DT), 250)

// Serverdan natija keldi
export function judge() {
  const { net } = live
  const { board } = useRoom.getState()
  const mine = net && board?.r === net.r && board.list.find((x) => x.id === myId())
  if (!mine) return
  net.over = mine.out || mine.finish !== null
  const { phase } = useRace.getState()
  if (mine.out && (phase === 'count' || phase === 'run')) useRace.setState({ phase: 'result', result: { online: true } })
  if (useRace.getState().phase !== 'result' || net.heard || !(mine.out || mine.place)) return
  net.heard = true
  emit('result', mine.place === 1)
}
