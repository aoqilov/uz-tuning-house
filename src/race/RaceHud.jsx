import { useEffect, useMemo, useRef, useState } from 'react'
import { play } from '../sound'
import { useActiveCar, useStore } from '../store'
import { READY_CARS, bindKeys, live, onRace, recordOf, useRace } from './race'
import { PERFECT, TRACK } from './sim'
import { LEVELS, specOf } from './specs'
import './race.css'

// ─────────────────────────────────────────────────────────────────────────────
//  Poyga interfeysi. Tez o'zgaradigan raqamlar React'siz, to'g'ridan-to'g'ri DOM ga yoziladi (useLive).
// ─────────────────────────────────────────────────────────────────────────────

const sec = (n, d = 3) => (n == null ? '—' : n.toFixed(d))
const kmh = (v) => Math.round(v * 3.6)

function useLive(fn) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    let id
    const loop = () => {
      if (live.you && live.rival) ref.current()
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

function Tacho({ spec }) {
  const max = Math.ceil((spec.redline * 1.06) / 1000) * 1000
  const deg = (rpm) => A0 + (rpm / max) * SWEEP
  const needle = useRef()
  const gear = useRef()
  const speed = useRef()
  const lamp = useRef()
  const nos = useRef()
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
    </div>
  )
}

/* ── Yuqoridagi yo'l chizig'i ── */

