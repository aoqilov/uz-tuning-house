import { useFriends } from '../net/friends'
import { askFriend, kick, leaveRoom, myId, setMine, setRoom, startRace, useRoom } from '../net/room'
import { play } from '../sound'
import { useStore } from '../store'
import { Klass } from '../ui/Klass'
import { Credit, Gearbox, START, nameOf, resultRows, sec } from './bits'
import { CLASSES, classOf } from './klass'
import { LIMITS, MODES, fits, limitText, raceCar } from './modes'
import { READY_CARS, live, useRace } from './race'
import { specOf, statsOf } from './specs'
import { LENGTHS, TRACKS, trackImage, trackInfo } from './tracks'

// Onlayn poyga xonasi va natijasi. Holati — net/room.js, sahna bilan bog'lanishi — online.js

const status = (m, room) =>
  !m.online ? 'Aloqa uzildi' : !m.here ? 'Garajda' : room.racing ? 'Poygada' : !fits(room, m) ? 'Mashinasi mos emas' : !m.loaded ? 'Yuklanmoqda…' : m.ready || m.id === room.host ? 'Tayyor' : 'Tayyorlanmoqda'
const good = (m, room) => m.online && m.here && m.loaded && fits(room, m) && (m.ready || m.id === room.host)

// Xonada asosiy tugma: egasi — start, qolganlar — "Tayyorman"
function mainAction() {
  const { room } = useRoom.getState()
  const me = room?.members.find((m) => m.id === myId())
  if (!me) return {}
  const late = room.members.find((m) => m.id !== me.id && !good(m, room))
  const wait = room.racing ? 'Poyga ketmoqda…' : !fits(room, me) ? 'Mashinangiz mos emas' : !me.loaded ? 'Yuklanmoqda…' : null
  if (me.id !== room.host) return { text: wait ?? (me.ready ? 'Tayyor emasman' : 'Tayyorman'), off: !!wait, soft: me.ready, run: () => setMine({ ready: !me.ready }) }
  return { text: wait ?? 'Boshlash', off: !!wait || room.members.length < 2 || !!late, late, run: startRace }
}
export function pressMain() {
  const { off, run } = mainAction()
  if (off || !run) return
  play('open')
  run()
}

// Kim qaysi mashinada: xona egasi tanlaydi, qolganlar ko'radi (modes.js)
function Rule({ room, me, host }) {
  const off = !host || room.racing
  const mine = classOf(me.car, me.build)
  const set = (data) => (play('option'), setRoom(data))
  const start = { klass: { klass: LIMITS.includes(mine) ? mine : LIMITS.at(-1) }, teng: { car: me.car } }
  return (
    <section>
      <h2>Mashinalar{!host && <small> xona egasi tanlaydi</small>}</h2>
      <div className="rc-row">
        {Object.entries(MODES).map(([id, m]) => (
          <button key={id} disabled={off} className={id === room.mode ? 'on' : ''} aria-pressed={id === room.mode} onClick={() => id !== room.mode && set({ mode: id, ...start[id] })}><b>{m.label}</b><small>{m.desc}</small></button>
        ))}
      </div>
      {room.mode === 'klass' && (
        <>
          {host && (
            <div className="rc-klass four" role="group" aria-label="Eng tez klass">
              {CLASSES.filter((c) => LIMITS.includes(c.id)).map((c) => (
                <button key={c.id} disabled={off} style={{ '--k': c.color }} className={c.id === room.klass ? 'on' : ''} aria-pressed={c.id === room.klass} aria-label={limitText(c.id)} onClick={() => set({ klass: c.id })}><b>{c.id}</b>{c.id === mine && <small>sizniki</small>}</button>
              ))}
            </div>
          )}
          <p className="rc-note"><b>{limitText(room.klass)}</b> poyga qila oladi, kuchaytirish ham hisobga olinadi. Nitro hammada bir xil: kichik ballon.</p>
        </>
      )}
      {room.mode === 'teng' && (
        <>
          {host && (
            <div className="rc-same" role="group" aria-label="Hammaga beriladigan mashina">
              {READY_CARS.map((c) => (
                <button key={c.id} disabled={off} className={c.id === room.car ? 'on' : ''} aria-pressed={c.id === room.car} aria-label={c.name} title={c.name} onClick={() => set({ car: c.id })}><Klass id={classOf(c.id, STOCK)} /><b>{c.model}</b></button>
              ))}
            </div>
          )}
          <p className="rc-note">Hamma <b>{nameOf(room.car)}</b> haydaydi, zavod holatida. Rangi va nomeri o'zingizniki, mashinangiz garajda kutib turadi.</p>
        </>
      )}
    </section>
  )
}
const STOCK = { power: {}, gears: '' }

