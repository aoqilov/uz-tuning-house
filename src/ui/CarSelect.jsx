import { useEffect, useMemo } from 'react'
import { CARS, MOODS, computePrice, formatSum, visualRating } from '../data'
import { CAR_FILTERS, DRIVES, KINDS } from '../race/klass'
import { specOf, statsOf } from '../race/specs'
import { play } from '../sound'
import { buildOf, isStockBuild, useActiveCar, useStore } from '../store'
import { Arrow, Silhouette } from './icons'
import { CarKlass } from './Klass'

// Texnik ko'rsatkichlar: shu mashinaning o'z tuningi bilan
function Specs({ car, build }) {
  const spec = specOf(car.id, build)
  const { hp, t100, t1000 } = statsOf(car.id, build)
  const rows = [
    ['Motor', KINDS[spec.kind]],
    ['Quvvat', `${hp} o.k.`],
    ['0–100 km/soat', `${t100.toFixed(1)} s`],
    ['1000 metr', `${t1000.toFixed(1)} s`],
    ['Tortadigan g\'ildirak', DRIVES[spec.drive]],
  ]
  return (
    <dl className="cs-specs">
      <div><dt>Klass</dt><dd><CarKlass carId={car.id} build={build} /></dd></div>
      {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  )
}

// "Mashina tanlash" ekrani: ← → mashina, ↑ ↓ bo'lim (klass), Enter — tanlash, Esc — orqaga
export function CarSelect() {
  const s = useStore()
  const shown = useActiveCar()
  const picked = CARS[s.carIndex]
  const ready = !!picked.url
  // har bo'limdagi mashinalar; klass mashinaning hozirgi tuningiga qarab chiqadi
  const lists = useMemo(() => CAR_FILTERS.map((f) => CARS.map((c, i) => i).filter((i) => f.test(CARS[i], buildOf(s, CARS[i].id)))), [s.carId, s.build, s.garage])
  const list = lists[s.filter].includes(s.carIndex) ? lists[s.filter] : [s.carIndex, ...lists[s.filter]] // tuningi o'chirilib, klassi tushgan bo'lsa ham ko'rinib tursin
  const at = list.indexOf(s.carIndex)
  const rating = ready ? visualRating(s.build, shown) : null
  const total = useMemo(() => computePrice(s.build, shown).total, [s.build, shown])
  const moods = Object.keys(MOODS)

  const step = (d) => { play('move'); s.selectCar(list[(at + d + list.length) % list.length]) }
  const confirm = () => { play(ready ? 'open' : 'no'); s.confirmCar() }
  const back = () => { play('back'); s.cancelSelect() }
  const setFilter = (i) => { play('option'); s.setFilter(i) }
  const stepFilter = (d) => {
    const n = CAR_FILTERS.length
    let i = s.filter
    do i = (i + d + n) % n
    while (!lists[i].length) // bo'sh klass o'tkazib yuboriladi
    setFilter(i)
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowUp') stepFilter(-1)
      else if (e.key === 'ArrowDown') stepFilter(1)
      // fokus tugmada bo'lsa, Enter o'sha tugmaniki
      else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') confirm()
      else if (e.key === 'Escape') back()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="cs">
      <header className="cs-top">
        <div className="cs-head">
          <h1>Mashina tanlash</h1>
          <div className="cs-filter" role="group" aria-label="Klass">
            {CAR_FILTERS.map((f, i) => (
              <button key={f.id} className={i === s.filter ? 'on' : ''} aria-pressed={i === s.filter} aria-label={f.name} disabled={!lists[i].length} title={lists[i].length ? f.name : `${f.name}: mashinangiz yo'q, kuchaytirib ko'ring`} onClick={() => setFilter(i)}>{f.label}</button>
            ))}
          </div>
        </div>
        <div className="cs-pos">
          <i style={{ width: `${100 / list.length}%`, left: `${(at / list.length) * 100}%` }} />
        </div>
        <div className="cs-row">
          <Arrow d="left" label="Oldingi mashina" onClick={() => step(-1)} disabled={list.length < 2} />
          <div className="cs-brand">{picked.brand}</div>
          <div className="cs-model" aria-live="polite">
            <b>{picked.model}</b>
            <small className={ready ? '' : 'locked'}>{ready ? `${at + 1} / ${list.length}` : 'Tez orada'}</small>
          </div>
          <Silhouette type={picked.shape} />
          <Arrow d="right" label="Keyingi mashina" onClick={() => step(1)} disabled={list.length < 2} />
        </div>
        {ready && <Specs car={shown} build={s.build} />}
      </header>

      {!ready && <div className="cs-empty">{picked.name}<small>3D modeli hali tayyor emas</small></div>}

      <footer className="cs-bottom">
        <div className="cs-rating">
          <span>Ko'rinish</span>
          <div className="cs-track">{rating !== null && <div style={{ width: `${rating * 10}%` }} />}</div>
          <b>{rating === null ? '—' : rating.toFixed(2)} ★</b>
        </div>
        <div className="cs-actions">
          <div className="cs-info">
            <small>Tuning smetasi</small>
            {ready ? `${formatSum(total)} so'm` : '—'}
          </div>
          <div className="cs-buttons">
            <button disabled={isStockBuild(s.build)} onClick={() => { s.resetBuild(); s.showToast('Tuning o\'chirildi, mashina zavod holatida') }}>
              Tuningni o'chirish
            </button>
            <button onClick={back}>Orqaga</button>
            <button className="main" disabled={!ready} onClick={confirm}>Tanlash</button>
            <button disabled={!ready} onClick={() => { play('open'); s.openRace() }}>Drag poyga</button>
            <button className="last" onClick={() => s.setMood(moods[(moods.indexOf(s.mood) + 1) % moods.length])}>
              Muhit: {MOODS[s.mood].label}
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
