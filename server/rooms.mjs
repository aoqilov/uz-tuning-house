import { randomBytes } from 'node:crypto'
import { LIMITS, MODES, fits, raceCar } from '../src/race/modes.js'
import { advance, createRun, feed, tickAt, tickTime } from '../src/race/netsim.js'
import { COUNTDOWN, createRacer } from '../src/race/sim.js'
import { KNOWN, specOf } from '../src/race/specs.js'
import { LENGTHS, MAX_PLAYERS, TRACKS } from '../src/race/tracks.js'
import { Refusal } from './auth.mjs'

// ─────────────────────────────────────────────────────────────────────────────
//  Poyga xonalari (faqat xotirada): chaqirish, yig'ilish, birga start, natija.
//  Poyga: server yashil chiroq vaqtini (at) aytadi. O'yinchilardan tugmalar yozuvi keladi (t: 'in'), server uni raqiblarga uzatadi
//  va o'zida ham hisoblaydi (netsim.js). Natija — faqat serverning hisobi: o'yinchi yuborgan vaqtga ishonilmaydi.
//
//  Qoidasi (kim qaysi mashinada, room.set bilan tanlanadi) — src/race/modes.js
//
//  o'yin → server: room.new, room.ask, room.join, room.no, room.out, room.me, room.set, room.go, room.kick, room.quit, room.back, in, time
//  server → o'yin: room (to'liq holat yoki null), ask (taklif), unask (taklif yopildi), go (start), in, board (natija), time, err, note
// ─────────────────────────────────────────────────────────────────────────────

const EARLY = 12 // qadam: soatlar farqi. Bundan oldinga o'tib ketgan yozuv vaqti kelguncha kutadi
const NOBODY = { ws: null }

