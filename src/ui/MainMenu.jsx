import { useEffect, useState } from 'react'
import { visualRating } from '../data'
import { play, stopMusic } from '../sound'
import { useActiveCar, useStore } from '../store'
import { Friends } from './Friends'
import { MenuIcon } from './icons'
import { Settings } from './Settings'
import './menu.css'

const ITEMS = [
  { id: 'race', label: 'Drag poyga', desc: '2–4 mashina, kompyuterga qarshi' },
  { id: 'wrench', label: 'Tuning', desc: "Kuzov, bo'yoq, salon va kuchaytirish" },
  { id: 'friends', label: "Do'stlarim", desc: "Telefon raqami yoki ism bo'yicha topish" },
  { id: 'settings', label: 'Sozlamalar', desc: 'Grafika, ovoz va muhit' },
  { id: 'quit', label: 'Chiqish', desc: "O'yinni yopish" },
]
let last = 0 // poyga yoki tuningdan qaytganda o'sha band tanlangan turadi

function Quit({ onNo }) {
  const yes = () => {
    play('back')
    stopMusic()
    const { exitGame, showToast } = useStore.getState()
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    exitGame()
    // brauzer oynani faqat ba'zi hollarda yopishga ruxsat beradi; yopilmasa — start ekrani qoladi
    window.close()
    setTimeout(() => showToast('Oynani yopish uchun Ctrl + W ni bosing'), 300)
  }
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onNo()
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') document.querySelector('.tn-ask button:not(:focus)')?.focus()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return (
    <div className="tn-shade">
      <div className="tn-ask" role="alertdialog" aria-modal="true" aria-labelledby="quit-t">
        <p id="quit-t">O'yindan chiqasizmi?</p>
        <small>Tuningingiz shu brauzerda saqlanadi</small>
        <div>
          <button className="main" autoFocus onClick={onNo}>Yo'q</button>
          <button onClick={yes}>Ha, chiqish</button>
        </div>
      </div>
    </div>
  )
}

// Asosiy menyu: ← → band, Enter — kirish, Esc — chiqish
export function MainMenu() {
  const s = useStore()
  const car = useActiveCar()
  const [at, setAt] = useState(last)
  const [panel, setPanel] = useState(null) // 'friends' | 'settings' | 'quit'
  const item = ITEMS[at]

  const focus = (i) => {
    if (i === at || !ITEMS[i]) return
    play('move')
    setAt((last = i))
  }
  const enter = (i) => {
    const { id } = ITEMS[(last = i)]
    setAt(i)
    play('open')
    if (id === 'race') s.openRace()
    else if (id === 'wrench') s.openTune()
    else setPanel(id)
  }
  const close = () => { play('back'); setPanel(null) }

  useEffect(() => {
    if (panel) return
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') focus(at - 1)
      else if (e.key === 'ArrowRight') focus(at + 1)
      else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { if (!e.repeat) enter(at) }
      else if (e.key === 'Escape') { play('open'); setPanel('quit') }
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (panel === 'friends' || panel === 'settings')
    return (
      <div className="tn mm">
        {panel === 'friends' ? <Friends onBack={close} /> : <Settings onBack={close} />}
        <div className="tn-bottom"><div className="tn-actions"><span /><div className="tn-buttons"><button onClick={close}>Orqaga</button></div></div></div>
      </div>
    )

  return (
    // sichqoncha bilan bosilgan tugmada fokus qolmaydi — Enter doim tanlangan bandga kiradi
    <div className="tn mm" onClick={(e) => e.detail && e.target.closest('button')?.blur()}>
      <div className="tn-top">
        <div className="tn-title"><h1>Asosiy menyu</h1><span>UZ Tuning House</span></div>
        <div className="tn-pos"><i style={{ left: `${1 + (at / (ITEMS.length - 1)) * 98}%` }} /></div>
        <nav className="tn-strip" aria-label="Asosiy menyu">
          <div className="tn-icons">
            {ITEMS.map((it, i) => (
              <button key={it.id} className={'tn-icon' + (i === at ? ' on' : '')} aria-label={it.label} aria-current={i === at || undefined} onPointerEnter={() => focus(i)} onClick={() => enter(i)}>
                <MenuIcon id={it.id} />
              </button>
            ))}
          </div>
        </nav>
        <div className="tn-name" aria-live="polite">{item.label}<small>{item.desc}</small></div>
      </div>
      <div className="tn-bottom">
        <div className="tn-actions">
          <div className="mm-car"><small>Mashinam</small>{car.name}<em>{visualRating(s.build, car).toFixed(2)} ★</em></div>
          <div className="tn-buttons">
            <button onClick={() => { play('open'); s.openSelect() }}>Mashina tanlash</button>
            <button className="main" onClick={() => enter(at)}>Davom etish</button>
          </div>
        </div>
      </div>
      {panel === 'quit' && <Quit onNo={close} />}
    </div>
  )
}
