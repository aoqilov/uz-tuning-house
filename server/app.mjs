import { createHash } from 'node:crypto'
import { createReadStream, readFileSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { createAuth, LIMITS, Refusal } from './auth.mjs'
import { createDialog } from './bot.mjs'
import { openDb } from './db.mjs'
import { createFriends } from './friends.mjs'
import { createLive } from './live.mjs'
import { allowed } from '../src/licences.js'
import { createTelegram } from './telegram.mjs'

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.hdr': 'application/octet-stream',
}
const COOKIE = 'uz_sid'
const sidOf = (req) => req.headers.cookie?.match(/(?:^|;\s*)uz_sid=([\w-]+)/)?.[1]
const sameSite = (req) => URL.parse(req.headers.origin ?? '')?.host === req.headers.host

// Bir manzildan juda ko'p so'rov kelsa — vaqtincha rad etiladi (hisob xotirada)
function limiter(max, ms, now) {
  const seen = new Map()
  const take = (id) => {
    const t = now()
    let r = seen.get(id)
    if (!r || r.until <= t) seen.set(id, (r = { n: 0, until: t + ms }))
    if (++r.n > max) throw new Refusal(429, 'limit', "Juda ko'p urinish bo'ldi. 10 daqiqadan keyin qayta urinib ko'ring.")
  }
  take.clean = () => seen.forEach((r, id) => r.until <= now() && seen.delete(id))
  return take
}

async function readJson(req) {
  let text = ''
  for await (const part of req) if ((text += part).length > 4096) throw new Refusal(413, 'big', "So'rov juda katta.")
  try {
    const data = JSON.parse(text || '{}')
    if (data && typeof data === 'object') return data
  } catch { /* pastda rad etiladi */ }
  throw new Refusal(400, 'json', "So'rov noto'g'ri.")
}

