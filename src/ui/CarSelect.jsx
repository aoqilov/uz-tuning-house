import { useEffect, useMemo } from 'react'
import { CARS, CAR_FILTERS, MOODS, computePrice, formatSum, visualRating } from '../data'
import { play } from '../sound'
import { isStockBuild, useActiveCar, useStore } from '../store'
import { Arrow, Silhouette } from './icons'

// "Mashina tanlash" ekrani: ← → mashina, ↑ ↓ turkum, Enter — davom etish, Esc — orqaga
export function CarSelect() {
  const s = useStore()
  const shown = useActiveCar()
  const picked = CARS[s.carIndex]
  const ready = !!picked.url
  const list = useMemo(() => CARS.map((c, i) => i).filter((i) => CAR_FILTERS[s.filter].test(CARS[i])), [s.filter])
  const at = list.indexOf(s.carIndex)
  const rating = ready ? visualRating(s.build, shown) : null
  const total = useMemo(() => computePrice(s.build, shown).total, [s.build, shown])
  const moods = Object.keys(MOODS)

  const step = (d) => { play('move'); s.selectCar(list[(at + d + list.length) % list.length]) }
  const confirm = () => { play(ready ? 'open' : 'no'); s.confirmCar() }
  const back = () => { if (s.returnCar !== null) play('back'); s.cancelSelect() }
  const stepFilter = (d) => { play('option'); s.setFilter((s.filter + d + CAR_FILTERS.length) % CAR_FILTERS.length) }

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
          <div className="cs-filter">
            <Arrow d="left" label="Oldingi turkum" onClick={() => stepFilter(-1)} />
            <span>{CAR_FILTERS[s.filter].label}</span>
            <Arrow d="right" label="Keyingi turkum" onClick={() => stepFilter(1)} />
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
            <button disabled={s.returnCar === null} onClick={back}>Orqaga</button>
            <button className="main" disabled={!ready} onClick={confirm}>Davom etish</button>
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