function Progress({ names }) {
  const dots = [useRef(), useRef()]
  const time = useRef()
  const gap = useRef()
  const left = useRef()
  useLive(() => {
    live.view.forEach((v, i) => (dots[i].current.style.left = `${Math.min(100, (v.x / TRACK) * 100)}%`))
    const { you, rival } = live
    time.current.textContent = sec(Math.max(0, you.finish ?? live.t), 2)
    left.current.textContent = `${Math.max(0, Math.round(TRACK - you.x))} m`
    const d = you.x - rival.x
    const run = live.t > 0.4 && you.finish === null
    gap.current.textContent = run ? `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} m` : ''
    gap.current.className = d >= 0 ? 'ahead' : 'behind'
  })
  return (
    <div className="rc-top">
      <div className="rc-time"><b ref={time}>0.00</b><small>soniya</small></div>
      <div className="rc-line">
        <div className="rc-bar">
          {[...Array(9)].map((_, i) => <u key={i} style={{ left: `${(i + 1) * 10}%` }} />)}
          <i ref={dots[1]} className="rival" title={names[1]} />
          <i ref={dots[0]} className="you" title={names[0]} />
        </div>
        <div className="rc-legend"><span className="you">Siz</span><em ref={gap} /><span className="rival">{names[1]}</span></div>
      </div>
      <div className="rc-time end"><b ref={left}>1000 m</b><small>marragacha</small></div>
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
      if (name === 'finish') return setCall({ id: ++n.current, text: data ? "G'ALABA!" : 'MARRA', kind: data ? 'good big' : 'ok big' })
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

/* ── Raqib tanlash ── */

function Setup({ car }) {
  const s = useRace()
  const close = useStore((st) => st.closeRace)
  const spec = specOf(car.id)
  const single = spec.gears.length === 1
  const best = recordOf(car.id)
  const pick = (id) => (play('option'), s.setRival(id))
  return (
    <div className="rc-setup">
      <header>
        <h1>Drag poyga</h1>
        <p>1000 metr, ikki mashina. {car.name}{best !== null && <> · Rekordingiz <b>{sec(best)} s</b></>}</p>
      </header>
      <section>
        <h2>Raqib</h2>
        <div className="rc-cars">
          {READY_CARS.map((c) => {
            const p = specOf(c.id)
            return (
              <button key={c.id} className={c.id === s.rivalId ? 'on' : ''} aria-pressed={c.id === s.rivalId} onClick={() => pick(c.id)}>
                <b>{c.name}</b>
                <small>{p.hp} o.k. · {p.mass - 75} kg</small>
              </button>
            )
          })}
        </div>
        <button className="rc-link" onClick={() => pick(s.rivalId)}>Raqib tuningini almashtirish</button>
      </section>
      <section>
        <h2>Mahorati</h2>
        <div className="rc-row">
          {Object.entries(LEVELS).map(([id, l]) => (
            <button key={id} className={id === s.level ? 'on' : ''} aria-pressed={id === s.level} onClick={() => (play('option'), s.setLevel(id))}><b>{l.label}</b><small>{l.desc}</small></button>
          ))}
        </div>
      </section>
      <section>
        <h2>Uzatmalar qutisi</h2>
        {single ? (
          <p className="rc-note">Elektro mashina: bitta uzatma, almashtirish kerak emas.</p>
        ) : (
          <div className="rc-row two">
            {[[false, "Qo'lda", "To'g'ri almashtirsangiz tezroq"], [true, 'Avtomat', "O'zi almashtiradi"]].map(([v, l, d]) => (
              <button key={l} className={v === s.auto ? 'on' : ''} aria-pressed={v === s.auto} onClick={() => (play('option'), s.setAuto(v))}><b>{l}</b><small>{d}</small></button>
            ))}
          </div>
        )}
      </section>
      <footer>
        <button onClick={() => (play('back'), close())}>Garajga</button>
        <button className="main" disabled={!s.ready} onClick={() => s.start()}>{s.ready ? 'Boshlash' : 'Yuklanmoqda…'}</button>
      </footer>
    </div>
  )
}

/* ── Natija ── */

function Result({ car, rivalCar }) {
  const { result: q, start, setup } = useRace()
  const close = useStore((st) => st.closeRace)
  const single = specOf(car.id).gears.length === 1
  const good = q.you.shifts.filter((x) => x === 'zor').length
  const rows = [
    ['1000 metr', sec(q.you.finish), sec(q.rival.finish), 's'],
    ['0–100 km/soat', sec(q.you.t100, 2), sec(q.rival.t100, 2), 's'],
    ['402 metr', sec(q.you.t402, 2), sec(q.rival.t402, 2), 's'],
    ['Marradagi tezlik', kmh(q.you.trap), kmh(q.rival.trap), 'km/soat'],
  ]
  const gap = Math.abs(q.you.finish - q.rival.finish)
  return (
    <div className={`rc-result ${q.win ? 'win' : 'lose'}`} role="dialog" aria-label="Poyga natijasi">
      <h1>{q.win ? "G'alaba!" : 'Yutqazdingiz'}</h1>
      <p>{sec(gap)} soniya {q.win ? 'oldinda' : 'orqada'}{q.record && <em>{q.was === null ? 'Birinchi natija' : 'Yangi rekord!'}</em>}</p>
      <table>
        <thead><tr><th /><th>Siz<small>{car.name}</small></th><th>Raqib<small>{rivalCar.name}</small></th></tr></thead>
        <tbody>
          {rows.map(([name, a, b, u]) => (
            <tr key={name}><td>{name}</td><td>{a} <small>{u}</small></td><td>{b} <small>{u}</small></td></tr>
          ))}
        </tbody>
      </table>
      <ul>
        <li>{{ zor: "Start a'lo", sust: 'Start sust: strelkani yashil zonaga yetkazing', shataks: "Startda g'ildirak shataksiradi: aylanishni pasaytiring" }[q.you.start]}{q.you.react > 0.05 && `, ${sec(q.you.react, 2)} s kechikish`}</li>
        {!single && !live.auto && q.you.shifts.length > 0 && <li>A'lo almashtirish: {good} / {q.you.shifts.length}</li>}
        {!q.record && <li>Rekordingiz: {sec(q.best)} s</li>}
      </ul>
      <footer>
        <button onClick={() => (play('back'), close())}>Garajga</button>
        <button onClick={() => (play('back'), setup())}>Raqibni almashtirish</button>
        <button className="main" onClick={start}>Yana bir marta</button>
      </footer>
    </div>
  )
}

export function RaceHud() {
  const phase = useRace((s) => s.phase)
  const rivalId = useRace((s) => s.rivalId)
  const auto = useRace((s) => s.auto)
  const car = useActiveCar()
  const spec = specOf(car.id)
  const rivalCar = READY_CARS.find((c) => c.id === rivalId)

  useEffect(() => {
    useRace.getState().enter()
    const unbind = bindKeys()
    return () => {
      unbind()
      useRace.setState({ phase: 'setup', rival: null, rivalId: null, ready: false, result: null })
      live.you = live.rival = null
    }
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      const s = useRace.getState()
      if (e.key === 'Escape') {
        play('back')
        if (s.phase === 'setup') useStore.getState().closeRace()
        else s.setup()
      } else if (e.key === 'Enter' && !e.repeat && e.target.tagName !== 'BUTTON' && (s.phase === 'setup' || s.phase === 'result')) s.start()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!rivalCar) return null
  const driving = phase === 'count' || phase === 'run'
  return (
    // bosilgan tugmada fokus qolmaydi: poygada bo'sh joy va Enter tugmani qayta bosib yubormasin
    <div className={`rc ${phase}`} onClick={(e) => e.detail && e.target.closest('button')?.blur()}>
      {driving && (
        <>
          <Progress names={[car.name, rivalCar.name]} />
          {phase === 'count' && (
            <div className="rc-tip">
              <b>↑ ni bosib, strelkani yashil zonada ushlang</b>
              <small>Yashil chiroqda ham gazni qo'yib yubormang</small>
            </div>
          )}
          <Tacho spec={spec} />
          <Keys single={spec.gears.length === 1} auto={auto} />
        </>
      )}
      <Calls />
      {phase === 'setup' && <Setup car={car} />}
      {phase === 'result' && <Result car={car} rivalCar={rivalCar} />}
    </div>
  )
}