export function createRooms({ friends, tabs, card, canRace = () => true, clock = () => performance.now(), waits }) {
  // away — aloqa uzilgan odam kutiladi, ask — taklif muddati, lead — start oldidan zaxira, tail — birinchi marradan keyin qolganlarga, race — eng uzoq poyga; ms
  const W = { away: 15_000, ask: 60_000, lead: 800, tail: 30_000, race: 120_000, ...waits }
  const rooms = new Map() // kod → xona
  const where = new Map() // odam → xona

  const send = (ws, m) => ws?.readyState === 1 && ws.send(JSON.stringify(m))
  const roomOf = (id) => {
    const room = where.get(id)
    if (!room) throw new Refusal(404, 'room', 'Siz poyga xonasida emassiz.')
    return room
  }
  const tell = (room) => {
    const view = {
      code: room.code, host: room.host, track: room.track, length: room.length, mode: room.mode, klass: room.klass, car: room.car, rev: room.rev, racing: !!room.round,
      members: [...room.members.values()].map(({ id, first, last, car, build, here, loaded, ready, ws }) => ({ id, first, last, car, build, here, loaded: loaded === room.rev, ready, online: !!ws })),
    }
    for (const m of room.members.values()) send(m.ws, { t: 'room', room: view })
  }
  // taklif javob olgach yoki xona yopilgach, odamning hamma oynalarida yopiladi
  const unask = (room, id) => {
    if (room.asked.delete(id)) for (const tab of tabs(id) ?? []) send(tab, { t: 'unask', room: room.code })
  }
  const maxOf = (room) => Math.min(MAX_PLAYERS, TRACKS[room.track].max)

  /* ── xonaga kirish va chiqish ── */

  function checkCar({ car, build }) {
    if (!KNOWN.includes(car) || !canRace(car) || !build || typeof build !== 'object' || JSON.stringify(build).length > 6000) throw new Refusal(400, 'car', "Mashina ma'lumoti noto'g'ri.")
    try {
      specOf(car, build)
    } catch {
      throw new Refusal(400, 'car', "Mashina ma'lumoti noto'g'ri.")
    }
    return { car, build }
  }
  // Xona qoidasi (modes.js): so'ralgani yoki hozirgisi
  function ruleOf(room, { mode = room.mode, klass = room.klass, car = room.car }) {
    const known = typeof mode === 'string' && Object.hasOwn(MODES, mode)
    if (!known || (mode === 'klass' && !LIMITS.includes(klass)) || (mode === 'teng' && !(KNOWN.includes(car) && canRace(car)))) throw new Refusal(400, 'rule', "Poyga qoidasi noto'g'ri.")
    return { mode, klass: mode === 'klass' ? klass : null, car: mode === 'teng' ? car : null }
  }
  function enter(room, id, ws, me) {
    const mine = checkCar(me)
    if (where.has(id)) leave(id, undefined, ws) // boshqa xonadan shu xonaga o'tdi
    const { first, last } = card(id)
    room.members.set(id, { id, first, last, ...mine, ws, here: false, loaded: 0, ready: false, timer: null })
    unask(room, id)
    where.set(id, room)
    room.rev++
    tell(room)
  }
  function leave(id, why, moving) {
    const room = where.get(id)
    if (!room) return
    const m = room.members.get(id)
    clearTimeout(m.timer)
    where.delete(id)
    room.members.delete(id)
    if (m.ws !== moving) send(m.ws, { t: 'room', room: null, why })
    if (!room.members.size) {
      stopRound(room)
      for (const guest of [...room.asked.keys()]) unask(room, guest)
      return void rooms.delete(room.code)
    }
    if (room.host === id) room.host = room.members.keys().next().value
    room.rev++
    out(room, id)
    tell(room)
  }

  /* ── poyga ── */

  const toRunners = (room, m, but) => {
    for (const id of room.round.runners.keys()) if (id !== but) send((room.members.get(id) ?? NOBODY).ws, m)
  }
  function board(room, done = false) {
    const list = [...room.round.runners].map(([id, r]) => {
      const { finish, t100, t402, trap, react, start, shifts } = r.run.racer
      return { id, place: r.place, out: r.out, finish: r.out ? null : finish, t100, t402, trap, react, start, shifts }
    })
    toRunners(room, { t: 'board', r: room.round.r, done, list })
  }
  function stopRound(room) {
    clearTimeout(room.round?.timer)
    room.round = null
  }
  // Kim nechanchi: marraga yetganning o'rni qolganlarning yozuvi uning marra vaqtidan o'tgandagina aniq bo'ladi
  function settle(room, changed) {
    const all = [...room.round.runners.values()]
    const time = (r) => (r.out ? Infinity : (r.run.racer.finish ?? Infinity))
    for (const r of all) {
      if (r.out || r.place || r.run.racer.finish === null) continue
      if (!all.every((o) => o === r || o.out || o.run.racer.finish !== null || tickTime(o.run.n) >= r.run.racer.finish)) continue
      r.place = 1 + all.filter((o) => time(o) < time(r)).length
      changed = true
    }
    const done = all.every((r) => r.out || r.run.racer.finish !== null)
    if (changed || done) board(room, done)
    if (!done) return
    stopRound(room)
    tell(room)
  }
  function out(room, id) {
    const r = room.round?.runners.get(id)
    if (!r || r.out || r.run.racer.finish !== null) return
    r.out = true
    settle(room, true)
  }
  const limit = (room, ms) => {
    clearTimeout(room.round.timer)
    room.round.timer = setTimeout(() => {
      for (const r of room.round.runners.values()) if (r.run.racer.finish === null) r.out = true
      settle(room, true)
    }, ms)
  }

  /* ── xabarlar ── */

  const host = (id) => {
    const room = roomOf(id)
    if (room.host !== id) throw new Refusal(403, 'host', 'Buni faqat xona egasi qila oladi.')
    if (room.round) throw new Refusal(409, 'racing', 'Poyga hali tugamadi.')
    return room
  }
  const ON = {
    'room.new'(ws, id, m) {
      if (!Object.hasOwn(TRACKS, m.track) || !LENGTHS.includes(m.length)) throw new Refusal(400, 'track', "Karta noto'g'ri.")
      checkCar(m)
      const room = { code: randomBytes(9).toString('base64url'), host: id, track: m.track, length: m.length, mode: 'erkin', klass: null, car: null, rev: 0, r: 0, members: new Map(), asked: new Map(), round: null }
      rooms.set(room.code, room)
      enter(room, id, ws, m)
      if (m.ask) ON['room.ask'](ws, id, { id: m.ask })
    },
    'room.ask'(ws, id, m) {
      const room = roomOf(id)
      const { first, last } = room.members.get(id)
      if (!friends.friendIds(id).includes(m.id)) throw new Refusal(403, 'friend', "Faqat do'stlarni chaqirish mumkin.")
      if (room.members.has(m.id)) return
      if (!tabs(m.id)?.size) throw new Refusal(409, 'offline', "Do'stingiz hozir onlayn emas.")
      if (room.members.size >= maxOf(room)) throw new Refusal(409, 'full', "Xonada bo'sh joy yo'q.")
      const old = room.asked.get(m.id)
      if (old?.at > clock() - 5000) return // ketma-ket bosilsa, bittasi yetadi
      room.asked.set(m.id, { at: clock(), by: id })
      for (const tab of tabs(m.id)) send(tab, { t: 'ask', room: room.code, from: { id, first, last }, track: room.track, length: room.length, mode: room.mode, klass: room.klass, car: room.car, ms: W.ask })
    },
    'room.join'(ws, id, m) {
      const room = rooms.get(m.room)
      const ask = room?.asked.get(id)
      if (!ask || ask.at < clock() - W.ask) throw new Refusal(410, 'gone', 'Bu taklif eskirgan yoki xona yopilgan.')
      if (room.members.size >= maxOf(room)) throw new Refusal(409, 'full', "Xonada bo'sh joy qolmadi.")
      enter(room, id, ws, m)
    },
    'room.no'(ws, id, m) {
      const room = rooms.get(m.room)
      const ask = room?.asked.get(id)
      if (!ask) return
      unask(room, id)
      send(room.members.get(ask.by)?.ws, { t: 'note', text: `${card(id).first} hozir o'ynay olmaydi`, no: id })
    },
    'room.out': (ws, id) => leave(id),
    'room.kick'(ws, id, m) {
      const room = host(id)
      if (m.id !== id && room.members.has(m.id)) leave(m.id, 'Xona egasi sizni xonadan chiqardi')
    },
    'room.me'(ws, id, m) {
      const room = roomOf(id)
      const me = room.members.get(id)
      if (m.car !== undefined) {
        const mine = checkCar(m)
        if (mine.car !== me.car || JSON.stringify(mine.build) !== JSON.stringify(me.build)) {
          Object.assign(me, mine)
          room.rev++
        }
      }
      if (typeof m.here === 'boolean') me.here = m.here
      if (Number.isInteger(m.loaded)) me.loaded = m.loaded
      if (typeof m.ready === 'boolean') me.ready = m.ready
      if (!me.here) {
        me.ready = false
        out(room, id)
      }
      if (!fits(room, me)) me.ready = false
      tell(room)
    },
    'room.set'(ws, id, m) {
      const room = host(id)
      const track = m.track ?? room.track
      const length = m.length ?? room.length
      if (!Object.hasOwn(TRACKS, track) || !LENGTHS.includes(length)) throw new Refusal(400, 'track', "Karta noto'g'ri.")
      if (room.members.size > TRACKS[track].max) throw new Refusal(409, 'full', `Bu kartada faqat ${TRACKS[track].max} ta mashina poyga qila oladi.`)
      const rule = ruleOf(room, m)
      // rev faqat sahna o'zgarsa oshadi: hamma qaytadan yuklaydi. Klass almashishi sahnaga tegmaydi
      const scene = track !== room.track || length !== room.length || rule.car !== room.car
      if (!scene && rule.mode === room.mode && rule.klass === room.klass) return
      Object.assign(room, { track, length, ...rule, rev: room.rev + (scene ? 1 : 0) })
      for (const x of room.members.values()) if (!fits(room, x)) x.ready = false
      tell(room)
    },
    'room.go'(ws, id) {
      const room = host(id)
      const all = [...room.members.values()]
      if (all.length < 2) throw new Refusal(409, 'alone', "Avval do'stingizni chaqiring.")
      const odd = all.find((m) => !fits(room, m))
      if (odd) throw new Refusal(409, 'klass', `${odd.id === id ? 'Mashinangiz' : `${odd.first}ning mashinasi`} ${room.klass} klassdan tez.`)
      const late = all.find((m) => !m.ws || !m.here || m.loaded !== room.rev || (!m.ready && m.id !== id))
      if (late) throw new Refusal(409, 'wait', `${late.id === id ? 'Mashinalar' : late.first} hali tayyor emas.`)
      const at = clock() + COUNTDOWN * 1000 + W.lead
      const wet = !!TRACKS[room.track].wet
      const runners = new Map(all.map((m) => {
        const { car, build } = raceCar(room, m)
        return [m.id, { run: createRun(createRacer(specOf(car, build), room.length, wet)), log: [], out: false, place: null }]
      }))
      room.round = { r: ++room.r, at, runners, timer: null }
      limit(room, at - clock() + W.race)
      for (const m of all) m.ready = false // keyingi poygaga yana hamma "Tayyorman" deydi
      toRunners(room, { t: 'go', r: room.round.r, at })
      tell(room)
    },
    // tugmalar yozuvi
    in(ws, id, m) {
      const room = where.get(id)
      const me = room?.round && room.round.r === m.r && room.round.runners.get(id)
      if (!me || me.out || me.run.racer.finish !== null) return
      const last = me.run.last
      if (!feed(me.run, m.list, m.n)) throw new Refusal(400, 'in', "Poyga ma'lumoti buzilgan.")
      const fresh = m.list.filter((e) => e[0] > last)
      me.log.push(...fresh)
      toRunners(room, { t: 'in', id, r: m.r, n: me.run.want, list: fresh }, id)
      const { round } = room
      const first = ![...round.runners.values()].some((r) => r.run.racer.finish !== null)
      advance(me.run, Math.min(me.run.want, tickAt((clock() - round.at) / 1000) + EARLY))
      const finished = me.run.racer.finish !== null
      if (finished && first) limit(room, W.tail)
      settle(room, finished)
    },
    'room.quit'(ws, id) {
      const room = roomOf(id)
      out(room, id)
    },
    // Har ulanishda yuboriladi: aloqa uzilib tiklandi (room — o'yin eslab turgan xona) yoki sahifa yangilandi (room yo'q).
    // Sahifa yangilansa, odam xonasiga qaytadi, lekin boshqa oynasidagi o'yinga tegilmaydi
    'room.back'(ws, id, m) {
      const room = where.get(id)
      const me = room?.members.get(id)
      if (m.room ? room?.code !== m.room : me?.ws) return m.room && send(ws, { t: 'room', room: null, why: 'Aloqa uzoq uzilib qoldi, xonadan chiqdingiz' })
      if (!me) return
      clearTimeout(me.timer)
      if (me.ws && me.ws !== ws) send(me.ws, { t: 'room', room: null })
      me.ws = ws
      tell(room)
      // uzilgan paytda raqiblar nima qilgani
      if (room.round?.runners.has(id)) for (const [other, r] of room.round.runners) if (other !== id) send(ws, { t: 'in', id: other, r: room.round.r, n: r.run.want, list: r.log })
    },
    time: (ws, id, m) => send(ws, { t: 'time', c: m.c, s: clock() }),
  }

  return {
    rooms,
    handle(ws, id, m) {
      if (!Object.hasOwn(ON, m.t)) return
      try {
        ON[m.t](ws, id, m)
      } catch (e) {
        if (!(e instanceof Refusal)) throw e
        send(ws, { t: 'err', key: e.key, text: e.message })
      }
    },
    gone(ws, id, now) {
      const room = where.get(id)
      const me = room?.members.get(id)
      if (me?.ws !== ws) return
      me.ws = null
      if (now) return leave(id)
      me.timer = setTimeout(() => leave(id), W.away)
      tell(room)
    },
    close() {
      for (const room of rooms.values()) {
        stopRound(room)
        for (const m of room.members.values()) clearTimeout(m.timer)
      }
    },
  }
}
