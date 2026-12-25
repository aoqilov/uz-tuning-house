import { loadMe, useAccount } from './account'

// ─────────────────────────────────────────────────────────────────────────────
//  Server bilan doimiy aloqa (WebSocket, /ws): akkaunt ochiq bo'lsa ulanadi, uzilsa o'zi qayta ulanadi.
//    listen(tur, fn) — serverdan kelgan xabar; 'open' va 'close' — aloqa holati
//    say(tur, ma'lumot) — yuborish; aloqa bo'lmasa false qaytaradi
//    clockGap() — server soati bilan performance.now() farqi, ms: poyga hammada bir paytda boshlanadi
// ─────────────────────────────────────────────────────────────────────────────

const hears = new Map()
export function listen(type, fn) {
  if (!hears.has(type)) hears.set(type, new Set())
  hears.get(type).add(fn)
}
const tell = (type, data) => hears.get(type)?.forEach((fn) => fn(data))

let ws = null
let timer = 0
let wait = 1000

export function say(t, data) {
  if (ws?.readyState !== 1) return false
  ws.send(JSON.stringify({ t, ...data }))
  return true
}

function open() {
  const mine = (ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws`))
  mine.onopen = () => {
    wait = 1000
    samples = []
    askTime(6)
    tell('open')
  }
  mine.onmessage = (e) => {
    if (ws !== mine) return
    const m = JSON.parse(e.data)
    tell(m.t, m)
  }
  mine.onclose = (e) => {
    if (ws !== mine) return
    ws = null
    tell('close')
    if (e.code === 4001) useAccount.setState({ user: null }) // shu akkauntdan boshqa oynada chiqildi
    else later()
  }
}
function later() {
  timer = setTimeout(async () => {
    await loadMe() // sessiya hali ochiqmi; yo'q bo'lsa user yo'qoladi va qayta ulanilmaydi
    const { state, user } = useAccount.getState()
    if (!user || ws) return
    if (state === 'ready') open()
    else later()
  }, wait)
  wait = Math.min(wait * 2, 30_000)
}

// Eski nashrda ochiq qolgan o'yin yangisi bilan birga poyga qila olmaydi: sahifani yangilash so'raladi (ui/Invite.jsx)
listen('hi', ({ build }) => useAccount.setState({ stale: !!(__BUILD__ && build && build !== __BUILD__) }))

/* ── server soati ── javobi eng tez qaytgan so'rovga ishoniladi: xatosi yo'lga ketgan vaqtning yarmidan oshmaydi ── */

let samples = []
listen('time', ({ c, s }) => {
  const now = performance.now()
  samples = [...samples.slice(-9), { trip: now - c, gap: s - (now + c) / 2 }]
})
const askTime = (n) => {
  if (say('time', { c: performance.now() }) && n > 1) setTimeout(askTime, 150, n - 1)
}
setInterval(askTime, 4000, 1)
export const clockGap = () => (samples.length ? samples.reduce((a, b) => (b.trip < a.trip ? b : a)).gap : 0)

/* ── akkaunt bilan birga ── */

useAccount.subscribe((s, was) => {
  if (s.user?.id === was.user?.id) return
  clearTimeout(timer)
  const old = ws
  ws = null
  old?.close()
  wait = 1000
  tell('close')
  if (s.user) open()
})
// oyna yopilganda aloqani o'zimiz uzamiz: brauzer buni bir necha soniya kechiktiradi, do'stlar esa hali onlayn deb o'ylaydi
window.addEventListener('pagehide', () => ws?.close())
// ishlab chiqishda: bu fayl o'zgarsa, eski aloqa osilib qolmasin — sahifa butunlay yangilanadi
import.meta.hot?.accept(() => location.reload())
