// Akkaunt, bot, do'stlar va onlayn poygani tekshirish: npm run server:check
// Internet va haqiqiy bot kerak emas — soxta Telegram serveri shu yerning o'zida ishlaydi, vaqt ham sun'iy suriladi.
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as sleep } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { classOf } from '../src/race/klass.js'
import { raceCar } from '../src/race/modes.js'
import { KNOWN } from '../src/race/specs.js'
import { LICENCES, allowed, fileAllowed } from '../src/licences.js'
import { cleanName, cleanPhone, phoneText, plain } from '../src/net/fields.js'
import { advance, ahead, createLog, createRun, feed, record, tickAt, tickTime } from '../src/race/netsim.js'
import { COUNTDOWN, aiInput, aiPlan, createRacer, step } from '../src/race/sim.js'
import { LEVELS, specOf } from '../src/race/specs.js'
import { createApp } from './app.mjs'
import { openDb } from './db.mjs'

const temp = mkdtempSync(join(tmpdir(), 'uz-server-'))
const MIN = 60_000
let errors = 0
let done = 0
async function test(name, fn) {
  try {
    await fn()
    done++
    console.log(`  ✓ ${name}`)
  } catch (e) {
    errors++
    console.log(`  ✗ ${name}\n      ${String(e.message).split('\n').join('\n      ')}`)
  }
}
const listen = (server) => new Promise((r) => server.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${server.address().port}`)))
async function until(fn, what) {
  for (let i = 0; i < 300; i++) {
    const v = await fn()
    if (v) return v
    await sleep(10)
  }
  throw new Error(`Kutib qolindi: ${what}`)
}

/* ── soxta Telegram ── */
function fakeTelegram() {
  const bot = { sent: [], calls: [], blocked: new Set(), broken: false, conflict: false, token: '1:TEST' }
  let queue = []
  let nextId = 1
  bot.server = createServer(async (req, res) => {
    let text = ''
    for await (const p of req) text += p
    const body = JSON.parse(text || '{}')
    const [, token, method] = /^\/bot([^/]+)\/(\w+)$/.exec(req.url) ?? []
    const out = (code, data) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(code === 200 ? { ok: true, result: data } : { ok: false, error_code: code, description: data }))
    bot.calls.push(method)
    if (token !== bot.token) return out(401, 'Unauthorized')
    if (bot.broken) return req.socket.destroy()
    if (method === 'getMe') return out(200, { id: 1, is_bot: true, username: 'uz_sinov_bot' })
    if (method === 'getUpdates') {
      if (bot.conflict) return out(409, 'Conflict: terminated by other getUpdates request')
      queue = queue.filter((u) => u.update_id >= body.offset)
      for (let i = 0; i < 20 && !queue.length && !res.destroyed; i++) await sleep(10)
      return out(200, queue)
    }
    if (method === 'sendMessage') {
      if (bot.blocked.has(body.chat_id)) return out(403, 'Forbidden: bot was blocked by the user')
      bot.sent.push(body)
      return out(200, { message_id: bot.sent.length })
    }
    out(200, true)
  })
  const push = (chat, extra) => queue.push({ update_id: nextId++, message: { chat: { id: chat, type: 'private' }, from: { id: chat }, ...extra } })
  bot.say = (chat, text) => push(chat, { text })
  bot.contact = (chat, phone, owner = chat) => push(chat, { contact: { phone_number: phone, user_id: owner } })
  bot.raw = (extra) => push(1, extra)
  // chatga kelgan keyingi xabar
  bot.next = async (chat, from = bot.sent.length) => until(() => bot.sent.slice(from).find((m) => m.chat_id === chat), `botning ${chat} ga xabari`)
  return bot
}
const codeIn = (m) => /<code>(\d{6})<\/code>/.exec(m.text)?.[1]

/* ── brauzer o'rnida ── */
function browser(base) {
  let sid = null
  const call = async (path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { ...(body && { 'content-type': 'application/json' }), ...(sid && { cookie: `uz_sid=${sid}` }), ...headers },
    })
    const set = res.headers.get('set-cookie')
    if (set) sid = /^uz_sid=([^;]*)/.exec(set)[1] || null
    return { status: res.status, set, ...(await res.json()) }
  }
  return { call, start: (o) => call('/api/auth/start', o), get sid() { return sid }, set sid(v) { sid = v } }
}
const WHO = { mode: 'register', agree: true, first: 'Sinov', last: "O'quvchi" }
const wrong = (code) => String((Number(code) + 1) % 1_000_000).padStart(6, '0')

console.log('\nMaydonlar')
await test('telefon raqami turli yozuvda tanib olinadi', () => {
  for (const t of ['90 123 45 67', '+998 90 123-45-67', '998901234567', '(90) 1234567']) assert.equal(cleanPhone(t), '998901234567', t)
  assert.equal(cleanPhone('+7 912 345 67 89'), '79123456789')
  for (const t of ['', '12345', '99890123456', '9989012345678', 'salom', null]) assert.equal(cleanPhone(t), null, String(t))
  assert.equal(phoneText('998901234567'), '+998 90 123 45 67')
  assert.equal(phoneText('79123456789'), '+79123456789')
})
await test('ism: harflar, apostrof, chiziqcha; qolgani rad etiladi', () => {
  assert.equal(cleanName("  G‘ulom  "), "G'ulom")
  assert.equal(cleanName('Абдулла'), 'Абдулла')
  assert.equal(cleanName('Anna-Mariya'), 'Anna-Mariya')
  for (const t of ['', 'A', '<b>Ali</b>', 'Ali1', '   ', 'a'.repeat(31), undefined]) assert.equal(cleanName(t), null, String(t))
})
await test("har bir mashinaning litsenziyasi yozilgan; internetdagi saytga ruxsatsizi chiqmaydi", () => {
  assert.deepEqual(KNOWN.filter((id) => !LICENCES[id]), [])
  const files = ['models', 'parts'].flatMap((d) => readdirSync(new URL(`../public/${d}`, import.meta.url))).filter((f) => f !== '.gitkeep')
  const out = (site) => files.filter((f) => !fileAllowed(f, site))
  assert.deepEqual(out('uy'), [])
  assert.ok(out('notijoriy').every((f) => /^(zeekr|ferrari|matiz|spark)/.test(f)) && out('notijoriy').length >= 6, String(out('notijoriy')))
  assert.ok(files.filter((f) => fileAllowed(f, 'tijoriy')).every((f) => /^(nexia-2|leapmotor-c10|kia-k5|skyline-r34|rx7-fd)\.glb$/.test(f)))
  assert.deepEqual([allowed('ferrari', 'notijoriy'), allowed('malibu', 'tijoriy'), allowed('yangi-mashina', 'notijoriy'), fileAllowed('begona.glb', 'tijoriy')], [false, false, false, false])
})

console.log('\nSinov rejimi (bot tokeni yo\'q)')
let time = Date.now()
const now = () => time
{
  mkdirSync(join(temp, 'dist/assets'), { recursive: true })
  writeFileSync(join(temp, 'dist/index.html'), '<!doctype html>sayt')
  writeFileSync(join(temp, 'dist/assets/a.js'), '1')
  writeFileSync(join(temp, 'sir.txt'), 'maxfiy')
  const opts = { dbFile: join(temp, 'demo.db'), root: join(temp, 'dist').replaceAll('\\', '/'), now, log: () => {} }
  let app = createApp(opts)
  let base = await listen(app.server)
  let me = browser(base)

  await test("ro'yxatdan o'tish → kod → akkaunt", async () => {
    assert.equal((await me.call('/api/me')).user, null)
    const t = await me.start({ ...WHO, phone: '00 111 22 33' })
    assert.equal(t.state, 'sent')
    assert.match(t.demoCode, /^\d{6}$/)
    const r = await me.call('/api/auth/verify', { ticket: t.ticket, code: `${t.demoCode.slice(0, 3)} ${t.demoCode.slice(3)}` })
    assert.deepEqual([r.user.first, r.user.last, r.user.phone], ['Sinov', "O'quvchi", '998001112233'])
    assert.match(r.set, /HttpOnly; SameSite=Lax/)
    assert.equal((await me.call('/api/me')).user.first, 'Sinov')
  })
  await test("roziliksiz ro'yxatdan o'tib bo'lmaydi, rozilik vaqti saqlanadi", async () => {
    for (const agree of [undefined, false, 'true', 1]) assert.equal((await browser(base).start({ ...WHO, agree, phone: '001112299' })).error, 'agree')
    const db = new DatabaseSync(opts.dbFile)
    assert.deepEqual(db.prepare('SELECT agreed FROM users').all().map((u) => u.agreed), [now()])
    db.close()
  })
  await test('kod bir marta ishlaydi', async () => {
    const b = browser(base)
    const t = await b.start({ mode: 'login', phone: '001112233' })
    assert.equal((await b.call('/api/auth/verify', { ticket: t.ticket, code: t.demoCode })).status, 200)
    assert.equal((await b.call('/api/auth/verify', { ticket: t.ticket, code: t.demoCode })).status, 410)
  })
  await test("server qayta ishga tushsa ham akkauntdan chiqib ketilmaydi", async () => {
    const sid = me.sid
    await app.close()
    app = createApp(opts)
    base = await listen(app.server)
    me = browser(base)
    me.sid = sid
    assert.equal((await me.call('/api/me')).user?.first, 'Sinov')
  })
  await test('bazada sessiya va kod ochiq turmaydi', async () => {
    const t = await browser(base).start({ mode: 'login', phone: '001112233' })
    const dump = JSON.stringify(['sessions', 'tickets'].map((n) => app.db.prepare(`SELECT * FROM ${n}`).all()))
    assert.ok(!dump.includes(me.sid) && !dump.includes(`"${t.demoCode}"`))
  })
  await test("bor raqam bilan ro'yxatdan o'tib, yo'q raqam bilan kirib bo'lmaydi", async () => {
    const b = browser(base)
    assert.equal((await b.start({ ...WHO, phone: '001112233' })).error, 'exists')
    assert.equal((await b.start({ mode: 'login', phone: '009998877' })).error, 'unknown')
    assert.equal((await b.start({ ...WHO, first: '1', phone: '009998877' })).error, 'first')
    assert.equal((await b.start({ ...WHO, last: '', phone: '009998877' })).error, 'last')
    assert.equal((await b.start({ ...WHO, phone: '12' })).error, 'phone')
    assert.equal((await b.start({ mode: 'admin', phone: '009998877' })).error, 'mode')
  })
  await test('5 marta xato yozilsa, kod bekor bo\'ladi', async () => {
    const b = browser(base)
    const t = await b.start({ mode: 'login', phone: '001112233' })
    for (let i = 4; i > 0; i--) assert.match((await b.call('/api/auth/verify', { ticket: t.ticket, code: wrong(t.demoCode) })).text, new RegExp(`Yana ${i} ta`))
    assert.equal((await b.call('/api/auth/verify', { ticket: t.ticket, code: wrong(t.demoCode) })).error, 'spent')
    assert.equal((await b.call('/api/auth/verify', { ticket: t.ticket, code: t.demoCode })).status, 400)
    assert.equal((await b.call('/api/auth/status', { ticket: t.ticket })).state, 'spent')
  })
  await test('kod 5 daqiqada eskiradi, yangisini so\'rab kirsa bo\'ladi', async () => {
    const b = browser(base)
    const t = await b.start({ mode: 'login', phone: '001112233' })
    assert.equal((await b.call('/api/auth/resend', { ticket: t.ticket })).error, 'soon')
    time += 5 * MIN
    assert.equal((await b.call('/api/auth/verify', { ticket: t.ticket, code: t.demoCode })).error, 'old')
    const t2 = await b.call('/api/auth/resend', { ticket: t.ticket })
    assert.equal((await b.call('/api/auth/verify', { ticket: t.ticket, code: t2.demoCode })).status, 200)
  })
  await test('boshlangan kirish 15 daqiqadan keyin yopiladi', async () => {
    const b = browser(base)
    const t = await b.start({ mode: 'login', phone: '001112233' })
    time += 15 * MIN
    assert.equal((await b.call('/api/auth/status', { ticket: t.ticket })).error, 'expired')
  })
  await test('akkauntdan chiqish faqat shu brauzerdagi sessiyani yopadi', async () => {
    const b = browser(base)
    const t = await b.start({ mode: 'login', phone: '001112233' })
    await b.call('/api/auth/verify', { ticket: t.ticket, code: t.demoCode })
    const old = b.sid
    assert.match((await b.call('/api/auth/logout', {})).set, /Max-Age=0/)
    b.sid = old
    assert.equal((await b.call('/api/me')).user, null)
    assert.equal((await me.call('/api/me')).user?.first, 'Sinov')
  })
  await test("o'ynab yurgan odamning sessiyasi uzayadi, 90 kun kirmagani yopiladi", async () => {
    const DAY = 24 * 60 * MIN
    time += 60 * DAY
    assert.ok((await me.call('/api/me')).user)
    time += 60 * DAY
    assert.ok((await me.call('/api/me')).user)
    time += 91 * DAY
    assert.equal((await me.call('/api/me')).user, null)
  })
  await test("boshqa saytdan, noto'g'ri yoki juda katta so'rov rad etiladi", async () => {
    const b = browser(base)
    const start = { mode: 'login', phone: '001112233' }
    assert.equal((await b.call('/api/auth/start', start, { origin: 'https://boshqa.example' })).status, 403)
    assert.equal((await b.call('/api/auth/start', start, { 'content-type': 'text/plain' })).status, 403)
    assert.equal((await b.call('/api/auth/start', start, { origin: base })).status, 200)
    assert.equal((await b.call('/api/auth/start', { phone: 'x'.repeat(5000) })).status, 413)
    const bad = await fetch(`${base}/api/auth/start`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' })
    assert.equal(bad.status, 400)
    assert.equal((await b.call('/api/yoq')).status, 404)
  })
  await test('sayt fayllari beriladi, papkadan tashqarisi berilmaydi', async () => {
    const page = await fetch(`${base}/`)
    assert.match(await page.text(), /sayt/)
    assert.match(page.headers.get('content-type'), /text\/html/)
    assert.match((await fetch(`${base}/assets/a.js`)).headers.get('cache-control'), /immutable/)
    for (const p of ['/..%2fsir.txt', '/%2e%2e/sir.txt', '/..%5csir.txt', '/yoq.js', '/assets']) assert.equal((await fetch(base + p)).status, 404, p)
    assert.equal((await fetch(`${base}/%zz`)).status, 400)
  })
  await test("o'zgarmagan fayl qayta yuklanmaydi, o'zgargani yuklanadi", async () => {
    const one = await fetch(`${base}/`)
    const etag = one.headers.get('etag')
    assert.equal(one.headers.get('cache-control'), 'no-cache')
    const ask = (tag) => fetch(`${base}/`, { headers: { 'if-none-match': tag } })
    for (const tag of [etag, `W/${etag}`, `"eski", ${etag}`]) assert.equal((await ask(tag)).status, 304, tag)
    writeFileSync(join(temp, 'dist/index.html'), '<!doctype html>yangi sayt')
    const two = await ask(etag)
    assert.equal(two.status, 200)
    assert.match(await two.text(), /yangi/)
  })
  await test("bir manzildan ketma-ket ko'p urinish to'xtatiladi", async () => {
    time += 11 * MIN
    const b = browser(base)
    let n = 0
    while ((await b.start({ mode: 'login', phone: '009998877' })).status !== 429) n++
    assert.equal(n, 30)
    time += 11 * MIN
    assert.equal((await b.start({ mode: 'login', phone: '009998877' })).status, 404)
  })
  await app.close()
}

console.log("\nDo'stlar va onlayn holat")
{
  const app = createApp({ dbFile: ':memory:', root: temp, now, log: () => {}, grace: 80 })
  const base = await listen(app.server)
  const signUp = async (first, last, phone) => {
    const b = browser(base)
    const t = await b.start({ mode: 'register', agree: true, first, last, phone })
    b.id = (await b.call('/api/auth/verify', { ticket: t.ticket, code: t.demoCode })).user.id
    b.phone = '998' + phone
    b.do = (what, id) => b.call(`/api/friends/${what}`, { id })
    b.find = async (text) => (await b.call('/api/friends/search', { text })).list?.map((p) => p.id)
    // o'yin oynasi: server yuborgan oxirgi ro'yxat — tab.state
    b.open = (headers = {}) => new Promise((res) => {
      const ws = new WebSocket(base.replace('http', 'ws') + '/ws', { headers: { cookie: `uz_sid=${b.sid}`, origin: base, ...headers } })
      const tab = { ws, n: 0, close: () => ws.close(), car: (car) => ws.send(JSON.stringify({ t: 'car', car })) }
      ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'hi') return (tab.hi = m); tab.state = m; tab.n++; res(tab) })
      ws.on('close', (code) => (tab.code = code))
      ws.on('unexpected-response', (_, r) => { ws.terminate(); res({ refused: r.statusCode }) })
      ws.on('error', () => {})
    })
    return b
  }
  const [ali, guli, omon] = [await signUp('Ali', 'Valiyev', '003000001'), await signUp('Gʻulnora', 'Oʻktamova', '003000002'), await signUp('Omon', 'Aliyev', '003000003')]
  const at = (tab, list, id) => tab.state[list].find((p) => p.id === id)

  await test("ism bo'yicha: bosh harflar, istalgan tartib, O' va G' farqsiz", async () => {
    assert.deepEqual(await omon.find('ali'), [ali.id]) // "Aliyev" — qidirayotganning o'zi, chiqmaydi
    assert.deepEqual(await guli.find('ALI'), [ali.id, omon.id])
    assert.deepEqual(await ali.find("o'ktam gul"), [guli.id])
    assert.deepEqual(await ali.find('nora'), []) // o'rtasidan emas, so'z boshidan
    assert.deepEqual(await ali.find('g'), [])
    assert.deepEqual(await ali.find('%%'), [])
    assert.deepEqual(await ali.find('om_n'), [])
  })
  await test("raqam bo'yicha: faqat to'liq raqam; begonaning raqami javobda yo'q", async () => {
    assert.deepEqual(await ali.find('+998 00 300 00 02'), [guli.id])
    assert.deepEqual(await ali.find('00 300 00'), [])
    for (const text of ['003000002', 'gulnora']) assert.ok(!JSON.stringify(await ali.call('/api/friends/search', { text })).includes('003000002'), text)
  })
  await test('akkauntsiz do\'stlar ham, doimiy aloqa ham ochilmaydi', async () => {
    const b = browser(base)
    for (const p of ['search', 'add', 'accept', 'remove']) assert.equal((await b.call(`/api/friends/${p}`, { id: ali.id, text: 'ali' })).status, 401)
    assert.equal((await ali.open({ cookie: '' })).refused, 401)
    assert.equal((await ali.open({ origin: 'https://boshqa.example' })).refused, 403)
  })
  const a = await ali.open()
  let g = await guli.open()
  await test("so'rov → qabul: ikkala ekran darrov yangilanadi, raqam shundan keyin ko'rinadi", async () => {
    assert.equal((await ali.do('add', guli.id)).outgoing[0].id, guli.id)
    await until(() => at(g, 'incoming', ali.id), "so'rov yetib kelishi")
    assert.ok(!JSON.stringify([a.state, g.state]).includes('99800'))
    assert.equal((await ali.do('accept', guli.id)).status, 404) // o'z so'rovini o'zi qabul qila olmaydi
    await guli.do('accept', ali.id)
    const p = await until(() => at(a, 'friends', guli.id), "do'st bo'lish")
    assert.deepEqual([p.first, p.phone, p.online], ["G'ulnora", '998003000002', true])
    assert.equal(at(g, 'friends', ali.id).phone, '998003000001')
    assert.equal((await ali.do('add', guli.id)).friends.length, 1) // takror bosilsa ham bitta
  })
  await test("ikki tomon ham so'rasa, darrov do'st bo'lishadi", async () => {
    await ali.do('add', omon.id)
    const r = await omon.do('add', ali.id)
    assert.deepEqual([r.friends.length, r.incoming.length], [1, 0])
  })
  await test("rad etilgan odam bir hafta qayta so'ray olmaydi, rad etgan so'rasa bo'ladi", async () => {
    await omon.do('add', guli.id)
    await guli.do('remove', omon.id)
    assert.equal((await omon.do('add', guli.id)).error, 'declined')
    time += 7 * 24 * 60 * MIN
    assert.equal((await omon.do('add', guli.id)).status, 200)
    await guli.do('remove', omon.id)
    await guli.do('add', omon.id)
    assert.equal((await omon.do('accept', guli.id)).friends.length, 2)
  })
  await test("o'chirilsa, ikkalasida ham yo'qoladi va raqam yopiladi", async () => {
    const r = await omon.do('remove', guli.id)
    assert.ok(!r.friends.some((p) => p.id === guli.id))
    await until(() => !at(g, 'friends', omon.id), "o'chirish")
    assert.ok(!JSON.stringify(g.state).includes('003000003'))
  })
  await test("o'ziga, yo'q odamga yoki buzuq id bilan so'rov ketmaydi", async () => {
    assert.equal((await ali.do('add', ali.id)).error, 'self')
    assert.equal((await ali.do('add', 999)).status, 404)
    for (const id of ['1', null, -1, 1.5, { a: 1 }]) assert.equal((await ali.do('add', id)).status, 400, JSON.stringify(id))
    assert.equal((await ali.do('remove', 999)).status, 200)
  })
  await test('do\'stning mashinasi almashsa, darrov ko\'rinadi; buzuq xabar hech narsani buzmaydi', async () => {
    g.ws.send('{')
    g.ws.send('null')
    g.car('<script>')
    g.car(undefined)
    g.car('malibu')
    await until(() => at(a, 'friends', guli.id).car === 'malibu', 'mashina')
    const n = a.n
    g.car('malibu') // o'zgarmasa — qayta yuborilmaydi
    await sleep(60)
    assert.equal(a.n, n)
  })
  await test("sahifa yangilansa oflayn bo'lib ko'rinmaydi, butunlay yopilsa — oflayn", async () => {
    const n = a.n
    g.close()
    await sleep(20)
    g = await guli.open()
    await sleep(120)
    assert.equal(a.n, n)
    const second = await guli.open()
    g.close()
    await sleep(120)
    assert.equal(at(a, 'friends', guli.id).online, true) // ikkinchi oynasi ochiq
    second.close()
    await until(() => !at(a, 'friends', guli.id).online, 'oflayn')
    g = await guli.open()
    await until(() => at(a, 'friends', guli.id).online, 'yana onlayn')
  })
  await test('akkauntdan chiqilsa, aloqa darrov uziladi va do\'stlar oflayn ko\'radi', async () => {
    await guli.call('/api/auth/logout', {})
    await until(() => g.code === 4001, 'aloqa uzilishi')
    await until(() => !at(a, 'friends', guli.id).online, 'oflayn')
    assert.equal((await guli.open()).refused, 401)
  })
  await test("akkaunt o'chirilsa: bazada hech narsa qolmaydi, oynalari yopiladi, do'stlarining ro'yxatidan yo'qoladi", async () => {
    const [bek, dono] = [await signUp('Bek', 'Sobirov', '003000004'), await signUp('Dono', 'Karimova', '003000005')]
    for (const [x, y] of [[bek, ali], [bek, dono]]) await x.do('add', y.id)
    await ali.do('accept', bek.id)
    const [t1, t2, d, a2] = [await bek.open(), await bek.open(), await dono.open(), await ali.open()]
    assert.ok(at(a2, 'friends', bek.id) && at(d, 'incoming', bek.id))
    assert.equal((await browser(base).call('/api/auth/delete', {})).status, 401)
    const n = app.db.prepare('SELECT count(*) AS n FROM users').get().n
    const r = await bek.call('/api/auth/delete', {})
    assert.deepEqual([r.status, r.user, bek.sid], [200, null, null])
    await until(() => t1.code === 4001 && t2.code === 4001, 'oynalar yopilishi')
    await until(() => !at(a2, 'friends', bek.id) && !at(d, 'incoming', bek.id), "ro'yxatlardan yo'qolishi")
    assert.equal(app.db.prepare('SELECT count(*) AS n FROM users').get().n, n - 1)
    for (const [table, key] of [['users', 'phone'], ['telegram', 'phone'], ['tickets', 'phone'], ['sends', 'phone']]) assert.equal(app.db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${key} = ?`).get('998003000004').n, 0, table)
    assert.equal(app.db.prepare('SELECT count(*) AS n FROM sessions WHERE user = ?').get(bek.id).n, 0)
    assert.equal(app.db.prepare('SELECT count(*) AS n FROM friends WHERE a = ?1 OR b = ?1').get(bek.id).n, 0)
    assert.ok((await signUp('Bek', 'Sobirov', '003000004')).id) // qaytadan ro'yxatdan o'tsa bo'ladi
    for (const t of [d, a2]) t.close()
  })
  await test("bir oynadan yog'dirilgan xabarlar to'xtatiladi", async () => {
    const o = await omon.open()
    for (let i = 0; i < 3100; i++) o.car('malibu')
    await until(() => o.code, 'uzilish')
  })
  a.close()
  await app.close()

  await test('1-bosqichdagi baza yangilanadi, akkauntlar joyida qoladi', () => {
    const file = join(temp, 'eski.db')
    const old = new DatabaseSync(file)
    old.exec("CREATE TABLE users (id INTEGER PRIMARY KEY, first TEXT NOT NULL, last TEXT NOT NULL, phone TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, seen INTEGER NOT NULL)")
    old.prepare('INSERT INTO users VALUES (7, ?, ?, ?, 1, 1)').run("O'tkir", 'Sinovov', '998003000009')
    old.close()
    openDb(file).close()
    const db = openDb(file) // ikkinchi ochilishda qadam takrorlanmaydi
    const u = db.prepare('SELECT * FROM users').all()
    db.close()
    assert.equal(u.length, 1)
    assert.deepEqual([u[0].id, u[0].first, u[0].find, u[0].find === plain("O'tkir Sinovov")], [7, "O'tkir", 'otkir sinovov', true])
  })
}

