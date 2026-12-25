import { useEffect, useState } from 'react'
import { MOODS } from '../data'
import { audio, play, setAudio } from '../sound'
import { useStore } from '../store'
import { QUALITY } from '../system'
import { Arrow } from './icons'

const isFull = () => !!document.fullscreenElement
const setFull = async (on) => {
  try {
    if (!on) return await document.exitFullscreen()
    await document.documentElement.requestFullscreen()
    await navigator.keyboard?.lock?.(['Escape']) // Esc menyuda "Orqaga" bo'lib qolsin; chiqish — Esc ni bosib turish
  } catch {
    if (!isFull()) useStore.getState().showToast("Brauzer ruxsat bermadi. F11 tugmasini bosib ko'ring")
  }
}

// Sozlamalar: ↑ ↓ qator, ← → qiymat, Esc — orqaga
export function Settings({ onBack }) {
  const s = useStore()
  const [at, setAt] = useState(0)
  const [snd, setSnd] = useState({ ...audio })
  const [full, setFullState] = useState(isFull)

  useEffect(() => {
    const on = () => setFullState(isFull())
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])

  const list = (map, value, set, desc) => {
    const ids = Object.keys(map)
    const i = ids.indexOf(value)
    return { value: map[value].label, desc, step: (d) => set(ids[(i + d + ids.length) % ids.length]) }
  }
  // 0 — o'chirilgan; qayta ko'tarilsa, yonadi
  const volume = (key) => {
    const level = snd[key] ? Math.round(snd[`${key}Vol`] * 10) : 0
    return {
      level,
      set: (n) => {
        const v = Math.max(0, Math.min(10, n))
        setSnd(setAudio({ [key]: v > 0, ...(v > 0 && { [`${key}Vol`]: v / 10 }) }))
      },
    }
  }
  const rows = [
    { label: 'Grafika sifati', ...list(QUALITY, s.quality, s.setQuality, QUALITY[s.quality].desc) },
    { label: 'Tovush effektlari', ...volume('sfx') },
    { label: 'Musiqa', ...volume('music') },
    { label: 'Muhit', ...list(MOODS, s.mood, s.setMood) },
    { label: "To'liq ekran", value: full ? 'Yoqilgan' : "O'chirilgan", step: () => setFull(!full) },
  ]
  const change = (row, d) => {
    if (row.step) row.step(d)
    else row.set(row.level + d)
    play('option')
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        play('move')
        setAt((at + (e.key === 'ArrowUp' ? -1 : 1) + rows.length) % rows.length)
      } else if (e.key === 'ArrowLeft') change(rows[at], -1)
      else if (e.key === 'ArrowRight') change(rows[at], 1)
      else if (e.key === 'Escape') onBack()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="mm-box st">
      <h2>Sozlamalar</h2>
      {rows.map((r, i) => (
        <div key={r.label} className={`st-row${i === at ? ' on' : ''}`} role="group" aria-label={r.label} onPointerEnter={() => setAt(i)}>
          <span>{r.label}{r.desc && <small>{r.desc}</small>}</span>
          <Arrow d="left" label={r.step ? 'Oldingi' : 'Pasaytirish'} disabled={r.level === 0} onClick={() => change(r, -1)} />
          {r.step ? (
            <b aria-live="polite">{r.value}</b>
          ) : (
            <div className="st-vol" role="img" aria-label={`${r.level} / 10`}>
              {[...Array(10)].map((_, k) => <i key={k} className={k < r.level ? 'on' : ''} onPointerDown={() => (r.set(k + 1), play('option'))} />)}
            </div>
          )}
          <Arrow d="right" label={r.step ? 'Keyingi' : 'Balandlatish'} disabled={r.level === 10} onClick={() => change(r, 1)} />
        </div>
      ))}
    </div>
  )
}
