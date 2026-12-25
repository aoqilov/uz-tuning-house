import { cleanPhone, plain } from '../src/net/fields.js'
import { Refusal } from './auth.mjs'
import { atomic } from './db.mjs'

// Do'stlar: qidirish, so'rov, qabul qilish, o'chirish.
// Telefon raqami faqat do'stlarga ko'rinadi. Raqam bo'yicha qidiruv faqat to'liq raqam bilan: bo'laklab terib birovning raqamini topib bo'lmasin.
const WEEK = 7 * 24 * 3_600_000
const MAX = { friends: 200, sent: 50, found: 20 }

export function createFriends({ db, now, online }) {
  const q = new Map()
  const sql = (text) => q.get(text) ?? q.set(text, db.prepare(text)).get(text)
  const row = (me, id) => sql('SELECT a, b, state, at FROM friends WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)').get(me, id)
  const idOf = (id) => {
    if (!Number.isSafeInteger(id) || id < 1) throw new Refusal(400, 'id', "So'rov noto'g'ri.")
    return id
  }
  const room = (me) => {
    if (sql("SELECT count(*) AS n FROM friends WHERE (a = ?1 OR b = ?1) AND state = 'ok'").get(me).n >= MAX.friends) throw new Refusal(409, 'full', `Do'stlar soni ${MAX.friends} tadan oshmaydi.`)
  }
  const byName = (x, y) => Number(y.online ?? 0) - Number(x.online ?? 0) || x.first.localeCompare(y.first) || x.last.localeCompare(y.last)
  const card = ({ id, first, last, car }) => ({ id, first, last, car })

  return {
    // bir odamning to'liq ro'yxati: { friends, incoming, outgoing }
    of(me) {
      const all = sql(`
        SELECT u.id, u.first, u.last, u.phone, u.car, f.state, f.a FROM friends f
        JOIN users u ON u.id = CASE WHEN f.a = ?1 THEN f.b ELSE f.a END
        WHERE (f.a = ?1 OR f.b = ?1) AND f.state <> 'no' ORDER BY f.at DESC`).all(me)
      return {
        friends: all.filter((u) => u.state === 'ok').map((u) => ({ ...card(u), phone: u.phone, online: online(u.id) })).sort(byName),
        incoming: all.filter((u) => u.state === 'sent' && u.a !== me).map(card),
        outgoing: all.filter((u) => u.state === 'sent' && u.a === me).map(card),
      }
    },
    card: (id) => card(sql('SELECT id, first, last, car FROM users WHERE id = ?').get(id)),
    // ro'yxatida bu odam ko'rinadigan hamma: do'stlar va javob kutayotgan so'rovlar
    related: (me) => sql("SELECT CASE WHEN a = ?1 THEN b ELSE a END AS id FROM friends WHERE (a = ?1 OR b = ?1) AND state <> 'no'").all(me).map((r) => r.id),
    friendIds: (me) => sql("SELECT CASE WHEN a = ?1 THEN b ELSE a END AS id FROM friends WHERE (a = ?1 OR b = ?1) AND state = 'ok'").all(me).map((r) => r.id),

    search(me, text) {
      const t = String(text ?? '').slice(0, 60)
      if (/\p{L}/u.test(t)) {
        const words = plain(t).split(' ').filter(Boolean).slice(0, 4)
        if (words.join('').length < 2) return []
        const like = words.map((w) => `% ${w.replace(/[\\%_]/g, '\\$&')}%`)
        return sql(`SELECT id, first, last, car FROM users WHERE id <> ? ${"AND ' ' || find LIKE ? ESCAPE '\\' ".repeat(words.length)} ORDER BY seen DESC LIMIT ${MAX.found}`)
          .all(me, ...like).map(card).sort(byName)
      }
      const phone = cleanPhone(t)
      return phone ? sql('SELECT id, first, last, car FROM users WHERE phone = ? AND id <> ?').all(phone, me).map(card) : []
    },

    add(me, id) {
      if (idOf(id) === me) throw new Refusal(400, 'self', "O'zingizni do'st qilib bo'lmaydi.")
      if (!sql('SELECT 1 FROM users WHERE id = ?').get(id)) throw new Refusal(404, 'gone', "Bu o'yinchi topilmadi.")
      return atomic(db, () => {
        const r = row(me, id)
        if (r?.state === 'ok' || (r?.state === 'sent' && r.a === me)) return id // allaqachon bajarilgan
        if (r?.state === 'no' && r.a === me && now() - r.at < WEEK) throw new Refusal(409, 'declined', "Bu o'yinchi so'rovingizni qabul qilmagan. Bir haftadan keyin yana so'rash mumkin.")
        room(me)
        if (r?.state === 'sent') sql("UPDATE friends SET state = 'ok', at = ? WHERE a = ? AND b = ?").run(now(), id, me) // u ham so'ragan ekan
        else {
          if (sql("SELECT count(*) AS n FROM friends WHERE a = ? AND state = 'sent'").get(me).n >= MAX.sent) throw new Refusal(409, 'full', "Javob kutayotgan so'rovlaringiz juda ko'p. Avval keraksizini bekor qiling.")
          sql('DELETE FROM friends WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)').run(me, id)
          sql("INSERT INTO friends (a, b, state, at) VALUES (?, ?, 'sent', ?)").run(me, id, now())
        }
        return id
      })
    },
    accept(me, id) {
      if (row(me, idOf(id))?.state === 'ok') return id
      room(me)
      if (!sql("UPDATE friends SET state = 'ok', at = ? WHERE a = ? AND b = ? AND state = 'sent'").run(now(), id, me).changes) throw new Refusal(404, 'gone', "So'rov topilmadi, u bekor qilingan bo'lishi mumkin.")
      return id
    },
    // do'stni o'chirish, o'z so'rovini bekor qilish yoki kelgan so'rovni rad etish
    remove(me, id) {
      const r = row(me, idOf(id))
      if (r?.state === 'sent' && r.b === me) sql("UPDATE friends SET state = 'no', at = ? WHERE a = ? AND b = ?").run(now(), id, me)
      else if (r && r.state !== 'no') sql('DELETE FROM friends WHERE a = ? AND b = ?').run(r.a, r.b)
      return id
    },

    // true — o'zgardi
    setCar: (me, car) => typeof car === 'string' && /^[a-z0-9-]{1,40}$/.test(car) && sql('UPDATE users SET car = ?1 WHERE id = ?2 AND car IS NOT ?1').run(car, me).changes > 0,
    seen: (me) => sql('UPDATE users SET seen = ? WHERE id = ?').run(now(), me),
  }
}