export function Lobby({ car }) {
  const { room, sent } = useRoom()
  const { live: linked, friends } = useFriends()
  const build = useStore((s) => s.build)
  const { closeRace, openPower, openSelect } = useStore.getState()
  if (!room) return null
  const me = room.members.find((m) => m.id === myId())
  const host = room.host === me?.id
  const track = TRACKS[room.track]
  const full = room.members.length >= track.max
  const inside = new Set(room.members.map((m) => m.id))
  const free = friends.filter((f) => f.online && !inside.has(f.id))
  const same = room.mode === 'teng'
  const stats = statsOf(car.id, same ? STOCK : build, !!track.wet)
  const odd = me && !fits(room, me)
  const main = mainAction()
  return (
    <div className="rc-setup rc-lobby">
      <header>
        <h1>Poyga xonasi</h1>
        <p><Klass id={classOf(car.id, same ? STOCK : build)} /> {car.name}: <b>{stats.hp} o.k.</b> · 0–100 <b>{sec(stats.t100, 1)} s</b></p>
        {!same && <p><button className="rc-link" onClick={() => (play('open'), openPower())}>Kuchaytirish</button> · <button className="rc-link" onClick={() => (play('open'), openSelect())}>Mashinani almashtirish</button></p>}
        {odd && <p className="rc-warn" role="status">Bu xonada {limitText(room.klass)} poyga qiladi. Sekinroq mashina tanlang{fits(room, { car: me.car, build: STOCK }) && ' yoki kuchaytirishni yeching'}.</p>}
      </header>
      {!linked && <p className="rc-note rc-warn" role="status">Server bilan aloqa uzildi, qayta ulanmoqda…</p>}
      <section>
        <h2>O'yinchilar: {room.members.length} / {track.max}</h2>
        <ul className="rc-people" aria-live="polite">
          {room.members.map((m) => {
            const drives = raceCar(room, m)
            return (
            <li key={m.id} className={good(m, room) ? 'ok' : ''}>
              <b>{m.first} {m.last}{m.id === me?.id && ' (siz)'}</b>
              <small><Klass id={classOf(drives.car, drives.build)} /> {nameOf(drives.car)} · {specOf(drives.car, drives.build).hp} o.k.{m.id === room.host && ' · xona egasi'}</small>
              <span>{status(m, room)}</span>
              {host && m.id !== me.id && !room.racing && <button className="rc-link" onClick={() => (play('back'), kick(m.id))} aria-label={`${m.first} ni xonadan chiqarish`}>Chiqarish</button>}
            </li>
            )
          })}
        </ul>
      </section>
      <section>
        <h2>Do'st chaqirish</h2>
        {full ? <p className="rc-note">Bu kartaga {track.max} ta mashina sig'adi, bo'sh joy qolmadi.</p>
          : !free.length ? <p className="rc-note">{room.members.length > 1 ? "Boshqa onlayn do'stingiz yo'q." : "Hozir onlayn do'stingiz yo'q. O'yinga kirsa, shu yerda chiqadi."}</p>
          : (
            <ul className="rc-people">
              {free.map((f) => {
                const wait = sent.includes(f.id)
                return (
                  <li key={f.id}>
                    <b>{f.first} {f.last}</b>
                    <small>{nameOf(f.car)}</small>
                    <button className="rc-ask" disabled={wait} onClick={() => (play('option'), askFriend(f.id))}>{wait ? 'Javob kutilmoqda' : 'Chaqirish'}</button>
                  </li>
                )
              })}
            </ul>
          )}
      </section>
      {me && <Rule room={room} me={me} host={host} />}
      <section>
        <h2>Karta{!host && <small> xona egasi tanlaydi</small>}</h2>
        <div className="rc-pick">
          {Object.entries(TRACKS).map(([id, t]) => {
            const small = t.max < room.members.length
            return (
              <button key={id} disabled={!host || small || room.racing} className={id === room.track ? 'on' : ''} aria-pressed={id === room.track} title={small ? `Bu kartaga ${t.max} ta mashina sig'adi` : t.label} aria-label={t.label} onClick={() => (play('option'), setRoom({ track: id }))}>
                <img src={trackImage(id)} alt="" width="640" height="360" />
              </button>
            )
          })}
        </div>
        <p className="rc-note"><b>{track.label}</b>. {trackInfo(track)}</p>
        {track.osm && <Credit srtm={track.srtm} />}
        <h2>Masofa</h2>
        <div className="rc-row two">
          {LENGTHS.map((m) => (
            <button key={m} disabled={!host || room.racing} className={m === room.length ? 'on' : ''} aria-pressed={m === room.length} onClick={() => (play('option'), setRoom({ length: m }))}><b>{Math.round(m)} m</b></button>
          ))}
        </div>
      </section>
      <Gearbox car={car} />
      <footer>
        {host && main.late && !room.racing && me.loaded && <p>{main.late.first}: {status(main.late, room).toLowerCase().replace('…', '')}</p>}
        <button onClick={() => (play('back'), leaveRoom(), closeRace())}>Xonadan chiqish</button>
        <button className={main.soft ? '' : 'main'} disabled={main.off} onClick={pressMain}>{main.text}</button>
      </footer>
    </div>
  )
}

