import { create } from 'zustand'
import { play } from '../sound'
import { useStore } from '../store'
import { api, resume, useAccount } from './account'
import { plain } from './fields'
import { listen, say } from './socket'

// ─────────────────────────────────────────────────────────────────────────────
//  Do'stlar ro'yxati. Server bilan aloqa (socket.js) ochiq bo'lsa, odam do'stlariga onlayn ko'rinadi.
//  Har bir odam: { id, first, last, car }, do'st bo'lsa yana { phone, online }.
//  live — aloqa bor; ro'yxatni har o'zgarishda server o'zi yuboradi.
// ─────────────────────────────────────────────────────────────────────────────
const NONE = { friends: [], incoming: [], outgoing: [] }
export const useFriends = create(() => ({ live: false, ...NONE }))

const act = (what) => async (id) => {
  const { friends, incoming, outgoing } = await api(`friends/${what}`, { id })
  useFriends.setState({ friends, incoming, outgoing })
}
export const addFriend = act('add')
export const acceptFriend = act('accept')
export const removeFriend = act('remove')
export const searchPlayers = async (text) => (await api('friends/search', { text })).list

// Ro'yxat ichidan darrov topish: ism yoki (do'st bo'lsa) raqamning bir qismi bo'yicha
export function filterPeople(list, text) {
  if (!/\p{L}/u.test(text)) {
    const digits = text.replace(/\D/g, '')
    return digits ? list.filter((p) => p.phone?.includes(digits)) : []
  }
  const words = plain(text).split(' ').filter(Boolean)
  return list.filter((p) => words.every((w) => ` ${plain(`${p.first} ${p.last}`)}`.includes(` ${w}`)))
}

/* ── aloqa ── */

let first = true // ulangandan keyingi birinchi ro'yxat — yangilik emas

// Yangi so'rov yoki qabul qilingan so'rov haqida xabar; poyga paytida chalg'itilmaydi
function news({ friends, incoming }) {
  const old = useFriends.getState()
  const has = (list, id) => list.some((p) => p.id === id)
  const ask = incoming.find((p) => !has(old.incoming, p.id))
  const yes = friends.find((p) => has(old.outgoing, p.id))
  if (first || !(ask || yes) || useStore.getState().screen === 'race') return
  play('option')
  useStore.getState().showToast(ask ? `${ask.first} ${ask.last} do'stlik so'rovi yubordi` : `${yes.first} ${yes.last} endi do'stingiz`, useStore.getState().openFriends)
}

const sendCar = () => {
  const { screen, carId } = useStore.getState()
  if (screen !== 'select') say('car', { car: carId })
}

listen('open', () => {
  first = true
  useFriends.setState({ live: true })
  sendCar()
})
listen('close', () => useFriends.setState({ live: false }))
listen('friends', (m) => {
  news(m)
  first = false
  useFriends.setState({ friends: m.friends, incoming: m.incoming, outgoing: m.outgoing })
})
useAccount.subscribe((s, was) => { if (s.user?.id !== was.user?.id) useFriends.setState(NONE) })
useStore.subscribe((s, was) => { if (s.carId !== was.carId || s.screen !== was.screen) sendCar() })
resume()
