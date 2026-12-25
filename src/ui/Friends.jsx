import { useEffect, useState } from 'react'
import { CARS } from '../data'
import { friendIds, phoneText, searchPeople, setFriend } from '../friends'
import { play } from '../sound'

const carName = (id) => CARS.find((c) => c.id === id)?.name ?? '—'

// Do'stlarim (namuna): yozish — qidirish, ↑ ↓ tanlash, Enter — qo'shish, Esc — orqaga
export function Friends({ onBack }) {
  const [query, setQuery] = useState('')
  const [ids, setIds] = useState(friendIds)
  const [at, setAt] = useState(0)
  const list = searchPeople(query, ids)
  const sel = Math.min(at, list.length - 1)

  const toggle = (id) => {
    const on = !ids.includes(id)
    play(on ? 'open' : 'back')
    setFriend(id, on)
    setIds(friendIds())
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onBack()
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (!list.length) return
        play('move')
        setAt((sel + (e.key === 'ArrowUp' ? -1 : 1) + list.length) % list.length)
      } else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') {
        // Enter faqat qo'shadi: do'st bexosdan o'chib ketmasin
        if (!e.repeat && list[sel] && !ids.includes(list[sel].id)) toggle(list[sel].id)
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="mm-box fr">
      <h2>Do'stlarim</h2>
      <p className="fr-demo">Namuna: ro'yxatdagi odamlar va raqamlar o'ylab topilgan.</p>
      <input
        className="fr-find" type="search" autoFocus autoComplete="off" spellCheck="false" placeholder="Telefon raqami yoki ism" aria-label="Do'st qidirish: telefon raqami yoki ism"
        value={query} onChange={(e) => (setQuery(e.target.value), setAt(0))}
      />
      <div className="fr-list">
        <table>
          <thead><tr><th>Ism</th><th>Telefon</th><th>Mashina</th><th>1000 m</th><th /></tr></thead>
          <tbody>
            {list.map((p, i) => {
              const mine = ids.includes(p.id)
              return (
                <tr key={p.id} className={i === sel ? 'on' : ''} onPointerEnter={() => setAt(i)}>
                  <td><i className={p.online ? 'online' : ''} title={p.online ? 'Onlayn' : 'Oflayn'} />{p.name}</td>
                  <td>{phoneText(p.phone)}</td>
                  <td>{carName(p.car)}</td>
                  <td>{p.best.toFixed(3)}</td>
                  <td><button className={mine ? '' : 'add'} onClick={() => toggle(p.id)}>{mine ? "O'chirish" : "Qo'shish"}</button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!list.length && <p className="fr-none">{query.trim() ? 'Hech kim topilmadi. Raqam yoki ismni tekshiring.' : "Hali do'stingiz yo'q. Raqam yoki ism yozib qidiring."}</p>}
      </div>
    </div>
  )
}
