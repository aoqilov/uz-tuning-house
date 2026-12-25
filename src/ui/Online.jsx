import { useEffect, useState } from 'react'
import { deleteAccount, logout, useAccount } from '../net/account'
import { phoneText } from '../net/fields'
import { useFriends } from '../net/friends'
import { goRoom, newRoom, useRoom } from '../net/room'
import { play } from '../sound'
import { useActiveCar, useStore } from '../store'
import { Privacy } from './Privacy'

// "Multiplayer" (akkaunt bilan): akkaunt, do'stlar soni, poyga xonasini ochish va akkauntdan chiqish
export function Online({ onBack, onFriends }) {
  const user = useAccount((a) => a.user)
  const showToast = useStore((s) => s.showToast)
  const car = useActiveCar()
  const friends = useFriends((f) => f.friends)
  const asks = useFriends((f) => f.incoming.length)
  const linked = useFriends((f) => f.live)
  const room = useRoom((r) => r.room)
  const live = friends.filter((p) => p.online).length
  const [busy, setBusy] = useState(false)
  const [page, setPage] = useState(null) // 'info' — ma'lumotlar haqida, 'delete' — o'chirishni tasdiqlash
  const open = (p) => { play(p ? 'option' : 'back'); setPage(p) }

  const leave = async (how, text) => {
    setBusy(true)
    try {
      await how()
      onBack()
      showToast(text)
    } catch (e) {
      play('no')
      showToast(e.text)
      setBusy(false)
    }
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      page ? open(null) : onBack()
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (page === 'info') return <div className="mm-box ac-me"><Privacy onBack={() => open(null)} /></div>
  if (page === 'delete')
    return (
      <div className="mm-box ac-me" role="alertdialog" aria-labelledby="ac-del">
        <h2 id="ac-del">Akkaunt o'chirilsinmi?</h2>
        <p>Ismingiz, raqamingiz va do'stlar ro'yxatingiz serverdan o'chadi, buni qaytarib bo'lmaydi. Garajdagi mashinangiz shu brauzerda qoladi.</p>
        <div className="tn-buttons">
          <button className="main" autoFocus onClick={() => open(null)}>Yo'q, qolsin</button>
          <button disabled={busy} onClick={() => leave(deleteAccount, "Akkauntingiz o'chirildi")}>{busy ? "O'chirilmoqda…" : "Ha, o'chirilsin"}</button>
        </div>
      </div>
    )
  return (
    <div className="mm-box ac-me">
      <h2>Multiplayer</h2>
      <dl>
        <div><dt>O'yinchi</dt><dd>{user.first} {user.last}</dd></div>
        <div><dt>Telefon</dt><dd>{phoneText(user.phone)}</dd></div>
        <div><dt>Mashina</dt><dd>{car.name}</dd></div>
        <div><dt>Do'stlar</dt><dd>{friends.length ? `${friends.length} ta, ${live} tasi onlayn` : "hali yo'q"}{asks > 0 && `, ${asks} ta yangi so'rov`}</dd></div>
      </dl>
      <p className={linked ? 'ac-hint' : 'fr-demo fr-late'} role="status">{linked ? "Poyga xonasini oching va do'stlaringizni chaqiring: 2–4 mashina birga start oladi." : 'Server bilan aloqa uzildi, qayta ulanmoqda…'}</p>
      <div className="tn-buttons"><button className="main" disabled={!linked} onClick={() => { play('open'); room ? goRoom() : newRoom() }}>{room ? 'Xonaga qaytish' : 'Poyga ochish'}</button><button onClick={onFriends}>Do'stlarim</button><button disabled={busy} onClick={() => leave(logout, 'Akkauntdan chiqdingiz')}>Akkauntdan chiqish</button></div>
      <p className="ac-or"><button onClick={() => open('info')}>Ma'lumotlarim haqida</button><button onClick={() => open('delete')}>Akkauntni o'chirish</button></p>
    </div>
  )
}
