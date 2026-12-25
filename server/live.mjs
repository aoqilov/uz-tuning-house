import { WebSocketServer } from 'ws'
import { createRooms } from './rooms.mjs'

// Ochiq turgan o'yinlar bilan doimiy aloqa (WebSocket, /ws). Aloqa bor — odam onlayn.
//   server → o'yin:  { t: 'hi', build } — ulanganda: saytning hozirgi nashri (o'yinniki eski bo'lsa, sahifani yangilash so'raladi)
//                    { t: 'friends', friends, incoming, outgoing } — ulanganda va har o'zgarishda to'liq ro'yxat
//   o'yin → server:  { t: 'car', car } — qaysi mashinada; poyga xonasi xabarlari — rooms.mjs
const BYE = 4001 // akkauntdan chiqildi — o'yin qayta ulanmaydi

export function createLive({ server, friends, enter, log, waits, clock, release, canRace, grace = 4000 }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 65_536 })
  const people = new Map() // odam → ochiq oynalari
  const leaving = new Map() // hozirgina uzilganlar: sahifa yangilanayotgan bo'lishi mumkin, darrov "oflayn" demaymiz

  const online = (id) => people.has(id) || leaving.has(id)
  const push = (id) => {
    const tabs = people.get(id)
    if (!tabs) return
    const text = JSON.stringify({ t: 'friends', ...friends.of(id) })
    for (const ws of tabs) ws.send(text)
  }
  const rooms = createRooms({ friends, tabs: (id) => people.get(id), card: friends.card, canRace, waits, clock })
  const tellFriends = (id) => friends.friendIds(id).forEach(push)

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {})
    const who = req.url.split('?')[0] === '/ws' && enter(req)
    if (!who?.user) return socket.end(`HTTP/1.1 ${who ? '401 Unauthorized' : '403 Forbidden'}\r\nConnection: close\r\n\r\n`)
    wss.handleUpgrade(req, socket, head, (ws) => join(ws, who))
  })

  const bye = (ws) => { ws.bye = true; ws.close(BYE) }

  function join(ws, { sid, user: { id } }) {
    const was = online(id)
    clearTimeout(leaving.get(id))
    leaving.delete(id)
    const tabs = people.get(id) ?? people.set(id, new Set()).get(id)
    if (tabs.size >= 8) return ws.close(4008, "Juda ko'p oyna ochilgan")
    Object.assign(ws, { sid, alive: true, count: 0 })
    tabs.add(ws)
    ws.on('pong', () => (ws.alive = true))
    ws.on('error', () => {})
    ws.on('message', (data) => {
      if (ws.bye) return // akkaunti hozirgina yopildi
      if (++ws.count > 3000) return ws.terminate() // 30 soniyada: poygada ham sekundiga 60 tadan oshmaydi, ko'pi — buzuq mijoz
      let m
      try { m = JSON.parse(data) } catch { return }
      if (typeof m?.t !== 'string') return
      try {
        if (m.t !== 'car') rooms.handle(ws, id, m)
        else if (friends.setCar(id, m.car)) tellFriends(id)
      } catch (e) { log(`Xato: ${m.t}: ${e.stack}`) } // bitta buzuq xabar hamma o'yinni to'xtatmasin
    })
    ws.on('close', () => {
      tabs.delete(ws)
      if (!closed) rooms.gone(ws, id, ws.bye)
      if (tabs.size) return
      people.delete(id)
      if (closed) return
      leaving.set(id, setTimeout(() => {
        leaving.delete(id)
        friends.seen(id)
        tellFriends(id)
      }, ws.bye ? 0 : grace))
    })
    ws.send(JSON.stringify({ t: 'hi', build: release().build }))
    push(id)
    if (!was) tellFriends(id)
  }

  // tarmoqdan jimgina uzilganlar (noutbuk yopildi, Wi-Fi o'chdi) 60 soniyada aniqlanadi
  const timer = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue }
      ws.alive = false
      ws.count = 0
      ws.ping()
    }
  }, 30_000)

  let closed = false
  return {
    online, push, rooms,
    // shu sessiya bilan ochilgan oynalar uziladi
    drop(sid) {
      if (sid) for (const ws of wss.clients) if (ws.sid === sid) bye(ws)
    },
    // akkaunt o'chirildi
    dropUser: (id) => people.get(id)?.forEach(bye),
    close() {
      closed = true
      rooms.close()
      clearInterval(timer)
      leaving.forEach(clearTimeout)
      for (const ws of wss.clients) ws.terminate()
      wss.close()
    },
  }
}
