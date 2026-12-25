import { useEffect, useMemo, useRef, useState } from 'react'
import { play } from '../sound'
import { useStore } from '../store'
import { Klass } from '../ui/Klass'
import { useRoom } from '../net/room'
import { Credit, Gearbox, START, kmh, nameOf, resultRows, sec } from './bits'
import { Lobby, OnlineResult, pressMain } from './Lobby'
import { openLobby, quitRace } from './online'
import { CLASSES, classOf } from './klass'
import { bindKeys, live, onRace, recordOf, useRace, useRaceCar } from './race'
import { PERFECT } from './sim'
import { LEVELS, partsOf, specOf, statsOf } from './specs'
import { LENGTHS, MAX_PLAYERS, TRACKS, trackImage, trackInfo } from './tracks'
import './race.css'

// ─────────────────────────────────────────────────────────────────────────────
//  Poyga interfeysi. Tez o'zgaradigan raqamlar React'siz, to'g'ridan-to'g'ri DOM ga yoziladi (useLive).
// ─────────────────────────────────────────────────────────────────────────────

function useLive(fn) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    let id
    const loop = () => {
      if (live.you) ref.current()
      id = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(id)
  }, [])
}

/* ── Taxometr ── */

const A0 = -225 // boshlanish burchagi, gradus
const SWEEP = 250
const polar = (r, deg) => [110 + r * Math.cos((deg * Math.PI) / 180), 110 + r * Math.sin((deg * Math.PI) / 180)]
const arc = (r, a, b) => {
  const [x0, y0] = polar(r, a)
  const [x1, y1] = polar(r, b)
  return `M${x0} ${y0}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x1} ${y1}`
}

function Tacho({ spec, wet }) {
  const max = Math.ceil((spec.redline * 1.06) / 1000) * 1000
  const deg = (rpm) => A0 + (rpm / max) * SWEEP
  const needle = useRef()
  const gear = useRef()
  const speed = useRef()
  const lamp = useRef()
  const nos = useRef()
  const grip = useRef()
  const box = useRef()
  const single = spec.gears.length === 1
  const big = max > 12000 ? 2000 : 1000
  const ticks = useMemo(() => Array.from({ length: max / (big / 2) + 1 }, (_, i) => (i * big) / 2), [max, big])

  useLive(() => {
    const r = live.you
    const shake = r.limiter ? (Math.random() - 0.5) * 2.4 : 0
    needle.current.setAttribute('transform', `rotate(${deg(Math.min(r.rpm, max)) + shake} 110 110)`)
    gear.current.textContent = !r.launched ? 'N' : single ? 'D' : r.gear + 1
    speed.current.textContent = kmh(live.view[0].v)
    const k = r.rpm / r.spec.redline
    const last = r.gear === spec.gears.length - 1
    const go = r.launched && r.finish === null && !last && !r.cut
    lamp.current.className = go && k > PERFECT[1] ? 'red' : go && k >= PERFECT[0] ? 'on' : go && k >= PERFECT[0] - 0.07 ? 'soon' : ''
    nos.current.style.transform = `scaleX(${r.nos})`
    if (grip.current) {
      const k = 1 - Math.min(1, Math.max(live.view[0].skid, r.aqua > 0 ? 0.9 : 0))
      grip.current.style.transform = `scaleX(${k})`
      grip.current.className = k < 0.55 ? 'bad' : k < 0.85 ? 'mid' : ''
    }
    box.current.classList.toggle('staged', !r.launched)
    box.current.classList.toggle('nos-on', r.nosOn)
  })

  return (
    <div className="rc-dash" ref={box}>
      <div className="rc-dial">
        <svg viewBox="0 0 220 220" aria-hidden="true">
          <circle cx="110" cy="110" r="104" className="face" />
          <path d={arc(95, deg(0), deg(max))} className="rim" />
          {!single && <path d={arc(95, deg(spec.redline * PERFECT[1]), deg(max))} className="redzone" />}
          <path d={arc(95, deg(spec.launch[0]), deg(spec.launch[1]))} className="zone launch" />
          {!single && <path d={arc(95, deg(spec.redline * PERFECT[0]), deg(spec.redline * PERFECT[1]))} className="zone shift" />}
          {ticks.map((n) => {
            const major = n % big === 0
            const [x0, y0] = polar(major ? 80 : 85, deg(n))
            const [x1, y1] = polar(90, deg(n))
            const [tx, ty] = polar(67, deg(n))
            return (
              <g key={n}>
                <path d={`M${x0} ${y0}L${x1} ${y1}`} className={major ? 'tick major' : 'tick'} />
                {major && <text x={tx} y={ty + 5}>{n / 1000}</text>}
              </g>
            )
          })}
          <path ref={needle} d="M96 107.4L190 109.4V110.6L96 112.6Z" className="needle" />
          <circle cx="110" cy="110" r="9" className="hub" />
        </svg>
        <div className="rc-gear" ref={gear}>N</div>
        <i ref={lamp} />
        <div className="rc-speed"><b ref={speed}>0</b><small>km/soat</small></div>
      </div>
      <div className="rc-nos"><span>NITRO</span><div><i ref={nos} /></div></div>
      {wet && <div className="rc-nos rc-grip"><span>YOPISHISH</span><div><i ref={grip} /></div></div>}
    </div>
  )
}

