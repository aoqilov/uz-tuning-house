import { recall, remember } from './system'

// ─────────────────────────────────────────────────────────────────────────────
//  "Do'stlarim" — hozircha namuna (mock): odamlar o'ylab topilgan, raqamlardagi operator kodi (00) ataylab yo'q kod.
//  Server qo'shilganda faqat shu fayl almashtiriladi: searchPeople, friendIds, setFriend.
// ─────────────────────────────────────────────────────────────────────────────

const PEOPLE = [
  { id: 'p01', name: 'Jasur Karimov', phone: '998001234567', car: 'ferrari', best: 19.214, online: true },
  { id: 'p02', name: 'Dilnoza Rahimova', phone: '998002345678', car: 'byd-song-plus', best: 29.418, online: true },
  { id: 'p03', name: 'Sardor Aliyev', phone: '998003456789', car: 'malibu', best: 29.102, online: false },
  { id: 'p04', name: 'Malika Yusupova', phone: '998004567890', car: 'malibu', best: 29.655, online: true },
  { id: 'p05', name: "Otabek To'rayev", phone: '998005678901', car: 'ferrari', best: 19.480, online: false },
  { id: 'p06', name: 'Kamola Ergasheva', phone: '998006789012', car: 'byd-song-plus', best: 30.041, online: false },
  { id: 'p07', name: "Bekzod G'aniyev", phone: '998007890123', car: 'malibu', best: 30.516, online: true },
  { id: 'p08', name: 'Shahzod Nazarov', phone: '998008901234', car: 'ferrari', best: 20.367, online: false },
  { id: 'p09', name: "Nilufar O'ktamova", phone: '998009012345', car: 'byd-song-plus', best: 30.873, online: true },
  { id: 'p10', name: 'Aziza Saidova', phone: '998001122334', car: 'malibu', best: 31.127, online: false },
]
const KEY = 'uz-tuning-dostlar'
const FIRST = ['p01', 'p02', 'p03', 'p04']

export const friendIds = () => recall(KEY).ids ?? FIRST
export function setFriend(id, on) {
  const ids = friendIds().filter((x) => x !== id)
  remember(KEY, { ids: on ? [...ids, id] : ids })
}

export const phoneText = (p) => p.replace(/^(\d{3})(\d\d)(\d{3})(\d\d)(\d\d)$/, '+$1 $2 $3 $4 $5')

// O', G' turli belgilar bilan yoziladi (' ʻ ’ `) — qidiruvda hisobga olinmaydi
const plain = (s) => s.toLowerCase().replace(/['ʻʼ‘’`´]/g, '')

// Bo'sh qidiruv — faqat do'stlar; aks holda hamma orasidan: harf bo'lsa — ism, raqam bo'lsa — telefon bo'yicha
export function searchPeople(query, ids) {
  const words = plain(query).split(/\s+/).filter(Boolean)
  const digits = query.replace(/\D/g, '')
  const byName = /\p{L}/u.test(query)
  const hit = (p) => (byName ? words.every((w) => plain(p.name).split(' ').some((n) => n.startsWith(w))) : p.phone.includes(digits))
  const list = query.trim() ? PEOPLE.filter((p) => (byName || digits) && hit(p)) : PEOPLE.filter((p) => ids.includes(p.id))
  const rank = (p) => (ids.includes(p.id) ? 0 : 2) + (p.online ? 0 : 1)
  return list.sort((a, b) => rank(a) - rank(b))
}