console.log('\nOnlayn poyga')
{
  // tekshiruv cho'zilmasin: poyga vaqti 15 barobar tez yuradi
  const clock = () => performance.now() * 15
  const app = createApp({ dbFile: ':memory:', root: temp, now, log: (t) => crashes.push(t), grace: 80, clock, waits: { away: 400 } })
  const crashes = []
  const base = await listen(app.server)
  const QUARTER = 402.336
  const stock = { power: {}, gears: '' }
  let phone = 5_000_000

  async function player(first, car = 'malibu', build = stock) {
    const b = browser(base)
    const t = await b.start({ mode: 'register', agree: true, first, last: 'Sinovov', phone: '00' + ++phone })
    const p = { first, car, build, id: (await b.call('/api/auth/verify', { ticket: t.ticket, code: t.demoCode })).user.id }
    p.befriend = async (o) => { await b.call('/api/friends/add', { id: o.id }); await o.call('/api/friends/accept', { id: p.id }) }
    p.call = b.call
    // lag — sekin internet: hamma xabar shuncha kech boradi
    p.say = (t, data) => {
      const text = JSON.stringify({ t, ...data })
      const { ws } = p
      if (p.lag) setTimeout(() => ws.readyState === 1 && ws.send(text), p.lag)
      else ws.send(text)
    }
    p.connect = () => new Promise((res) => {
      const ws = (p.ws = new WebSocket(base.replace('http', 'ws') + '/ws', { headers: { cookie: 'uz_sid=' + b.sid, origin: base } }))
      ws.on('error', () => {})
      ws.on('open', () => { p.say('room.back', { room: p.room?.code ?? null }); res(p) })
      ws.on('message', (d) => {
        const m = JSON.parse(d)
        if (p.ws !== ws) return
        if (m.t === 'room') { p.room = m.room; p.why = m.why }
        else if (m.t === 'ask') p.asked = m
        else if (m.t === 'unask') p.asked = null
        else if (m.t === 'err') p.err = m
        else if (m.t === 'note') p.note = m
        else if (m.t === 'hi') p.hi = m
        else if (m.t === 'board') p.board = m
        else if (m.t === 'time') p.time = m
        else if (m.t === 'in') feed(p.race.others.get(m.id), m.list, m.n) || (p.broken = m)
        else if (m.t === 'go') p.start(m)
      })
    })
    p.me = () => ({ car: p.car, build: p.build })
    p.open = (track = 'karimov', length = QUARTER, ask) => { p.say('room.new', { ...p.me(), track, length, ask }); return until(() => p.room, 'xona') }
    p.join = async (host) => {
      host.say('room.ask', { id: p.id })
      await until(() => p.asked, 'taklif')
      p.say('room.join', { ...p.me(), room: p.asked.room })
      await until(() => host.room.members.some((m) => m.id === p.id) && p.room, 'qo\'shilish')
    }
    p.loaded = () => p.say('room.me', { here: true, loaded: p.room.rev, ready: true })
    p.err = null
    // Brauzer o'rnida: o'z mashinasini hisoblab, tugmalarini yuborib turadi
    p.start = ({ r, at }) => {
      const { track, length, members } = p.room
      const wet = track === 'bunyodkor'
      const spec = (m) => { const { car, build } = raceCar(p.room, m); return specOf(car, build) }
      const racer = createRacer(spec(p), length, wet)
      const others = new Map(members.filter((m) => m.id !== p.id).map((m) => [m.id, createRun(createRacer(spec(m), length, wet))]))
      const log = createLog()
      const plan = aiPlan(racer.spec, LEVELS[p.level ?? 'orta'], Math.random)
      const race = (p.race = { r, at, racer, others, log, n: 0, sent: 0 })
      p.board = null
      const timer = setInterval(() => {
        if (p.race !== race || p.board?.done || p.quit) return clearInterval(timer)
        for (const end = tickAt((clock() - at) / 1000); race.n < end; race.n++) {
          const input = aiInput(plan, racer, tickTime(race.n))
          record(log, race.n, input)
          step(racer, input, tickTime(race.n))
        }
        if (p.ws.readyState !== 1 || race.n < 1) return
        p.say('in', { r, n: race.n, list: log.list.slice(race.sent) })
        race.sent = log.list.length
      }, 5)
    }
    await p.connect()
    return p
  }
  const [ali, guli, omon, begona] = await Promise.all([player('Ali'), player('Guli', 'byd-song-plus'), player('Omon', 'supra-a80', { power: { ecu: 's2', boost: 's1' }, gears: '' }), player('Begona')])
  const all = [ali, guli, omon]
  await ali.befriend(guli)
  await ali.befriend(omon)
  const line2 = (seen, p) => seen.board?.list.find((x) => x.id === p.id)
  const line = (p) => line2(p, p)
  const start = async (...who) => {
    await until(() => who.every((p) => p.room?.rev === who[0].room.rev && !p.room.racing), 'xona holati')
    who.forEach((p) => p.loaded())
    await until(() => who[0].room.members.every((m) => m.loaded && m.ready), 'hamma tayyor')
    who[0].say('room.go')
    await until(() => who.every((p) => p.race && p.room.racing), 'start')
  }

  await test('bir xil tugmalar brauzerda ham, serverda ham mingdan birigacha bir xil vaqt beradi', () => {
    for (const [car, wet] of [['malibu', false], ['supra-a80', true], ['byd-song-plus', false]]) {
      const mine = createRacer(specOf(car, stock), QUARTER, wet)
      const log = createLog()
      const plan = aiPlan(mine.spec, LEVELS.orta, Math.random)
      let n = 0
      for (; mine.finish === null; n++) {
        const input = aiInput(plan, mine, tickTime(n))
        record(log, n, input)
        step(mine, input, tickTime(n))
      }
      // bo'lak-bo'lak va takrorlanib kelsa ham
      const run = createRun(createRacer(specOf(car, stock), QUARTER, wet))
      for (let k = 0; k < n + 50; k += 37) {
        assert.ok(feed(run, log.list.filter((e) => e[0] < k), k))
        ahead(run, k + 40) // taxmin asl hisobni buzmaydi
        advance(run, k)
      }
      assert.equal(run.racer.finish, mine.finish, car)
      assert.deepEqual(run.racer.shifts, mine.shifts)
    }
    assert.ok(Math.abs(tickTime(tickAt(0))) < 1e-9 && tickAt(-COUNTDOWN) === 0)
  })
  await test("xona ochib, faqat onlayn do'stni chaqirsa bo'ladi; qo'shilgan odam ko'rinadi", async () => {
    await ali.open('karimov', QUARTER, guli.id)
    await until(() => guli.asked, 'taklif')
    assert.deepEqual([guli.asked.from.first, guli.asked.track], ['Ali', 'karimov'])
    ali.say('room.ask', { id: begona.id })
    assert.equal((await until(() => ali.err, 'rad')).key, 'friend')
    begona.say('room.join', { ...begona.me(), room: ali.room.code }) // chaqirilmagan odam kodni bilsa ham kira olmaydi
    assert.equal((await until(() => begona.err, 'rad')).key, 'gone')
    guli.say('room.join', { ...guli.me(), room: guli.asked.room })
    await until(() => ali.room.members.length === 2 && guli.room, "qo'shilish")
    assert.equal(guli.asked, null)
    assert.deepEqual(guli.room.members.map((m) => [m.first, m.car]), [['Ali', 'malibu'], ['Guli', 'byd-song-plus']])
    assert.ok(!JSON.stringify(ali.room).includes('99800'))
  })
  await test('rad etilsa, chaqirgan odam biladi; oflayn do\'st chaqirilmaydi', async () => {
    ali.say('room.ask', { id: omon.id })
    await until(() => omon.asked, 'taklif')
    omon.say('room.no', { room: omon.asked.room })
    assert.equal((await until(() => ali.note, 'javob')).no, omon.id)
    omon.ws.close()
    await until(() => !app.live.rooms || app.live.online(omon.id) === false, 'oflayn')
    ali.err = null
    ali.say('room.ask', { id: omon.id })
    assert.equal((await until(() => ali.err, 'rad')).key, 'offline')
    await omon.connect()
  })
  await test('hamma yuklab, tayyor bo\'lmaguncha start yo\'q; kartani faqat xona egasi almashtiradi', async () => {
    guli.err = ali.err = null
    guli.say('room.set', { track: 'yangi' })
    assert.equal((await until(() => guli.err, 'rad')).key, 'host')
    ali.loaded()
    ali.say('room.go')
    assert.equal((await until(() => ali.err, 'rad')).key, 'wait')
    guli.loaded()
    await until(() => ali.room.members.every((m) => m.loaded), 'yuklandi')
    ali.say('room.set', { track: 'bunyodkor' })
    await until(() => guli.room.track === 'bunyodkor', 'karta')
    assert.ok(guli.room.members.every((m) => !m.loaded)) // yangi karta: hamma qaytadan yuklaydi
    ali.say('room.set', { track: 'karimov' })
    await until(() => guli.room.track === 'karimov', 'karta')
  })
  await test("ikki kishilik poyga: vaqtlar o'yindagi bilan aynan bir xil, g'olibni server aytadi", async () => {
    await start(ali, guli)
    await until(() => ali.board?.done && guli.board?.done, 'natija')
    assert.deepEqual(ali.board, guli.board)
    for (const p of [ali, guli]) assert.equal(line(p).finish, p.race.racer.finish)
    const [first, second] = ali.board.list.toSorted((a, b) => a.finish - b.finish)
    assert.deepEqual([first.place, second.place], [1, 2])
    // raqib ekranida ham o'sha poyga
    const seen = ali.race.others.get(guli.id)
    advance(seen, seen.want)
    assert.equal(seen.racer.finish, guli.race.racer.finish)
    await until(() => !ali.room.racing, 'xona bo\'shashi')
    assert.ok(ali.room.members.every((m) => !m.ready)) // keyingi poygaga qaytadan
  })
  await test("sekin internetdagi odam birinchi kelsa, birinchi bo'lib qoladi", async () => {
    await omon.join(ali)
    omon.lag = 60 // poyga vaqtida deyarli 1 soniya
    omon.level = 'qiyin'
    ali.level = 'oson'
    let early = null
    await start(ali, guli, omon)
    await until(() => { if (line(ali)?.finish && !line(omon)?.finish) early ??= line(ali).place; return ali.board?.done }, 'natija')
    assert.equal(line(omon).place, 1)
    assert.equal(line(omon).finish, omon.race.racer.finish)
    assert.equal(early, null) // hali aniq bo'lmagan o'rin aytilmaydi
    assert.deepEqual(ali.board.list.map((x) => x.place).toSorted(), [1, 2, 3])
    omon.lag = 0
  })
  await test("poygadan chiqib ketgan odam qolganlarga xalaqit bermaydi", async () => {
    await start(ali, guli, omon)
    await sleep(100)
    guli.quit = true
    guli.say('room.quit')
    await until(() => ali.board?.done, 'natija')
    assert.deepEqual([line(guli).out, line(guli).place, line(guli).finish], [true, null, null])
    assert.deepEqual([line(ali).place, line(omon).place].toSorted(), [1, 2])
    guli.quit = false
  })
  await test('aloqa qisqa uzilsa, poyga davom etadi; uzoq uzilsa, odam xonadan chiqadi', async () => {
    await start(ali, guli, omon)
    await until(() => guli.race.racer.x > 60, 'yurish')
    guli.ws.terminate()
    await sleep(60)
    await guli.connect()
    guli.race.sent = 0 // yo'lda yo'qolgani bo'lishi mumkin: hammasi boshidan
    await until(() => ali.board?.done && guli.board?.done, 'natija')
    assert.equal(line(guli).finish, guli.race.racer.finish)
    for (const [id, run] of guli.race.others) {
      advance(run, run.want)
      assert.equal(run.racer.finish, guli.board.list.find((x) => x.id === id).finish)
    }
    guli.ws.terminate()
    await until(() => ali.room.members.some((m) => !m.online), 'uzilgani')
    await until(() => ali.room.members.length === 2, 'chiqarilishi')
    await guli.connect()
    await until(() => guli.why, 'sababi')
    assert.equal(guli.room, null)
  })
  await test("sahifa yangilansa, odam xonasiga qaytadi; ikkinchi oynasi xonani tortib olmaydi", async () => {
    const { code } = omon.room
    const old = omon.ws
    omon.room = null
    await omon.connect() // birinchi oyna ochiq turibdi
    omon.say('time', { c: 1 })
    await until(() => omon.time, 'javob')
    assert.equal(omon.room, null)
    old.close()
    await until(() => !ali.room.members.at(-1).online, 'uzilgani')
    omon.ws.close()
    await omon.connect()
    assert.equal((await until(() => omon.room, 'xona')).code, code)
  })
  await test("klass xonasi: tez mashina tayyor bo'la olmaydi, start ham olmaydi; mashinasini almashtirsa, bo'ladi", async () => {
    await until(() => !ali.room.racing, "bo'shash")
    omon.err = ali.err = null
    omon.say('room.set', { mode: 'klass', klass: 'C' }) // qoidani faqat xona egasi tanlaydi
    assert.equal((await until(() => omon.err, 'rad')).key, 'host')
    for (const bad of [{ mode: 'klass' }, { mode: 'klass', klass: 'S' }, { mode: 'klass', klass: 5 }, { mode: 'teng' }, { mode: 'teng', car: 'yoq' }, { mode: 'yoq' }, { mode: ['klass'], klass: 'C' }, { mode: '__proto__' }]) {
      ali.err = null
      ali.say('room.set', bad)
      assert.equal((await until(() => ali.err, 'rad ' + JSON.stringify(bad))).key, 'rule')
    }
    assert.deepEqual([ali.room.mode, ali.room.klass, ali.room.car], ['erkin', null, null])
    omon.loaded()
    await until(() => ali.room.members.find((m) => m.id === omon.id).ready, 'tayyor')
    const { rev } = ali.room
    ali.say('room.set', { mode: 'klass', klass: 'C' })
    await until(() => omon.room.klass === 'C', 'qoida')
    const seen = () => ali.room.members.find((m) => m.id === omon.id)
    assert.deepEqual([ali.room.rev, seen().ready, classOf(omon.car, omon.build)], [rev, false, 'A']) // sahna o'zgarmadi, qayta yuklash kerak emas
    ali.loaded()
    omon.loaded() // "Tayyorman" deb yuborsa ham
    omon.time = null
    omon.say('time', { c: 1 })
    await until(() => omon.time, 'javob')
    assert.equal(seen().ready, false)
    ali.err = null
    ali.say('room.go')
    assert.equal((await until(() => ali.err, 'rad')).key, 'klass')
    assert.ok(ali.err.text.startsWith('Omonning mashinasi C klassdan'))
    const was = [omon.car, omon.build]
    ;[omon.car, omon.build] = ['matiz', { ...stock, power: { nitro: 's2' } }] // sekinroq klass kiradi
    omon.say('room.me', omon.me())
    await until(() => seen().car === 'matiz', 'mashina')
    await start(ali, omon)
    // ikki ballonli nitro foyda bermaydi: klass xonasida hammada zavodniki
    assert.notDeepEqual(specOf('matiz', omon.build), specOf('matiz', stock))
    assert.deepEqual(app.live.rooms.rooms.get(ali.room.code).round.runners.get(omon.id).run.racer.spec, specOf('matiz', stock))
    await until(() => ali.board?.done, 'natija')
    for (const p of [ali, omon]) assert.equal(line2(ali, p).finish, p.race.racer.finish)
    ;[omon.car, omon.build] = was
    omon.say('room.me', omon.me())
    await until(() => seen().car === was[0], 'mashina')
  })
  await test("teng mashina: hamma xona egasi tanlaganini zavod holatida haydaydi, tuningi foyda bermaydi", async () => {
    await until(() => !ali.room.racing, "bo'shash")
    const { rev } = ali.room
    ali.say('room.set', { mode: 'teng', car: 'nexia-2' })
    await until(() => omon.room.car === 'nexia-2', 'qoida')
    assert.deepEqual([omon.room.mode, omon.room.klass, omon.room.rev], ['teng', null, rev + 1]) // yangi mashina: hamma qaytadan yuklaydi
    await start(ali, omon)
    const runners = [...app.live.rooms.rooms.get(ali.room.code).round.runners.values()]
    assert.deepEqual(runners.map((r) => r.run.racer.spec), [specOf('nexia-2', stock), specOf('nexia-2', stock)])
    await until(() => ali.board?.done, 'natija')
    for (const p of [ali, omon]) assert.equal(line2(ali, p).finish, p.race.racer.finish)
    await until(() => !ali.room.racing, "bo'shash")
    ali.say('room.set', { mode: 'erkin' })
    await until(() => omon.room.mode === 'erkin', 'qoida')
    assert.deepEqual([omon.room.car, omon.room.rev, omon.room.members.find((m) => m.id === omon.id).car], [null, rev + 2, 'supra-a80'])
  })
  await test("kelajakni yoki o'tib ketgan qadamni yozib yutib bo'lmaydi", async () => {
    await start(ali, omon)
    const { r } = ali.race
    ali.quit = true // o'zi haydamaydi
    ali.say('in', { r, n: 100_000, list: [[0, 1], [432, 1]] })
    await sleep(40)
    const run = app.live.rooms.rooms.get(ali.room.code).round.runners.get(ali.id).run
    assert.ok(run.n < 2000 && run.racer.finish === null, 'server soatdan oldinga o\'tib ketdi')
    ali.err = null
    ali.say('in', { r, n: 100_001, list: [[500, 3]] })
    assert.equal((await until(() => ali.err, 'rad')).key, 'in')
    ali.say('room.quit')
    await until(() => omon.board?.done, 'natija')
    assert.equal(line2(omon, ali).out, true)
    ali.quit = false
  })
  await test('4 kishi, nam yo\'l; tor kartaga ko\'p odam sig\'maydi', async () => {
    const vali = await player('Vali', 'rx7-fd')
    await ali.befriend(vali)
    await guli.join(ali)
    await vali.join(ali)
    ali.err = null
    ali.say('room.set', { track: 'tungi' })
    assert.equal((await until(() => ali.err, 'rad')).key, 'full')
    ali.say('room.set', { track: 'bunyodkor' })
    await until(() => [ali, guli, omon, vali].every((p) => p.room.track === 'bunyodkor'), 'karta')
    await begona.befriend(ali)
    ali.err = null
    ali.say('room.ask', { id: begona.id })
    assert.equal((await until(() => ali.err, 'rad')).key, 'full')
    await start(ali, guli, omon, vali)
    await until(() => ali.board?.done, 'natija')
    for (const p of [ali, guli, omon, vali]) assert.equal(line2(ali, p).finish, p.race.racer.finish)
    assert.deepEqual(ali.board.list.map((x) => x.place).toSorted(), [1, 2, 3, 4])
    vali.say('room.out')
    await until(() => ali.room.members.length === 3, 'chiqish')
  })
  await test('xona egasi chiqsa, egalik keyingisiga o\'tadi; chiqarilgan odam sababini biladi; bo\'sh xona yopiladi', async () => {
    await until(() => !ali.room.racing, "bo'shash")
    ali.say('room.out')
    await until(() => !ali.room && omon.room.members.length === 2, 'chiqish')
    const [host, other] = omon.room.host === omon.id ? [omon, guli] : [guli, omon]
    other.why = null
    host.say('room.kick', { id: other.id })
    await until(() => other.why && !other.room, 'chiqarish')
    host.say('room.out')
    await until(() => !host.room, 'chiqish')
    assert.equal(app.live.rooms.rooms.size, 0)
  })
  await test("internetdagi saytda litsenziyasiz mashina bilan xonaga kirib bo'lmaydi; yangi nashr raqami ulanganda aytiladi", async () => {
    writeFileSync(join(temp, 'build.json'), JSON.stringify({ build: 'sinov-2', site: 'notijoriy' }))
    const mehmon = await player('Mehmon', 'ferrari')
    await until(() => mehmon.hi?.build === 'sinov-2', 'nashr raqami')
    mehmon.say('room.new', { ...mehmon.me(), track: 'karimov', length: QUARTER })
    await until(() => mehmon.err?.key === 'car', 'rad javobi')
    mehmon.car = 'malibu'
    await mehmon.open()
    mehmon.say('room.me', { car: 'zeekr-001', build: stock })
    mehmon.say('time', { c: 1 })
    await until(() => mehmon.time, 'javob')
    assert.equal(mehmon.room.members[0].car, 'malibu')
    mehmon.err = null
    mehmon.say('room.set', { mode: 'teng', car: 'ferrari' })
    assert.equal((await until(() => mehmon.err, 'rad')).key, 'rule')
    mehmon.say('room.out')
    rmSync(join(temp, 'build.json'))
  })
  await test("poyga paytida akkaunt o'chirilsa, raqib poygani tugatadi", async () => {
    const [sora, toxir] = [await player('Sora'), await player('Toxir')]
    await sora.befriend(toxir)
    await sora.open()
    await toxir.join(sora)
    await start(sora, toxir)
    await sleep(100)
    toxir.quit = true
    assert.equal((await toxir.call('/api/auth/delete', {})).status, 200)
    await until(() => sora.board?.done, 'natija')
    assert.deepEqual([sora.board.list.find((x) => x.id === sora.id).place, sora.board.list.find((x) => x.id === toxir.id).out], [1, true])
    await until(() => sora.room.members.length === 1, 'xonadan chiqishi')
    assert.deepEqual(crashes, [])
    sora.say('room.out')
  })
  await test('buzuq xabarlar serverni ham, xonani ham buzmaydi', async () => {
    await ali.open()
    await guli.join(ali)
    const junk = [null, undefined, -1, 1e99, '', 'x', [], {}, [[1]], '__proto__', { power: 5, gears: 7 }]
    for (const t of ['room.new', 'room.ask', 'room.join', 'room.no', 'room.me', 'room.set', 'room.go', 'room.kick', 'room.quit', 'in', 'time', 'yoq', '__proto__', 'constructor'])
      for (const v of junk) guli.say(t, { car: v, build: v, track: v, length: v, id: v, room: v, here: v, loaded: v, ready: v, mode: v, klass: v, n: v, list: v, r: v, c: v })
    guli.time = null
    guli.say('time', { c: 7 })
    await until(() => guli.time?.c === 7, 'javob')
    assert.equal(ali.room.members.length, 2)
    assert.deepEqual(crashes, [])
  })
  for (const p of [...all, begona]) p.ws.close()
  await app.close()
}