/* ── Yuqoridagi yo'l chizig'i ── */

function Progress({ names }) {
  const bar = useRef()
  const time = useRef()
  const gap = useRef()
  const left = useRef()
  useLive(() => {
    const { you, racers } = live
    for (const dot of bar.current.children) {
      const i = dot.dataset.i
      if (i && racers[i]) dot.style.left = `${Math.min(100, (live.view[i].x / you.track) * 100)}%`
    }
    time.current.textContent = sec(Math.max(0, you.finish ?? live.t), 2)
    left.current.textContent = `${Math.max(0, Math.round(you.track - you.x))} m`
    const d = you.x - Math.max(...racers.slice(1).map((r) => r.x)) // eng oldindagi raqibga nisbatan
    const run = live.t > 0.4 && you.finish === null
    gap.current.textContent = run ? `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} m` : ''
    gap.current.className = d >= 0 ? 'ahead' : 'behind'
  })
  return (
    <div className="rc-top">
      <div className="rc-time"><b ref={time}>0.00</b><small>soniya</small></div>
      <div className="rc-line">
        <div className="rc-bar" ref={bar}>
          {[...Array(9)].map((_, i) => <u key={i} style={{ left: `${(i + 1) * 10}%` }} />)}
          {names.map((name, i) => <i key={i} data-i={i} className={i ? `rival r${i}` : 'you'} title={name} />).reverse()}
        </div>
        <div className="rc-legend"><span className="you">Siz</span><em ref={gap} /><span>{names.slice(1).map((name, i) => <b key={i} className={`r${i + 1}`}>{name}</b>)}</span></div>
      </div>
      <div className="rc-time end"><b ref={left}>—</b><small>marragacha</small></div>
    </div>
  )
}

/* ── O'rtadagi xabarlar: 3-2-1, start va almashtirish bahosi ── */

const SAY = {
  start: { zor: ["ZO'R START!", 'good'], sust: ["Sust start: aylanish past edi", 'bad'], shataks: ['Shataksirash: aylanish baland edi', 'bad'] },
  shift: { zor: ["ZO'R!", 'good'], yaxshi: ['Yaxshi', 'ok'], erta: ['Erta', 'bad'], kech: ['Kech', 'bad'] },
}
function Calls() {
  const [call, setCall] = useState(null)
  const [count, setCount] = useState(null)
  const n = useRef(0)
  useEffect(() => {
    let timer
    const off = onRace((name, data) => {
      if (name === 'count') return setCount(null), setCall(null)
      if (name === 'beep') return setCount(data)
      if (name === 'go') {
        setCount('GO!')
        clearTimeout(timer)
        timer = setTimeout(() => setCount(null), 900)
        return
      }
      if (name === 'finish') return setCall({ id: ++n.current, text: data === 1 ? "G'ALABA!" : data && live.racers.length > 2 ? `${data}-O'RIN` : 'MARRA', kind: data === 1 ? 'good big' : 'ok big' })
      const c = SAY[name]?.[data]
      if (c) setCall({ id: ++n.current, text: c[0], kind: c[1] })
    })
    return () => (off(), clearTimeout(timer))
  }, [])
  return (
    <>
      {count !== null && <div key={count} className={`rc-count${count === 'GO!' ? ' go' : ''}`} aria-live="assertive">{count}</div>}
      {call && <div key={call.id} className={`rc-call ${call.kind}`}>{call.text}</div>}
    </>
  )
}

