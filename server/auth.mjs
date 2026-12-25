import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { cleanName, cleanPhone, phoneText, plain } from '../src/net/fields.js'
import { atomic } from './db.mjs'

// ─────────────────────────────────────────────────────────────────────────────
//  Akkaunt: ro'yxatdan o'tish / kirish → 6 xonali kod (Telegram) → sessiya.
//  Har bir urinish — "ticket". Holati (state):
//    wait     — odam hali botga raqamini yubormagan
//    sent     — kod yuborilgan
//    mismatch — botdagi raqam saytda yozilganiga to'g'ri kelmadi
//    spent    — kod 5 marta xato yozilib bekor bo'ldi
// ─────────────────────────────────────────────────────────────────────────────

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
export const LIMITS = { ticket: 15 * MIN, code: 5 * MIN, tries: 5, resend: MIN, perHour: 8, perDay: 20, session: 90 * DAY }

// Foydalanuvchiga ko'rsatiladigan rad javobi
export class Refusal extends Error {
  constructor(status, key, text) {
    super(text)
    this.status = status
    this.key = key
  }
}

const sha = (s) => createHash('sha256').update(s).digest('hex')
const secs = (ms) => Math.max(0, Math.ceil(ms / 1000))

// demo — bot tokeni yo'q: kod Telegramga ketmaydi, javobning o'zida qaytadi
export function createAuth({ db, tg, demo = false, now = Date.now }) {
  const q = new Map()
  const sql = (text) => q.get(text) ?? q.set(text, db.prepare(text)).get(text)
  // kodlar bazada ochiq turmaydi; kalit faqat xotirada — server qayta yonsa, eski kodlar o'tmaydi
  const key = randomBytes(32)
  const seal = (ticket, code) => createHmac('sha256', key).update(`${ticket}:${code}`).digest('hex')

  const userBy = (phone) => sql('SELECT id, first, last, phone FROM users WHERE phone = ?').get(phone)
  const chatOf = (phone) => sql('SELECT chat FROM telegram WHERE phone = ?').get(phone)?.chat
  const phoneOf = (chat) => sql('SELECT phone FROM telegram WHERE chat = ?').get(chat)?.phone
  const find = (id) => sql('SELECT * FROM tickets WHERE id = ? AND until > ?').get(String(id ?? ''), now())
  const open = (id) => {
    const t = find(id)
    if (!t) throw new Refusal(410, 'expired', 'Vaqt tugadi. Qaytadan boshlang.')
    return t
  }

  const view = (t, code) => ({
    ticket: t.id, state: t.state, phone: t.phone, bot: tg?.username ?? null,
    link: tg?.username ? `https://t.me/${tg.username}?start=${t.id}` : null,
    codeIn: t.state === 'sent' ? secs(t.code_until - now()) : 0,
    resendIn: t.sent ? secs(t.sent + LIMITS.resend - now()) : 0,
    ...(demo && { demo: true, demoCode: code }),
  })

  async function sendCode(t) {
    const at = now()
    let row = null
    if (!demo) {
      const count = (from) => sql('SELECT count(*) AS n FROM sends WHERE phone = ? AND at > ?').get(t.phone, from).n
      if (count(at - HOUR) >= LIMITS.perHour || count(at - DAY) >= LIMITS.perDay)
        throw new Refusal(429, 'limit', "Bu raqamga juda ko'p kod so'raldi. Bir soatdan keyin urinib ko'ring.")
      row = sql('INSERT INTO sends (phone, at) VALUES (?, ?)').run(t.phone, at).lastInsertRowid
    }
    const code = String(randomInt(1_000_000)).padStart(6, '0')
    sql("UPDATE tickets SET state = 'sent', code = ?, code_until = ?, tries = 0, sent = ? WHERE id = ?").run(seal(t.id, code), at + LIMITS.code, at, t.id)
    if (demo) return code
    const chat = chatOf(t.phone)
    const result = await tg.send(
      chat,
      `DragSpeed42, ${t.mode === 'register' ? "ro'yxatdan o'tish" : 'kirish'} kodi:\n\n<code>${code}</code>\n\nKod 5 daqiqa amal qiladi. Uni o'yin oynasiga o'zingiz yozing, hech kimga aytmang. Kodni siz so'ramagan bo'lsangiz, bu xabarga e'tibor bermang.`,
      { remove_keyboard: true },
    )
    if (result === 'ok') return
    sql("UPDATE tickets SET state = 'wait', code = NULL, sent = 0 WHERE id = ?").run(t.id)
    sql('DELETE FROM sends WHERE id = ?').run(row)
    if (result !== 'blocked') throw new Refusal(503, 'telegram', "Telegramga kod yuborib bo'lmadi. Birozdan keyin qayta urinib ko'ring.")
    // odam botni bloklagan — endi saytda "botni oching" qadami qayta chiqadi
    sql('DELETE FROM telegram WHERE phone = ?').run(t.phone)
  }

  const newSession = (user) => {
    const token = randomBytes(32).toString('base64url')
    sql('INSERT INTO sessions (token, user, created, seen, until) VALUES (?, ?, ?, ?, ?)').run(sha(token), user, now(), now(), now() + LIMITS.session)
    return token
  }

  // Botdan kelgan odamga kod yuborish; bir daqiqa ichida ikkinchi marta yuborilmaydi
  const deliver = async (t) => {
    if (t.state === 'sent' && now() - t.sent < LIMITS.resend) return 'already'
    await sendCode(t)
    return 'sent'
  }

  return {
    async start({ mode, first, last, phone, agree }) {
      const p = cleanPhone(phone)
      const f = cleanName(first)
      const l = cleanName(last)
      const signUp = mode === 'register'
      if (!signUp && mode !== 'login') throw new Refusal(400, 'mode', "So'rov noto'g'ri.")
      if (signUp && !f) throw new Refusal(400, 'first', 'Ismingizni harflar bilan yozing.')
      if (signUp && !l) throw new Refusal(400, 'last', 'Familiyangizni harflar bilan yozing.')
      if (!p) throw new Refusal(400, 'phone', "Telefon raqami noto'g'ri. Masalan: 90 123 45 67")
      if (signUp && agree !== true) throw new Refusal(400, 'agree', "Ro'yxatdan o'tish uchun ma'lumotlaringiz saqlanishiga rozilik kerak.")
      if (signUp && userBy(p)) throw new Refusal(409, 'exists', "Bu raqam ro'yxatdan o'tgan. Akkauntingizga kiring.")
      if (!signUp && !userBy(p)) throw new Refusal(404, 'unknown', "Bu raqam ro'yxatda yo'q. Avval ro'yxatdan o'ting.")
      if (!demo && !tg.username) throw new Refusal(503, 'telegram', "Telegram bot hozir javob bermayapti. Birozdan keyin urinib ko'ring.")
      const id = randomBytes(18).toString('base64url')
      sql("INSERT INTO tickets (id, mode, first, last, phone, state, created, until) VALUES (?, ?, ?, ?, ?, 'wait', ?, ?)")
        .run(id, mode, signUp ? f : null, signUp ? l : null, p, now(), now() + LIMITS.ticket)
      const code = demo || chatOf(p) ? await sendCode(open(id)) : undefined
      return view(open(id), code)
    },

    status: (id) => view(open(id)),

    async resend(id) {
      const t = open(id)
      const left = t.sent + LIMITS.resend - now()
      if (left > 0) throw new Refusal(429, 'soon', `Yangi kodni ${secs(left)} soniyadan keyin so'rash mumkin.`)
      const code = demo || chatOf(t.phone) ? await sendCode(t) : undefined
      return view(open(id), code)
    },

    verify({ ticket, code }) {
      const t = open(ticket)
      const digits = String(code ?? '').replace(/\s/g, '')
      if (!/^\d{6}$/.test(digits)) throw new Refusal(400, 'code', "Kod 6 ta raqamdan iborat bo'ladi.")
      if (t.state !== 'sent' || !t.code) throw new Refusal(400, 'code', 'Avval yangi kod oling.')
      if (t.code_until <= now()) throw new Refusal(400, 'old', 'Kod eskirdi. Yangi kod oling.')
      if (!timingSafeEqual(Buffer.from(seal(t.id, digits)), Buffer.from(t.code))) {
        const left = LIMITS.tries - t.tries - 1
        if (left > 0) sql('UPDATE tickets SET tries = tries + 1 WHERE id = ?').run(t.id)
        else sql("UPDATE tickets SET state = 'spent', code = NULL WHERE id = ?").run(t.id)
        throw new Refusal(400, left > 0 ? 'code' : 'spent', left > 0 ? `Kod noto'g'ri. Yana ${left} ta urinish qoldi.` : 'Kod 5 marta xato yozildi va bekor qilindi. Yangi kod oling.')
      }
      return atomic(db, () => {
        if (!userBy(t.phone)) {
          if (t.mode !== 'register') throw new Refusal(404, 'unknown', "Bu raqam ro'yxatda yo'q. Avval ro'yxatdan o'ting.")
          // agreed — rozilik berilgan vaqt: ro'yxatdan o'tish ticket'i faqat rozilik bilan ochiladi
          sql('INSERT INTO users (first, last, phone, find, created, seen, agreed) VALUES (?, ?, ?, ?, ?, ?, ?)').run(t.first, t.last, t.phone, plain(`${t.first} ${t.last}`), now(), now(), t.created)
        }
        const user = userBy(t.phone)
        sql('DELETE FROM tickets WHERE phone = ?').run(t.phone)
        sql('DELETE FROM sends WHERE phone = ?').run(t.phone)
        return { user, token: newSession(user.id) }
      })
    },

    me(token) {
      if (!token) return null
      const s = sql('SELECT user, seen FROM sessions WHERE token = ? AND until > ?').get(sha(token), now())
      if (!s) return null
      if (now() - s.seen > HOUR) {
        // o'ynab yurgan odam 90 kundan keyin ham chiqib ketmaydi
        sql('UPDATE sessions SET seen = ?, until = ? WHERE token = ?').run(now(), now() + LIMITS.session, sha(token))
        sql('UPDATE users SET seen = ? WHERE id = ?').run(now(), s.user)
      }
      return sql('SELECT id, first, last, phone FROM users WHERE id = ?').get(s.user)
    },

    logout(token) {
      if (token) sql('DELETE FROM sessions WHERE token = ?').run(sha(token))
    },

    // Akkauntni o'chirish: sessiya va do'stlik yozuvlari users bilan birga o'chadi (db.mjs: ON DELETE CASCADE)
    remove(id) {
      atomic(db, () => {
        const { phone } = sql('SELECT phone FROM users WHERE id = ?').get(id)
        for (const table of ['telegram', 'tickets', 'sends', 'users']) sql(`DELETE FROM ${table} WHERE phone = ?`).run(phone)
      })
    },

    /* ── bot.mjs chaqiradi ── */

    // /start: 'sent' | 'already' | 'ask' (raqam kerak) | 'linked' | 'expired'
    async botStart(chat, id) {
      const phone = phoneOf(chat)
      const t = id ? find(id) : phone && sql('SELECT * FROM tickets WHERE phone = ? AND until > ? ORDER BY created DESC, rowid DESC').get(phone, now())
      if (id && !t) return 'expired'
      if (t) sql('UPDATE tickets SET chat = ? WHERE id = ?').run(chat, t.id)
      if (!phone || (t && t.phone !== phone)) return 'ask'
      return t ? deliver(t) : 'linked'
    },

    // odam o'z raqamini yubordi: 'sent' | 'already' | 'mismatch' | 'linked'
    async botContact(chat, phone) {
      atomic(db, () => {
        sql('DELETE FROM telegram WHERE phone = ? OR chat = ?').run(phone, chat)
        sql('INSERT INTO telegram (phone, chat, linked) VALUES (?, ?, ?)').run(phone, chat, now())
      })
      const mine = sql('SELECT * FROM tickets WHERE chat = ? AND until > ? ORDER BY created DESC, rowid DESC').get(chat, now())
      const t = mine?.phone === phone ? mine : sql('SELECT * FROM tickets WHERE phone = ? AND until > ? ORDER BY created DESC, rowid DESC').get(phone, now())
      if (t) return deliver(t)
      if (!mine) return 'linked'
      sql("UPDATE tickets SET state = 'mismatch', code = NULL WHERE id = ?").run(mine.id)
      return 'mismatch'
    },

    phoneOf: (chat) => phoneText(phoneOf(chat) ?? ''),

    clean() {
      sql('DELETE FROM tickets WHERE until <= ?').run(now())
      sql('DELETE FROM sessions WHERE until <= ?').run(now())
      sql('DELETE FROM sends WHERE at <= ?').run(now() - DAY)
    },
  }
}