/* ── Natija ── o'rinlarni server aytadi; hali yo'ldagi raqib marraga yetgach jadval to'ladi ── */

export function OnlineResult({ car }) {
  const { room, board } = useRoom()
  const q = useRace((s) => s.result)
  const { you, net } = live
  if (!room || !you) return null
  const people = [{ who: myId(), name: 'Siz', id: car.id }, ...useRace.getState().rivals]
  const line = (p) => (board?.r === net?.r && board?.list.find((x) => x.id === p.who)) || {}
  const all = people.map((p) => ({ ...p, ...line(p), car: p.id }))
  const [me, ...others] = all
  const many = all.length > 2
  const win = me.place === 1
  const own = me.finish ?? you.finish
  // g'olib — ikkinchi kelgandan qancha oldinda, qolganlar — birinchidan qancha orqada
  const times = others.map((r) => r.finish).filter((t) => t != null)
  const gap = me.place && times.length ? Math.abs(own - Math.min(...times)) : null
  const single = you.spec.gears.length === 1
  return (
    <div className={`rc-result ${win ? 'win' : 'lose'}`} style={{ '--cols': all.length }} role="dialog" aria-label="Poyga natijasi">
      <h1>{me.out ? 'Poyga tugamadi' : win ? "G'alaba!" : !me.place ? 'Natija aniqlanmoqda…' : many ? `${me.place}-o'rin` : 'Yutqazdingiz'}</h1>
      <p>
        {me.out ? "Marraga yetib bormadingiz" : gap !== null ? `${many && !win ? 'Birinchidan ' : ''}${sec(gap)} soniya ${win ? 'oldinda' : 'orqada'}` : win ? 'Raqiblar marraga yetib bormadi' : 'Raqiblar hali yo\'lda'}
        {q.record && <em>{q.was === null ? 'Birinchi natija' : 'Yangi rekord!'}</em>}
      </p>
      <table>
        <thead><tr><th />{all.map((r) => <th key={r.who}>{r.out ? 'Chiqib ketdi' : r.place ? `${r.place}-o'rin` : 'Yo\'lda'}<small>{r.name}<br />{nameOf(r.car)}</small></th>)}</tr></thead>
        <tbody>
          {resultRows(you.track).map(([name, f]) => (
            <tr key={name}><td>{name}</td>{all.map((r) => <td key={r.who}>{f(r === me && !r.out ? { ...r, finish: own, t100: you.t100, t402: you.t402, trap: you.trap } : r)}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <ul>
        {you.start && <li>{START[you.start]}{you.react > 0.05 && `, ${sec(you.react, 2)} s kechikish`}</li>}
        {!single && !live.auto && you.shifts.length > 0 && <li>A'lo almashtirish: {you.shifts.filter((x) => x === 'zor').length} / {you.shifts.length}</li>}
        {q.best != null && !q.record && <li>Rekordingiz: {sec(q.best)} s</li>}
      </ul>
      <footer>
        <button className="main" onClick={() => (play('open'), useRace.getState().setup())}>Xonaga qaytish</button>
      </footer>
    </div>
  )
}