const Key = ({ children }) => <kbd>{children}</kbd>
function Keys({ single, auto }) {
  return (
    <div className="rc-keys">
      <span><Key>↑</Key> gaz</span>
      {!single && !auto && <span><Key>Bo'sh joy</Key> uzatma</span>}
      <span><Key>Shift</Key> nitro</span>
      <span><Key>C</Key> kamera</span>
      <span><Key>Esc</Key> chiqish</span>
    </div>
  )
}

// Poyga qayerdan ochilgan bo'lsa, o'sha yerga qaytadi
const useHome = () => useStore((s) => (s.from === 'menu' ? 'Menyuga' : 'Garajga'))

/* ── Karta tanlash ── orqada tanlangan trassa ustidan kamera uchib o'tadi (RaceScene → RaceCamera) ── */

// Avval karta belgilanadi, sahna bir kadrdan keyin almashadi: yangi trassani yasash ekranni bir zum band qiladi
function pickTrack(id) {
  play('option')
  document.querySelectorAll('.rc-maps button').forEach((b) => b.classList.toggle('on', b.dataset.id === id))
  requestAnimationFrame(() => setTimeout(() => useRace.getState().setTrack(id)))
}

function MapSelect() {
  const track = useRace((s) => s.track)
  const { setup } = useRace.getState()
  const close = useStore((st) => st.closeRace)
  const home = useHome()
  const next = () => (play('open'), setup())
  return (
    <div className="rc-map">
      <h1>Karta tanlang</h1>
      <div className="rc-maps">
        {Object.entries(TRACKS).map(([id, t]) => (
          <button key={id} data-id={id} className={id === track ? 'on' : ''} aria-pressed={id === track} onClick={() => (id === track ? next() : pickTrack(id))}>
            <img src={trackImage(id)} alt="" width="640" height="360" />
            <b>{t.label}</b>
            <span>{t.desc}</span>
            <em>{trackInfo(t)}</em>
          </button>
        ))}
      </div>
      <footer>
        <button onClick={() => (play('back'), close())}>{home}</button>
        <button className="main" onClick={next}>Tanlash</button>
      </footer>
      <p><Key>←</Key> <Key>→</Key> karta <Key>Enter</Key> tanlash <Key>Esc</Key> orqaga</p>
      {TRACKS[track].osm && <Credit srtm={TRACKS[track].srtm} />}
    </div>
  )
}

/* ── Raqib tanlash ── */

function Setup({ car }) {
  const s = useRace()
  const close = useStore((st) => st.closeRace)
  const openPower = useStore((st) => st.openPower)
  const openSelect = useStore((st) => st.openSelect)
  const home = useHome()
  const best = recordOf(car.id, s.length, s.track)
  const rival = s.rivals[0]
  const extra = s.rivals.slice(1)
  const pick = (id) => (play('option'), s.setRival(id))
  const build = useStore((st) => st.build)
  const wet = !!TRACKS[s.track].wet
  const me = statsOf(car.id, build, wet)
  const mine = classOf(car.id, build)
  const rank = (id) => CLASSES.findIndex((c) => c.id === id)
  // tuning yoki mashina almashtirib, shu ekranga qaytiladi
  const leave = (go) => (play('open'), useRace.setState({ resume: true }), go())
  return (
    <div className="rc-setup">
      <header>
        <h1>Drag poyga</h1>
        <p>{Math.round(s.length)} metr, {s.players} ta mashina. {car.name}{best !== null && <> · Rekordingiz <b>{sec(best)} s</b></>}</p>
        <p><Klass id={mine} /> <b>{me.hp} o.k.</b> · 0–100 <b>{sec(me.t100, 1)} s</b> · 1000 m <b>{sec(me.t1000, 1)} s</b></p>
        <p><button className="rc-link" onClick={() => leave(openPower)}>Kuchaytirish</button> · <button className="rc-link" onClick={() => leave(openSelect)}>Mashinani almashtirish</button></p>
      </header>
      <section>
        <h2>Karta</h2>
        <button className="rc-track" onClick={() => (play('back'), s.openMap())}>
          <img src={trackImage(s.track)} alt="" width="640" height="360" />
          <span><b>{TRACKS[s.track].label}</b><small>{trackInfo(TRACKS[s.track])}</small><u>Almashtirish</u></span>
        </button>
        {TRACKS[s.track].osm && <Credit srtm={TRACKS[s.track].srtm} />}
        <div className="rc-pair">
          <div>
            <h2>Masofa</h2>
            <div className="rc-row two">
              {LENGTHS.map((m) => (
                <button key={m} className={m === s.length ? 'on' : ''} aria-pressed={m === s.length} onClick={() => (play('option'), s.setLength(m))}><b>{Math.round(m)} m</b></button>
              ))}
            </div>
          </div>
          <div>
            <h2>Mashinalar soni</h2>
            <div className="rc-row">
              {Array.from({ length: MAX_PLAYERS - 1 }, (_, i) => i + 2).map((n) => {
                const off = n > TRACKS[s.track].max
                return <button key={n} disabled={off} title={off ? 'Bu kartada 2 ta polosa bor' : undefined} className={n === s.players ? 'on' : ''} aria-pressed={n === s.players} onClick={() => (play('option'), s.setPlayers(n))}><b>{n}</b></button>
              })}
            </div>
          </div>
        </div>
      </section>
      <section>
        <h2>Raqib klassi</h2>
        <div className="rc-klass" role="group" aria-label="Raqib klassi">
          {CLASSES.map((c) => (
            <button key={c.id} style={{ '--k': c.color }} className={c.id === s.klass ? 'on' : ''} aria-pressed={c.id === s.klass} aria-label={`${c.id} klass${c.id === mine ? ', sizning klassingiz' : ''}`} onClick={() => (play('option'), s.setKlass(c.id))}><b>{c.id}</b>{c.id === mine && <small>sizniki</small>}</button>
          ))}
        </div>
        {s.klass !== mine && <p className="rc-note">{rank(s.klass) > rank(mine) ? 'Bu klassdagi raqiblar mashinangizdan tez.' : 'Bu klassdagi raqiblar mashinangizdan sekin.'}</p>}
        <h2>Raqib</h2>
        <div className="rc-cars">
          {s.field.map((c) => {
            const on = c.id === rival?.id
            const p = statsOf(c.id, { power: c.power, gears: '' }, wet)
            const up = partsOf(c.id, { ...c.power, nitro: 'stock' }).length > 0
            return (
              <button key={c.id} className={on ? 'on' : ''} aria-pressed={on} onClick={() => pick(c.id)}>
                <b>{nameOf(c.id)}</b>
                <small>{p.hp} o.k. · {sec(p.t1000, 1)} s{up && <><br />kuchaytirilgan</>}</small>
              </button>
            )
          })}
        </div>
        {extra.length > 0 && <p className="rc-note">Yana: {extra.map((r) => nameOf(r.id)).join(', ')}</p>}
        <button className="rc-link" onClick={() => (play('option'), s.shuffle())}>{extra.length ? 'Raqiblarni aralashtirish' : 'Raqib tuningini almashtirish'}</button>
      </section>
      <section>
        <h2>Mahorati</h2>
        <div className="rc-row">
          {Object.entries(LEVELS).map(([id, l]) => (
            <button key={id} className={id === s.level ? 'on' : ''} aria-pressed={id === s.level} onClick={() => (play('option'), s.setLevel(id))}><b>{l.label}</b><small>{l.desc}</small></button>
          ))}
        </div>
      </section>
      <Gearbox car={car} />
      <footer>
        <button onClick={() => (play('back'), useRace.setState({ resume: false }), close())}>{home}</button>
        <button className="main" disabled={!s.ready || !s.laid} onClick={() => s.start()}>{s.ready && s.laid ? 'Boshlash' : 'Yuklanmoqda…'}</button>
      </footer>
    </div>
  )
}

/* ── Natija ── */

function Result({ car, names }) {
  const { result: q, start, setup } = useRace()
  const close = useStore((st) => st.closeRace)
  const home = useHome()
  const single = specOf(car.id).gears.length === 1
  const good = q.you.shifts.filter((x) => x === 'zor').length
  const all = [q.you, ...q.rivals]
  const rows = resultRows(live.you.track)
  const win = q.place === 1
  const many = all.length > 2
  const placeOf = (r) => 1 + all.filter((o) => o !== r && o.finish < r.finish).length
  // g'olib — ikkinchi kelgandan qancha oldinda, qolganlar — birinchidan qancha orqada
  const gap = Math.abs(q.you.finish - Math.min(...q.rivals.map((r) => r.finish)))
  return (
    <div className={`rc-result ${win ? 'win' : 'lose'}`} style={{ '--cols': all.length }} role="dialog" aria-label="Poyga natijasi">
      <h1>{win ? "G'alaba!" : many ? `${q.place}-o'rin` : 'Yutqazdingiz'}</h1>
      <p>{many && !win && 'Birinchidan '}{sec(gap)} soniya {win ? 'oldinda' : 'orqada'}{q.record && <em>{q.was === null ? 'Birinchi natija' : 'Yangi rekord!'}</em>}</p>
      <table>
        <thead><tr><th />{all.map((r, i) => <th key={i}>{i ? (many ? `${placeOf(r)}-o'rin` : 'Raqib') : 'Siz'}<small>{names[i]}</small></th>)}</tr></thead>
        <tbody>
          {rows.map(([name, f]) => (
            <tr key={name}><td>{name}</td>{all.map((r, i) => <td key={i}>{f(r)}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <ul>
        <li>{START[q.you.start]}{q.you.react > 0.05 && `, ${sec(q.you.react, 2)} s kechikish`}</li>
        {!single && !live.auto && q.you.shifts.length > 0 && <li>A'lo almashtirish: {good} / {q.you.shifts.length}</li>}
        {!q.record && <li>Rekordingiz: {sec(q.best)} s</li>}
      </ul>
      <footer>
        <button onClick={() => (play('back'), close())}>{home}</button>
        <button onClick={() => (play('back'), setup())}>Raqibni almashtirish</button>
        <button className="main" onClick={start}>Yana bir marta</button>
      </footer>
    </div>
  )
}

export function RaceHud() {
  const phase = useRace((s) => s.phase)
  const rivals = useRace((s) => s.rivals)
  const auto = useRace((s) => s.auto)
  const wet = useRace((s) => !!TRACKS[s.track].wet)
  const car = useRaceCar()
  const spec = specOf(car.id)
  const names = [car.name, ...rivals.map((r) => r.name ?? nameOf(r.id))]
  const online = useRace((s) => s.online)
  const inRoom = useRoom((r) => !!r.room)

  // Xona bor bo'lsa — onlayn poyga (taklif shu ekranda turganda qabul qilinsa ham)
  useEffect(() => {
    if (inRoom) openLobby()
    else useRace.getState().enter()
  }, [inRoom])
  useEffect(() => {
    const unbind = bindKeys()
    return () => {
      unbind()
      useRace.setState({ phase: 'map', online: false, own: null, rivals: [], ready: false, result: null })
      live.racers = []
      live.net = null
    }
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      const s = useRace.getState()
      const enter = e.key === 'Enter' && !e.repeat && e.target.tagName !== 'BUTTON'
      if (s.online) {
        // xonada: Esc bosilsa xona yopilmaydi, menyudan qaytib kirsa bo'ladi
        if (e.key === 'Escape') {
          play('back')
          if (s.phase === 'setup') useStore.getState().closeRace()
          else if (s.phase === 'result') s.setup()
          else quitRace()
        } else if (enter && s.phase === 'setup') pressMain()
        else if (enter && s.phase === 'result') s.setup()
        else return
      } else if (e.key === 'Escape') {
        play('back')
        if (s.phase === 'map') useStore.getState().closeRace()
        else if (s.phase === 'setup') s.openMap()
        else s.setup()
      } else if (s.phase === 'map' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const ids = Object.keys(TRACKS)
        const i = ids.indexOf(s.track) + (e.key === 'ArrowLeft' ? -1 : 1)
        if (ids[i]) pickTrack(ids[i])
      } else if (s.phase === 'map' && enter) (play('open'), s.setup())
      else if (enter && (s.phase === 'setup' || s.phase === 'result')) s.start()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const driving = phase === 'count' || phase === 'run'
  useEffect(() => {
    useStore.setState({ driving })
    return () => useStore.setState({ driving: false })
  }, [driving])

  if (!rivals.length && !online) return null
  return (
    // bosilgan tugmada fokus qolmaydi: poygada bo'sh joy va Enter tugmani qayta bosib yubormasin
    <div className={`rc ${phase}`} onClick={(e) => e.detail && e.target.closest('button')?.blur()}>
      {driving && (
        <>
          <Progress names={names} />
          {phase === 'count' && (
            <div className="rc-tip">
              <b>↑ ni bosib, strelkani yashil zonada ushlang</b>
              <small>{wet ? "Yo'l ho'l: g'ildirak shataksirasa, gazni bir lahza qo'yib, yana bosing" : "Yashil chiroqda ham gazni qo'yib yubormang"}</small>
            </div>
          )}
          <Tacho spec={live.you?.spec ?? spec} wet={wet} />
          <Keys single={spec.gears.length === 1} auto={auto} />
        </>
      )}
      <Calls />
      {phase === 'map' && <MapSelect />}
      {phase === 'setup' && (online ? <Lobby car={car} /> : <Setup car={car} />)}
      {phase === 'result' && (online ? <OnlineResult car={car} /> : <Result car={car} names={names} />)}
    </div>
  )
}
