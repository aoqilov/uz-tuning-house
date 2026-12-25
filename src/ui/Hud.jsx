import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { buildMenu, locate } from '../menu'
import { initAudio, play } from '../sound'
import { activeCar, encodeBuild, isStockBuild, useActiveCar, useStore } from '../store'
import { GARAGE, buildsOf, recall, remember } from '../system'
import { CarSelect } from './CarSelect'
import { Invite } from './Invite'
import { useLoading } from './loading'
import { MainMenu } from './MainMenu'
import { Order } from './Order'
import { Title } from './Title'
import { Tune } from './Tune'

// URL'ni va brauzer xotirasidagi garajni (tanlangan mashina, har mashinaning tuningi) yangilab turadi
function keep(s, prev) {
  const now = s.saved ?? s.build // faqat o'rnatilgani yoziladi, kiydirib ko'rilayotgani emas
  const changed = now !== (prev.saved ?? prev.build)
  // tanlash ekranida varaqlanayotgan mashina hali "o'ziniki" emas
  const mine = s.screen !== 'select' && (changed || s.carId !== prev.carId || prev.screen === 'select')
  const put = s.garage === prev.garage ? {} : Object.fromEntries(Object.entries(s.garage).filter(([id, b]) => b !== prev.garage[id]))
  if (mine) put[s.carId] = now
  if (!Object.keys(put).length) return
  const old = recall(GARAGE) // boshqa oynada o'zgargan mashinalar ham saqlanib qolsin
  const codes = Object.fromEntries(Object.entries(put).map(([id, b]) => [id, isStockBuild(b) ? undefined : encodeBuild(b)]))
  remember(GARAGE, { car: mine ? s.carId : old.car, builds: { ...buildsOf(old), ...codes }, build: undefined })
  if (!mine) return
  const query = new URLSearchParams(location.search)
  if (query.has('mashina')) query.set('mashina', s.carId) // sahifa yangilansa, tuning boshqa mashinaga tushib qolmasin
  history.replaceState(null, '', `${query.size ? `?${query}` : location.pathname}#${encodeBuild(now)}`)
}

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
  const { active, progress } = useLoading()
  const title = useStore((s) => s.screen === 'title') // u yerda yuklanish START tugmasida ko'rinadi
  const [first, setFirst] = useState(true)
  const seen = useRef(false)
  useEffect(() => {
    if (active) seen.current = true
    else if (seen.current) setFirst(false)
  }, [active])
  if (!active || title) return null
  // butun ekranni faqat birinchi yuklash yopadi; mashina almashganda — kichik belgi
  if (!first) return <div className="loader-mini">Yuklanmoqda… {progress}%</div>
  return (
    <div className="loader">
      <div className="loader-title">YUKLANMOQDA</div>
      <div className="loader-track">
        <div style={{ width: `${progress}%` }} />
      </div>
      <div className="loader-pct">{progress}%</div>
    </div>
  )
}

export function Hud() {
  const photo = useStore((s) => s.photo)
  const order = useStore((s) => s.order)
  const toast = useStore((s) => s.toast)
  const toastGo = useStore((s) => s.toastGo)
  const screen = useStore((s) => s.screen)
  const car = useActiveCar()

  useEffect(() => useStore.subscribe(keep), [])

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
      ) : (
        <div className="hud">
          {screen === 'title' ? <Title /> : screen === 'menu' ? <MainMenu /> : screen === 'select' ? <CarSelect /> : <Tune />}
          <div className="credits">{car.credit}</div>
        </div>
      )}
      <Invite />
      {toast && (toastGo
        ? <button className="toast go" onClick={() => { play('open'); useStore.setState({ toast: null, toastGo: null }); toastGo() }}>{toast}<b>Ko'rish</b></button>
        : <div className="toast">{toast}</div>)}
    </>
  )
}
