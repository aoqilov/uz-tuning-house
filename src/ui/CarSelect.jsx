import { useEffect, useMemo } from 'react'
import { CARS, CAR_FILTERS, MOODS, computePrice, computeStats, formatSum } from '../data'
import { isStockBuild, useActiveCar, useStore } from '../store'

// ── Mashina siluetlari (yon tomondan, oldi o'ngda) ──────────
// body — kuzov, glass — oynalar (kesib olinadi), wheels — g'ildirak markazlari x
const SHAPES = {
  suv: {
    body: 'M7 47 8 27Q9 21 18 19L34 7Q39 4 50 4H102Q113 4 121 9L142 21 176 26Q191 29 192 39L193 47Q193 51 188 51H12Q7 51 7 47Z',
    glass: 'M42 10 29 20H73V9H50Q45 9 42 10ZM79 9V20H131L116 12Q110 9 102 9Z',
    wheels: [43, 155],
  },
  sedan: {
    body: 'M6 46 7 31Q8 27 16 26L36 24 58 10Q64 7 76 7H98Q109 7 117 12L138 25 176 30Q191 33 193 41L193 47Q193 51 188 51H12Q6 51 6 46Z',
    glass: 'M62 13 46 24H84V12H72Q66 12 62 13ZM90 12V24H128L112 14Q107 12 99 12Z',
    wheels: [42, 156],
  },
  sport: {
    body: 'M6 44 9 31Q12 26 24 26L56 22 80 13Q90 10 102 12L136 27 178 34Q192 37 194 44V48Q194 51 189 51H12Q6 51 6 44Z',
    glass: 'M84 16 66 25H124L104 16Q94 14 84 16Z',
    wheels: [41, 157],
  },
  hatch: {
    body: 'M24 46 25 27Q26 22 32 19L46 7Q51 4 62 4H98Q109 4 116 9L136 24 163 29Q175 32 176 40V47Q176 51 171 51H29Q24 51 24 46Z',
    glass: 'M50 11 38 22H80V9H60Q53 9 50 11ZM86 9V22H126L111 12Q106 9 98 9Z',
    wheels: [53, 146],
  },
  van: {
    body: 'M22 46V9Q22 3 29 3H132Q141 3 146 9L166 27 175 32Q178 34 178 39V47Q178 51 173 51H27Q22 51 22 46Z',
    glass: 'M28 9H66V23H28ZM72 9H108V23H72ZM114 9H132Q137 9 140 12L152 24H114Z',
    wheels: [52, 146],
  },
}

function Silhouette({ type }) {
  const s = SHAPES[type]
  return (
    <svg className="cs-shape" viewBox="0 0 200 64" aria-hidden="true">
      <path d={s.body + s.glass} fillRule="evenodd" />
      {s.wheels.map((x) => (
        <g key={x}>
          <circle cx={x} cy="50" r="14.5" className="gap" />
          <circle cx={x} cy="50" r="12" />
          <circle cx={x} cy="50" r="6.5" className="gap" />
          <circle cx={x} cy="50" r="4.5" />
        </g>
      ))}
    </svg>
  )
}

function Arrow({ dir, label, onClick, disabled }) {
  return (
    <button className="cs-arrow" onClick={onClick} disabled={disabled} aria-label={label}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={dir < 0 ? 'M18 12H7M12 6.5 6.5 12 12 17.5' : 'M6 12h11M12 6.5l5.5 5.5L12 17.5'} />
      </svg>
    </button>
  )
}

function Stat({ label, value }) {
  return (
    <div className="cs-stat">
      <span>{label}</span>
      <div className="cs-track">
        {value != null && <div style={{ width: `${value}%` }} />}
      </div>
    </div>
  )
}

// "Mashina tanlash" ekrani: ← → mashina, ↑ ↓ turkum, Enter — davom etish, Esc — orqaga
export function CarSelect() {
  const s = useStore()
  const shown = useActiveCar()
  const picked = CARS[s.carIndex]
  const ready = !!picked.url
  const list = useMemo(() => CARS.map((c, i) => i).filter((i) => CAR_FILTERS[s.filter].test(CARS[i])), [s.filter])
  const at = list.indexOf(s.carIndex)
  const stats = ready ? computeStats(s.build, shown) : {}
  const total = useMemo(() => computePrice(s.build, shown).total, [s.build, shown])
  const moods = Object.keys(MOODS)

  const step = (d) => s.selectCar(list[(at + d + list.length) % list.length])
  const stepFilter = (d) => s.setFilter((s.filter + d + CAR_FILTERS.length) % CAR_FILTERS.length)

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowUp') stepFilter(-1)
      else if (e.key === 'ArrowDown') stepFilter(1)
      // fokus tugmada bo'lsa, Enter o'sha tugmaniki
      else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') s.confirmCar()
      else if (e.key === 'Escape') s.cancelSelect()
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
            <Arrow dir={-1} label="Oldingi turkum" onClick={() => stepFilter(-1)} />
            <span>{CAR_FILTERS[s.filter].label}</span>
            <Arrow dir={1} label="Keyingi turkum" onClick={() => stepFilter(1)} />
          </div>
        </div>
        <div className="cs-pos">
          <i style={{ width: `${100 / list.length}%`, left: `${(at / list.length) * 100}%` }} />
        </div>
        <div className="cs-row">
          <Arrow dir={-1} label="Oldingi mashina" onClick={() => step(-1)} disabled={list.length < 2} />
          <div className="cs-brand">{picked.brand}</div>
          <div className="cs-model" aria-live="polite">
            <b>{picked.model}</b>
            <small className={ready ? '' : 'locked'}>{ready ? `${at + 1} / ${list.length}` : 'Tez orada'}</small>
          </div>
          <Silhouette type={picked.shape} />
          <Arrow dir={1} label="Keyingi mashina" onClick={() => step(1)} disabled={list.length < 2} />
        </div>
      </header>

      {!ready && <div className="cs-empty">{picked.name}<small>3D modeli hali tayyor emas</small></div>}

      <footer className="cs-bottom">
        <div className="cs-stats">
          <Stat label="Tezlanish" value={stats.accel} />
          <Stat label="Maks. tezlik" value={stats.top} />
          <Stat label="Boshqaruv" value={stats.handling} />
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
            <button disabled={s.returnCar === null} onClick={s.cancelSelect}>Orqaga</button>
            <button className="main" disabled={!ready} onClick={s.confirmCar}>Davom etish</button>
            <button className="last" onClick={() => s.setMood(moods[(moods.indexOf(s.mood) + 1) % moods.length])}>
              Muhit: {MOODS[s.mood].label}
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