console.log('\nTelegram bot (soxta Telegram bilan)')
{
  const bot = fakeTelegram()
  const api = await listen(bot.server)
  const lines = []
  const app = createApp({ dbFile: ':memory:', token: bot.token, api, root: join(temp, 'dist'), now, log: (s) => lines.push(s), pause: 20 })
  const base = await listen(app.server)
  await until(() => app.tg.username, 'botning ulanishi')
  const enter = (b, t, code) => b.call('/api/auth/verify', { ticket: t.ticket, code })

  await test("yangi odam: havola → raqam → kod → akkaunt; kod saytga chiqmaydi", async () => {
    const b = browser(base)
    const t = await b.start({ ...WHO, phone: '00 200 00 01' })
    assert.deepEqual([t.state, t.link, t.demoCode], ['wait', `https://t.me/uz_sinov_bot?start=${t.ticket}`, undefined])
    let n = bot.sent.length
    bot.say(201, `/start ${t.ticket}`)
    assert.equal((await bot.next(201, n)).reply_markup.keyboard[0][0].request_contact, true)
    n = bot.sent.length
    bot.contact(201, '+998002000001')
    const code = codeIn(await bot.next(201, n))
    const s = await until(async () => { const v = await b.call('/api/auth/status', { ticket: t.ticket }); return v.state === 'sent' && v }, 'holat')
    assert.ok(!JSON.stringify(s).includes(code))
    assert.equal((await enter(b, t, code)).user.phone, '998002000001')
  })
  await test('ikkinchi kirishda kod darrov keladi', async () => {
    const b = browser(base)
    const n = bot.sent.length
    const t = await b.start({ mode: 'login', phone: '002000001' })
    assert.equal(t.state, 'sent')
    assert.equal((await enter(b, t, codeIn(await bot.next(201, n)))).status, 200)
  })
  await test('botni havolasiz (telefondan qidirib) ochsa ham kod keladi', async () => {
    const b = browser(base)
    const t = await b.start({ ...WHO, phone: '002000002' })
    let n = bot.sent.length
    bot.say(202, '/start')
    await bot.next(202, n)
    n = bot.sent.length
    bot.contact(202, '998002000002')
    assert.equal((await enter(b, t, codeIn(await bot.next(202, n)))).status, 200)
  })
  await test('birovning raqamini yuborib kod olib bo\'lmaydi', async () => {
    const b = browser(base)
    const t = await b.start({ ...WHO, phone: '002000003' })
    const n = bot.sent.length
    bot.contact(299, '998002000003', 203)
    const m = await bot.next(299, n)
    assert.equal(codeIn(m), undefined)
    assert.match(m.text, /sizning raqamingiz emas/)
    assert.equal((await b.call('/api/auth/status', { ticket: t.ticket })).state, 'wait')
  })
  await test('boshqa raqam yuborilsa, sayt buni aytadi, lekin raqamni oshkor qilmaydi', async () => {
    const b = browser(base)
    const t = await b.start({ ...WHO, phone: '002000004' })
    let n = bot.sent.length
    bot.say(204, `/start ${t.ticket}`)
    await bot.next(204, n)
    n = bot.sent.length
    bot.contact(204, '998002000044')
    assert.match((await bot.next(204, n)).text, /\+998 00 200 00 44/)
    const s = await b.call('/api/auth/status', { ticket: t.ticket })
    assert.equal(s.state, 'mismatch')
    assert.ok(!JSON.stringify(s).includes('002000044'))
    n = bot.sent.length
    const t2 = await b.start({ ...WHO, phone: '002000044' }) // raqamni to'g'rilasa — kod darrov ketadi
    assert.equal((await enter(b, t2, codeIn(await bot.next(204, n)))).status, 200)
  })
  await test('/start ikki marta bosilsa, ikkinchi kod ketmaydi', async () => {
    const b = browser(base)
    const t = await b.start({ mode: 'login', phone: '002000001' })
    const n = bot.sent.length
    bot.say(201, `/start ${t.ticket}`)
    const m = await bot.next(201, n)
    assert.equal(codeIn(m), undefined)
    assert.match(m.text, /yuqoridagi xabarda/)
  })
  await test('bot bloklangan bo\'lsa, qaytadan ulash so\'raladi', async () => {
    bot.blocked.add(202)
    const b = browser(base)
    const t = await b.start({ mode: 'login', phone: '002000002' })
    assert.equal(t.state, 'wait')
    bot.blocked.delete(202)
    let n = bot.sent.length
    bot.say(202, `/start ${t.ticket}`)
    await bot.next(202, n)
    n = bot.sent.length
    bot.contact(202, '998002000002')
    assert.equal((await enter(b, t, codeIn(await bot.next(202, n)))).status, 200)
  })
  await test("akkaunt o'chirilsa, Telegram ulanishi ham o'chadi: keyin bot qaytadan raqam so'raydi", async () => {
    const b = browser(base)
    let n = bot.sent.length
    const t = await b.start({ ...WHO, phone: '002000008' })
    bot.say(208, `/start ${t.ticket}`)
    await bot.next(208, n)
    n = bot.sent.length
    bot.contact(208, '998002000008')
    await enter(b, t, codeIn(await bot.next(208, n)))
    assert.equal((await b.call('/api/auth/delete', {})).status, 200)
    assert.equal(app.db.prepare('SELECT count(*) AS n FROM telegram WHERE chat = 208').get().n, 0)
    assert.equal((await b.start({ ...WHO, phone: '002000008' })).state, 'wait')
  })
  await test("bitta raqamga soatiga 8 tadan ko'p kod ketmaydi", async () => {
    time += 2 * 60 * MIN
    const b = browser(base)
    const from = bot.sent.length
    for (let i = 0; i < 8; i++) assert.equal((await b.start({ mode: 'login', phone: '002000002' })).status, 200)
    assert.equal((await b.start({ mode: 'login', phone: '002000002' })).status, 429)
    assert.equal(bot.sent.length - from, 8)
    time += 61 * MIN
    assert.equal((await b.start({ mode: 'login', phone: '002000002' })).status, 200)
  })
  await test('eskirgan havola, begona matn va guruh xabarlari botni buzmaydi', async () => {
    let n = bot.sent.length
    bot.say(205, '/start eskirgan-havola-123')
    assert.match((await bot.next(205, n)).text, /eskirgan/)
    n = bot.sent.length
    bot.raw({ chat: { id: -5, type: 'group' }, text: '/start' })
    bot.raw({ sticker: {} })
    bot.say(205, 'salom')
    assert.match((await bot.next(205, n)).text, /kirish kodini yuboradi/)
    assert.ok(!bot.sent.some((m) => m.chat_id === -5))
  })
  await test("Telegram bilan aloqa uzilsa, sayt tushunarli javob beradi va bot keyin o'zi tiklanadi", async () => {
    time += 2 * 60 * MIN
    bot.broken = true
    const b = browser(base)
    const r = await b.start({ mode: 'login', phone: '002000001' })
    assert.deepEqual([r.status, r.error], [503, 'telegram'])
    await until(() => lines.some((l) => /aloqa yo'q/.test(l)), 'aloqa uzilgani haqida yozuv')
    bot.broken = false
    bot.conflict = true
    await until(() => lines.some((l) => /boshqa joyda ham/.test(l)), 'ikkinchi bot haqida yozuv')
    bot.conflict = false
    const n = bot.sent.length
    bot.say(205, '/start')
    await bot.next(205, n)
    assert.ok(!lines.some((l) => l.includes(bot.token)), 'token yozuvlarga tushib qoldi')
  })
  await app.close()

  await test("token noto'g'ri bo'lsa, server aytadi va so'ramay qo'yadi", async () => {
    const log = []
    const bad = createApp({ dbFile: ':memory:', token: '2:XATO', api, root: temp, now, log: (s) => log.push(s), pause: 20 })
    const url = await listen(bad.server)
    await until(() => log.some((l) => /token noto'g'ri/.test(l)), 'token haqida yozuv')
    const n = bot.calls.length
    await sleep(100)
    assert.equal(bot.calls.length, n)
    const r = await browser(url).start({ ...WHO, phone: '002000009' })
    assert.deepEqual([r.status, r.demoCode], [503, undefined])
    await bad.close()
  })
  bot.server.closeAllConnections()
  bot.server.close()
}

rmSync(temp, { recursive: true, force: true })
console.log(`\n${errors ? `XATO: ${errors} ta` : 'Hammasi joyida'}: ${done} ta tekshiruv o'tdi`)
process.exitCode = errors ? 1 : 0
