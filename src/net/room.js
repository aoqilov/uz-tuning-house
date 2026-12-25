import { create } from 'zustand'
import { play } from '../sound'
import { useStore } from '../store'
import { useAccount } from './account'
import { listen, say } from './socket'

// ─────────────────────────────────────────────────────────────────────────────
//  Onlayn poyga xonasi va takliflar (serveri — server/rooms.mjs). Poyganing o'zi — race/online.js.
//    room  — { code, host, track, length, mode, klass, car (qoidasi — race/modes.js), rev, racing, members: [{ id, first, last, car, build, here, loaded, ready, online }] } yoki null
//    asks  — sizni chaqirganlar: [{ room, from, track, length, mode, klass, car }]
//    sent  — siz chaqirgan, hali javob bermaganlar (id lar)
//    board — oxirgi poyga natijasi: { r, done, list: [{ id, place, out, finish, ... }] }
// ─────────────────────────────────────────────────────────────────────────────
const NONE = { room: null, asks: [], sent: [], board: null }
export const useRoom = create(() => NONE)

export const myId = () => useAccount.getState().user?.id
const toast = (text) => useStore.getState().showToast(text)
// kiydirib ko'rilayotgan (hali o'rnatilmagan) detal hisobga kirmaydi
const mine = () => {
  const { carId, build, saved } = useStore.getState()
  return { car: carId, build: saved ?? build }
}

/* ── xonaga kirish ── */

let going = false // xona ochilishi bilan poyga ekraniga o'tiladi
export const goRoom = () => useStore.getState().screen !== 'race' && useStore.getState().openRace()

function enter(type, data) {
  if (useAccount.getState().stale) return (play('no'), toast("O'yin yangilandi. Poygadan oldin sahifani yangilang."))
  const s = useStore.getState()
  useStore.setState({ photo: false, order: false })
  if (s.screen === 'select') s.cancelSelect() // varaqlanayotgan mashina bilan kirib qolmasin
  s.guard(() => {
    going = say(type, { ...mine(), ...data })
    if (!going) (play('no'), toast("Server bilan aloqa yo'q. Birozdan keyin qayta urinib ko'ring."))
  })
}
const noAsk = (code) => useRoom.setState((s) => ({ asks: s.asks.filter((a) => a.room !== code) }))
const noSent = (id) => useRoom.setState((s) => ({ sent: s.sent.filter((x) => x !== id) }))

function waitFor(id) {
  useRoom.setState((s) => ({ sent: [...s.sent.filter((x) => x !== id), id] }))
  setTimeout(noSent, 60_000, id) // taklif serverda ham shuncha turadi
}
/** Do'stni poygaga chaqirish; xona hali ochilmagan bo'lsa, avval ochiladi */
export function askFriend(id) {
  if (!useRoom.getState().room) enter('room.new', { track: 'karimov', length: 1000, ask: id })
  else if (!say('room.ask', { id })) return
  if (!useAccount.getState().stale) waitFor(id)
}
export const newRoom = () => enter('room.new', { track: 'karimov', length: 1000 })
export const join = (ask) => {
  if (!useAccount.getState().stale) noAsk(ask.room)
  enter('room.join', { room: ask.room })
}
export const decline = (ask) => (noAsk(ask.room), say('room.no', { room: ask.room }))
export const setRoom = (data) => say('room.set', data)
export const setMine = (data) => say('room.me', data)
export const kick = (id) => say('room.kick', { id })
export const startRace = () => say('room.go')
export function leaveRoom() {
  say('room.out')
  useRoom.setState({ room: null, sent: [], board: null })
}

/* ── serverga o'zim haqimda: mashinam va poyga ekranida turganim ── */

let told = ''
function report() {
  if (!useRoom.getState().room) return void (told = '')
  const { screen } = useStore.getState()
  const me = { here: screen === 'race', ...(screen !== 'select' && mine()) }
  const text = JSON.stringify(me)
  if (text !== told && say('room.me', me)) told = text
}
useStore.subscribe(report)

/* ── serverdan ── */

listen('open', () => {
  told = ''
  say('room.back', { room: useRoom.getState().room?.code ?? null })
})
listen('room', ({ room, why }) => {
  useRoom.setState(room ? { room } : { room, sent: [], board: null })
  if (why) toast(why)
  if (!room) return
  if (going) goRoom()
  going = false
  report()
})
listen('ask', ({ ms, ...ask }) => {
  const { room } = ask
  noAsk(room)
  useRoom.setState((s) => ({ asks: [...s.asks, ask] }))
  setTimeout(noAsk, ms, room)
  play('option')
})
listen('unask', ({ room }) => noAsk(room))
listen('board', (board) => useRoom.setState({ board }))
listen('note', ({ text, no }) => (noSent(no), toast(text)))
listen('err', ({ key, text }) => {
  going = false
  if (key === 'offline' || key === 'full' || key === 'friend') useRoom.setState({ sent: [] })
  if (key === 'room' || key === 'in') return // xona hozirgina yopilgan
  play('no')
  toast(text)
})
useAccount.subscribe((s, was) => { if (s.user?.id !== was.user?.id) useRoom.setState(NONE) })
