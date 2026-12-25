import { CARS } from '../data'
import { play } from '../sound'
import { useRace } from './race'
import { specOf } from './specs'

// Poyga oynalarining umumiy bo'laklari (RaceHud.jsx va Lobby.jsx)

export const sec = (n, d = 3) => (n == null ? '—' : n.toFixed(d))
export const kmh = (v) => Math.round(v * 3.6)
export const nameOf = (id) => CARS.find((c) => c.id === id)?.name ?? '—'

export const Credit = ({ srtm }) => <small className="rc-credit">Ko'cha rejasi: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> mualliflari{srtm && ". Tog'lar: NASA SRTM"}</small>

export function Gearbox({ car }) {
  const auto = useRace((s) => s.auto)
  const { setAuto } = useRace.getState()
  return (
    <section>
      <h2>Uzatmalar qutisi</h2>
      {specOf(car.id).gears.length === 1 ? (
        <p className="rc-note">Elektro mashina: bitta uzatma, almashtirish kerak emas.</p>
      ) : (
        <div className="rc-row two">
          {[[false, "Qo'lda", "To'g'ri almashtirsangiz tezroq"], [true, 'Avtomat', "O'zi almashtiradi"]].map(([v, l, d]) => (
            <button key={l} className={v === auto ? 'on' : ''} aria-pressed={v === auto} onClick={() => (play('option'), setAuto(v))}><b>{l}</b><small>{d}</small></button>
          ))}
        </div>
      )}
    </section>
  )
}

/** Natija jadvalining qatorlari: [nomi, r → yozuv] */
export const resultRows = (length) =>
  [
    [`${Math.round(length)} metr, s`, (r) => sec(r.finish)],
    ['0–100 km/soat, s', (r) => sec(r.t100, 2)],
    length > 500 && ['402 metr, s', (r) => sec(r.t402, 2)],
    ['Marrada, km/soat', (r) => (r.trap ? kmh(r.trap) : '—')],
  ].filter(Boolean)
export const START = { zor: "Start a'lo", sust: 'Start sust: strelkani yashil zonaga yetkazing', shataks: "Startda g'ildirak shataksiradi: aylanishni pasaytiring" }