// https — sayt https orqali ochiladi (cookie faqat o'sha yerda yuradi); proxy — oldida Caddy/nginx turibdi, mijoz manzilini u aytadi
export function createApp({ dbFile, token, api, root, https = false, proxy = false, now = Date.now, log = console.log, pause, grace, waits, clock }) {
  root = resolve(root)
  const db = openDb(dbFile)
  const tg = token ? createTelegram({ token, api, log, pause }) : null
  const auth = createAuth({ db, tg, demo: !token, now })
  if (tg) {
    tg.onMessage = createDialog({ auth, tg })
    tg.start()
  }
  const friends = createFriends({ db, now, online: (id) => live.online(id) })
  // yig'ilgan saytning nashri va turi; sayt qayta yig'ilishi mumkin, shuning uchun har safar o'qiladi
  const release = () => {
    try { return JSON.parse(readFileSync(join(root, 'build.json'), 'utf8')) } catch { return {} }
  }
  const finds = limiter(200, 600_000, now)
  const adds = limiter(40, 600_000, now)
  const starts = limiter(30, 600_000, now)
  const tries = limiter(60, 600_000, now)
  const timer = setInterval(() => { auth.clean(); for (const l of [starts, tries, finds, adds]) l.clean() }, 3_600_000)
  auth.clean()

  const cookie = (value, age) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${https ? '; Secure' : ''}`
  const ROUTES = {
    'GET /api/me': (c) => ({ user: auth.me(c.sid) }),
    'POST /api/auth/start': (c) => (starts(c.ip), auth.start(c.body)),
    'POST /api/auth/status': (c) => auth.status(c.body.ticket),
    'POST /api/auth/resend': (c) => (starts(c.ip), auth.resend(c.body.ticket)),
    'POST /api/auth/verify': (c) => {
      tries(c.ip)
      const { user, token: sid } = auth.verify(c.body)
      auth.logout(c.sid) // shu brauzerdagi eski sessiya ortda qolmasin
      live.drop(c.sid)
      c.res.setHeader('set-cookie', cookie(sid, LIMITS.session / 1000))
      return { user }
    },
    'POST /api/auth/logout': (c) => {
      auth.logout(c.sid)
      live.drop(c.sid)
      c.res.setHeader('set-cookie', cookie('', 0))
      return { user: null }
    },
    // akkaunt butunlay o'chadi: baza yozuvlari, ochiq oynalari, do'stlarining ro'yxatidagi o'rni
    'POST /api/auth/delete': (c) => {
      const id = c.me()
      const others = friends.related(id)
      auth.remove(id)
      live.dropUser(id)
      others.forEach(live.push)
      c.res.setHeader('set-cookie', cookie('', 0))
      return { user: null }
    },
    'POST /api/friends/search': (c) => (finds(c.me()), { list: friends.search(c.me(), c.body.text) }),
    'POST /api/friends/add': (c) => (adds(c.me()), pair(c, friends.add(c.me(), c.body.id))),
    'POST /api/friends/accept': (c) => pair(c, friends.accept(c.me(), c.body.id)),
    'POST /api/friends/remove': (c) => pair(c, friends.remove(c.me(), c.body.id)),
  }
  // ikkala odamning ekranidagi ro'yxat ham darrov yangilanadi
  const pair = (c, id) => {
    live.push(c.me())
    live.push(id)
    return friends.of(c.me())
  }

  async function apiCall(req, res, path) {
    const reply = (status, data) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify(data))
    }
    try {
      const run = ROUTES[`${req.method} ${path}`]
      if (!run) throw new Refusal(404, 'path', "Bunday so'rov yo'q.")
      const c = {
        res, body: null,
        ip: (proxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress,
        sid: sidOf(req),
        me() {
          const id = auth.me(c.sid)?.id
          if (!id) throw new Refusal(401, 'login', 'Avval akkauntingizga kiring.')
          return id
        },
      }
      if (req.method === 'POST') {
        // boshqa saytdagi sahifa odam nomidan so'rov yubora olmasin
        if (!/^application\/json\b/.test(req.headers['content-type'] ?? '') || (req.headers.origin && !sameSite(req))) throw new Refusal(403, 'origin', "So'rov rad etildi.")
        c.body = await readJson(req)
      }
      reply(200, await run(c))
    } catch (e) {
      if (e instanceof Refusal) return reply(e.status, { error: e.key, text: e.message })
      log(`Xato: ${req.method} ${path}: ${e.stack}`)
      reply(500, { error: 'server', text: "Serverda xato bo'ldi. Birozdan keyin urinib ko'ring." })
    }
  }

  // Fayl mazmunining xeshi (ETag): modellar brauzerda saqlanadi va o'zgarmagan bo'lsa qayta yuklanmaydi
  const tags = new Map()
  async function tagOf(full, info) {
    const old = tags.get(full)
    if (old?.at === info.mtimeMs && old.size === info.size) return old.tag
    const hash = createHash('sha1')
    for await (const part of createReadStream(full)) hash.update(part)
    const tag = `"${hash.digest('base64url')}"`
    tags.set(full, { at: info.mtimeMs, size: info.size, tag })
    return tag
  }

  // tayyor sayt (npm run build → dist/)
  async function file(req, res, path) {
    const none = (status, text) => res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' }).end(text)
    if (req.method !== 'GET' && req.method !== 'HEAD') return none(405, 'Faqat GET')
    let full
    try { full = resolve(join(root, decodeURIComponent(path))) } catch { return none(400, "Manzil noto'g'ri") }
    if (full !== root && !full.startsWith(root + sep)) return none(404, 'Topilmadi')
    if (full === root) full = join(root, 'index.html')
    const info = await stat(full).catch(() => null)
    if (!info?.isFile()) return none(404, full.endsWith('index.html') ? 'Sayt hali yig\'ilmagan: npm run build' : 'Topilmadi')
    const etag = await tagOf(full, info)
    // assets/ dagi fayl nomida xesh bor — o'zgarmaydi; qolganini brauzer har safar "o'zgardimi" deb so'raydi
    const keep = { etag, 'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' }
    if (req.headers['if-none-match']?.split(',').some((t) => t.trim().replace(/^W\//, '') === etag)) return res.writeHead(304, keep).end()
    res.writeHead(200, { 'content-type': TYPES[extname(full).toLowerCase()] ?? 'application/octet-stream', 'content-length': info.size, 'x-content-type-options': 'nosniff', ...keep })
    if (req.method === 'HEAD') return res.end()
    createReadStream(full).on('error', () => res.destroy()).pipe(res)
  }

  const server = createServer((req, res) => {
    const path = req.url.split('?')[0]
    ;(path.startsWith('/api/') ? apiCall(req, res, path) : file(req, res, path)).catch((e) => {
      log(`Xato: ${e.stack}`)
      res.destroy()
    })
  })
  const live = createLive({ server, friends, grace, waits, clock, log, release, canRace: (car) => allowed(car, release().site), enter: (req) => (sameSite(req) ? { sid: sidOf(req), user: auth.me(sidOf(req)) } : null) })
  return {
    server, tg, db, live, demo: !token,
    async close() {
      clearInterval(timer)
      tg?.stop()
      live.close()
      server.closeAllConnections()
      await new Promise((r) => server.close(r))
      db.close()
    },
  }
}
