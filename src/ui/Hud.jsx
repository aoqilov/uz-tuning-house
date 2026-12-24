import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { buildMenu, locate } from '../menu'
import { initAudio } from '../sound'
import { activeCar, encodeBuild, useActiveCar, useStore } from '../store'
import { CarSelect } from './CarSelect'
import { Order } from './Order'
import { Tune } from './Tune'

const RaceHud = lazy(() => import('../race/RaceHud').then((m) => ({ default: m.RaceHud })))

function PhotoBar() {
  const setPhoto = useStore((s) => s.setPhoto)
  const save = () => {
    const canvas = document.querySelector('canvas')
    const a = document.createElement('a')
    a.download = `tuning-${Date.now()}.png`
    a.href = canvas.toDataURL('image/png')
    a.click()
  }
  return (
    <div className="photobar">
      <button className="cta" onClick={save}>Rasmni saqlash</button>
      <button onClick={() => setPhoto(false)}>Chiqish (Esc)</button>
    </div>
  )
}

function Loader() {
  const { active, progress } = useProgress()
  const [first, setFirst] = useState(true)
  const seen = useRef(false)
  useEffect(() => {
    if (active) seen.current = true
    else if (seen.current) setFirst(false)
  }, [active])
  if (!active) return null
  // butun ekranni faqat birinchi yuklash yopadi; mashina almashganda — kichik belgi
  if (!first) return <div className="loader-mini">Yuklanmoqda… {Math.round(progress)}%</div>
  return (
    <div className="loader">
      <div className="loader-title">YUKLANMOQDA</div>
      <div className="loader-track">
        <div style={{ width: `${progress}%` }} />
      </div>
      <div className="loader-pct">{Math.round(progress)}%</div>
    </div>
  )
}

export function Hud() {
  const photo = useStore((s) => s.photo)
  const order = useStore((s) => s.order)
  const toast = useStore((s) => s.toast)
  const screen = useStore((s) => s.screen)
  const car = useActiveCar()

  // URL'ni build bilan sinxron saqlash (sahifa yangilansa ham saqlanib qoladi)
  useEffect(
    () =>
      useStore.subscribe((s, prev) => {
        // faqat o'rnatilgani yoziladi, kiydirib ko'rilayotgani emas
        const now = s.saved ?? s.build
        if (now !== (prev.saved ?? prev.build)) history.replaceState(null, '', `#${encodeBuild(now)}`)
      }),
    [],
  )

  useEffect(initAudio, [])

  // ?bolim= bilan ochilganda kamera o'sha bandga boradi (?kamera= berilgan bo'lsa — tegilmaydi)
  useEffect(() => {
    const s = useStore.getState()
    if (!s.shop.length || new URLSearchParams(location.search).get('kamera')) return
    const { items, at } = locate(buildMenu(activeCar(s), s.build), s.shop, s.item)
    s.setView(items[at].view)
  }, [])

  useEffect(() => {
    if (!photo) return
    const onKey = (e) => e.key === 'Escape' && useStore.getState().setPhoto(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [photo])

  return (
    <>
      <Loader />
      {photo ? (
        <PhotoBar />
      ) : order ? (
        <Order />
      ) : screen === 'race' ? (
        <Suspense fallback={null}><RaceHud /></Suspense>
      ) : screen === 'select' ? (
        <div className="hud">
          <CarSelect />
          <div className="credits">{car.credit}</div>
        </div>
      ) : (
        <div className="hud">
          <Tune />
          <div className="credits">{car.credit}</div>
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </>
  )
}
