import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CARS } from '../data'
import { cleanPhone, phoneText } from '../net/fields'
import { acceptFriend, addFriend, filterPeople, removeFriend, searchPlayers, useFriends } from '../net/friends'
import { askFriend, goRoom, useRoom } from '../net/room'
import { play } from '../sound'
import { useStore } from '../store'

const carName = (id) => CARS.find((c) => c.id === id)?.name ?? '—'
const SOFT = { in: "Do'st bo'lmoqchi", out: 'Javob kutilmoqda', none: "Raqami faqat do'stlarga ko'rinadi" }

// Hech kim topilmaganda — nima yozish kerakligi
const hint = (t) =>
  /\p{L}/u.test(t) ? (t.length < 2 ? 'Ismning kamida 2 ta harfini yozing.' : "Hech kim topilmadi. O'yinchi avval ro'yxatdan o'tgan bo'lishi kerak.")
  : cleanPhone(t) ? "Bu raqam bilan hech kim ro'yxatdan o'tmagan."
  : "Raqamni to'liq yozing. Masalan: +998 90 123 45 67"

// Do'stlarim: yozish — qidirish, ↑ ↓ tanlash, Enter — so'rov yuborish yoki qabul qilish, Esc — orqaga
export function Friends({ onBack }) {
  const { live, friends, incoming, outgoing } = useFriends()
  const [query, setQuery] = useState('')
  const [found, setFound] = useState({ q: '', list: [] })
  const [at, setAt] = useState(0)
  const [busy, setBusy] = useState(null)
  const [sure, setSure] = useState(null) // o'chirish ikkinchi bosishda bajariladi
  const sureTimer = useRef(0)
  const sent = useRoom((r) => r.sent)
  // xona bo'lmasa ochiladi va poyga ekrani o'zi chiqadi, bo'lsa — o'sha xonaga chaqiriladi
  const race = (p) => {
    const { room } = useRoom.getState()
    play('open')
    askFriend(p.id)
    if (room) goRoom()
  }
  const q = query.trim()

  useEffect(() => {
    if (!q) return
    let alive = true
    const id = setTimeout(async () => {
      try {
        const list = await searchPlayers(q)
        if (alive) setFound({ q, list })
      } catch (e) {
        if (alive) setFound({ q, list: [], error: e.text })
      }
    }, 350)
    return () => { alive = false; clearTimeout(id) }
  }, [q])
  useEffect(() => () => clearTimeout(sureTimer.current), [])

  const has = (list, p) => list.some((x) => x.id === p.id)
  const kind = (p) => (has(friends, p) ? 'friend' : has(incoming, p) ? 'in' : has(outgoing, p) ? 'out' : 'none')
  const near = filterPeople(friends, q)
  // yangi javob kelguncha oldingisidan faqat hozirgi matnga moslari turadi: Enter boshqa odamga so'rov yuborib qo'ymasin
  const others = (found.q === q ? found.list : filterPeople(found.list, q)).filter((p) => !has(near, p))
  const groups = q
    ? [["Do'stlarim orasida", near], ["Boshqa o'yinchilar", others.map((p) => friends.find((f) => f.id === p.id) ?? p)]]
    : [["Yangi so'rovlar", incoming], ["Do'stlarim", friends], ["Yuborilgan so'rovlar", outgoing]]
  const list = groups.flatMap(([, l]) => l)
  const sel = Math.max(0, Math.min(at, list.length - 1))

  const run = async (fn, p, sound) => {
    if (busy) return
    setBusy(p.id)
    try {
      await fn(p.id)
      play(sound)
    } catch (e) {
      play('no')
      useStore.getState().showToast(e.text)
    }
    setBusy(null)
  }
  const drop = (p) => {
    clearTimeout(sureTimer.current)
    if (sure === p.id) {
      setSure(null)
      run(removeFriend, p, 'back')
    } else {
      play('option')
      setSure(p.id)
      sureTimer.current = setTimeout(() => setSure(null), 3000)
    }
  }
  const buttons = {
    in: (p) => <><button className="add" disabled={busy} onClick={() => run(acceptFriend, p, 'open')}>Qabul qilish</button><button disabled={busy} onClick={() => run(removeFriend, p, 'back')}>Rad etish</button></>,
    out: (p) => <button disabled={busy} onClick={() => run(removeFriend, p, 'back')}>Bekor qilish</button>,
    none: (p) => <button className="add" disabled={busy} onClick={() => run(addFriend, p, 'open')}>Do'st bo'lish</button>,
    friend: (p) => <>{p.online && <button className="add" disabled={!live || sent.includes(p.id)} onClick={() => race(p)}>Poygaga chaqirish</button>}<button className={sure === p.id ? 'sure' : ''} disabled={busy} onClick={() => drop(p)}>{sure === p.id ? "Ha, o'chirish" : "O'chirish"}</button></>,
  }

  // Layout — Enter doim ekranda ko'rinib turgan ro'yxatga tegishli bo'ladi
  useLayoutEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onBack()
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (!list.length) return
        play('move')
        setAt((sel + (e.key === 'ArrowUp' ? -1 : 1) + list.length) % list.length)
      } else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') {
        // Enter faqat qo'shadi: do'st bexosdan o'chib ketmasin
        const p = list[sel]
        if (!e.repeat && p && kind(p) === 'none') run(addFriend, p, 'open')
        else if (!e.repeat && p && kind(p) === 'in') run(acceptFriend, p, 'open')
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  // { } shart: yangi brauzerlarda scrollIntoView Promise qaytaradi, React esa effekt qaytarganini tozalash funksiyasi deb chaqiradi
  useEffect(() => {
    document.querySelector('.fr-list tr.on')?.scrollIntoView({ block: 'nearest' })
  }, [sel])

  let i = -1
  return (
    <div className="mm-box fr">
      <h2>Do'stlarim</h2>
      {!live && <p className="fr-demo fr-late" role="status">Server bilan aloqa uzildi, qayta ulanmoqda…</p>}
      <input
        className="fr-find" type="search" autoFocus autoComplete="off" spellCheck="false" maxLength={60} placeholder="Ism yoki to'liq telefon raqami" aria-label="O'yinchi qidirish: ism yoki to'liq telefon raqami"
        value={query} onChange={(e) => (setQuery(e.target.value), setAt(0))}
      />
      <div className="fr-list">
        <table>
          <thead><tr><th>Ism</th><th>Telefon</th><th>Mashina</th><th /></tr></thead>
          {groups.map(([title, people]) => people.length > 0 && (
            <tbody key={title}>
              <tr><th className="fr-sec" colSpan={4} scope="colgroup">{title}</th></tr>
              {people.map((p) => {
                const n = ++i
                const k = kind(p)
                return (
                  <tr key={p.id} className={n === sel ? 'on' : ''} onPointerEnter={() => setAt(n)}>
                    <td>{k === 'friend' && <i className={p.online ? 'online' : ''} role="img" aria-label={p.online ? 'Onlayn' : 'Oflayn'} title={p.online ? 'Onlayn' : 'Oflayn'} />}{p.first} {p.last}</td>
                    <td className={k === 'friend' ? '' : 'fr-soft'}>{k === 'friend' ? phoneText(p.phone) : SOFT[k]}</td>
                    <td>{carName(p.car)}</td>
                    <td>{buttons[k](p)}</td>
                  </tr>
                )
              })}
            </tbody>
          ))}
        </table>
        {!list.length && <p className="fr-none">{!q ? "Hali do'stingiz yo'q. Ismi yoki telefon raqamini yozib qidiring." : found.q !== q ? 'Qidirilmoqda…' : found.error ?? hint(q)}</p>}
      </div>
    </div>
  )
}
