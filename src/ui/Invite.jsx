import { useAccount } from '../net/account'
import { decline, goRoom, join, useRoom } from '../net/room'
import { CARS } from '../data'
import { limitText } from '../race/modes'
import { TRACKS } from '../race/tracks'
import { play } from '../sound'
import { useStore } from '../store'

// Xona qoidasi: taklifni olgan odam mashinasi mosligini oldindan bilsin
const rule = (a) => (a.mode === 'klass' ? `, ${limitText(a.klass)}` : a.mode === 'teng' ? `, hammaga ${CARS.find((c) => c.id === a.car)?.name}` : '')

// Poygaga taklif: hamma ekranda ko'rinadi, faqat mashina haydayotganda chalg'itmaydi. Xonadan vaqtincha chiqqan odamga — qaytish tugmasi
export function Invite() {
  const { room, asks } = useRoom()
  const driving = useStore((s) => s.driving)
  const screen = useStore((s) => s.screen)
  const photo = useStore((s) => s.photo)
  const stale = useAccount((a) => a.stale) && !photo && screen !== 'race' && screen !== 'select'
  if (driving) return null
  const list = asks.filter((a) => a.room !== room?.code)
  const away = room && !photo && screen !== 'race' && screen !== 'select'
  if (!list.length && !away && !stale) return null
  return (
    <div className={screen === 'tune' ? 'inv top' : 'inv'}>
      {list.map((a) => (
        <div key={a.room} role="alert">
          <p><b>{a.from.first} {a.from.last}</b> sizni poygaga chaqiryapti<small>{TRACKS[a.track]?.label}, {Math.round(a.length)} metr{rule(a)}</small></p>
          <button className="yes" onClick={() => (play('open'), join(a))}>Qo'shilish</button>
          <button onClick={() => (play('back'), decline(a))}>Rad etish</button>
        </div>
      ))}
      {stale && (
        <div className="slim" role="status">
          <p>O'yin yangilandi</p>
          <button className="yes" onClick={() => location.reload()}>Sahifani yangilash</button>
        </div>
      )}
      {away && (
        <div className="slim">
          <p>Poyga xonasi: {room.members.map((m) => m.first).join(', ')}</p>
          <button className="yes" onClick={() => (play('open'), goRoom())}>Xonaga qaytish</button>
        </div>
      )}
    </div>
  )
}
