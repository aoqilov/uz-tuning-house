import { useEffect, useMemo, useState } from 'react'
import { SALON_ZONES, SHOP, computePrice, formatSum } from '../data'
import { formatPlate, plateOf } from '../plate'
import { play } from '../sound'
import { encodeBuild, useActiveCar, useStore } from '../store'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Sahnadan 16:10 surat (o'rtasidan kesib)
function snap() {
  const src = document.querySelector('canvas')
  const w = Math.min(src.width, src.height * 1.6)
  const c = document.createElement('canvas')
  c.width = 1120
  c.height = 700
  c.getContext('2d').drawImage(src, (src.width - w) / 2, (src.height - w / 1.6) / 2, w, w / 1.6, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.88)
}

const load = () => {
  try { return JSON.parse(localStorage.getItem('uz-buyurtma')) ?? {} } catch { return {} }
}

// Buyurtma varag'i: ro'yxat, suratlar, PDF / Telegram / nusxalash. Server yo'q — varaqni mijozning o'zi yuboradi.
export function Order() {
  const build = useStore((s) => s.build)
  const showToast = useStore((s) => s.showToast)
  const car = useActiveCar()
  const { items, total } = useMemo(() => computePrice(build, car), [build, car])
  const salon = (build.ambient && !car.noCabin) || Object.keys(SALON_ZONES).some((z) => car.zones?.includes(z) && build.salon[z] !== 'stock')
  const shots = useMemo(() => [['home', 'Oldidan'], ['part_rear', 'Orqadan'], ...(salon ? [['interior', 'Salon']] : [])], [salon])
  const [photos, setPhotos] = useState({})
  const [who, setWho] = useState(() => ({ name: '', phone: '', note: '', ...load() }))
  const [now] = useState(() => new Date())
  const p2 = (n) => String(n).padStart(2, '0')
  const date = `${p2(now.getDate())}.${p2(now.getMonth() + 1)}.${now.getFullYear()} ${p2(now.getHours())}:${p2(now.getMinutes())}`
  const no = `${String(now.getFullYear()).slice(2)}${p2(now.getMonth() + 1)}${p2(now.getDate())}-${p2(now.getHours())}${p2(now.getMinutes())}`
  const plate = plateOf(build)
  const plateText = build.plate ? `${plate.region} ${formatPlate(plate.type, plate.text)}` : ''
  const ready = shots.every(([v]) => photos[v])

  // kamera varaq ortida har bir burchakka borib suratga tushadi, keyin joyiga qaytadi
  useEffect(() => {
    let alive = true
    const { view, setView } = useStore.getState()
    ;(async () => {
      for (const [v] of shots) {
        setView(v)
        await sleep(2600)
        if (!alive) return
        const img = snap()
        setPhotos((p) => ({ ...p, [v]: img }))
      }
      setView(view)
    })()
    return () => {
      alive = false
      setView(view)
    }
  }, [shots])

  const close = () => { play('back'); useStore.setState({ order: false }) }
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const edit = (k) => (e) => {
    const next = { ...who, [k]: e.target.value }
    setWho(next)
    try { localStorage.setItem('uz-buyurtma', JSON.stringify({ name: next.name, phone: next.phone })) } catch { /* xotira yopiq bo'lsa — saqlanmaydi */ }
  }

  const link = `${location.origin}${location.pathname}?mashina=${car.id}#${encodeBuild(build)}`
  const online = !/^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname) // ichki manzil boshqa odamda ochilmaydi
  const text = [
    `Tuning buyurtmasi № ${no}`, `Mashina: ${car.name}`, plateText ? `Davlat raqami: ${plateText}` : null,
    who.name ? `Mijoz: ${who.name}` : null, who.phone ? `Telefon: ${who.phone}` : null, '',
    ...items.map(([name, p, hex], i) => `${i + 1}. ${name}${hex ? ` (${hex})` : ''} — ${formatSum(p)} so'm`), '',
    `Jami (taxminiy): ${formatSum(total)} so'm`, who.note ? `Izoh: ${who.note}` : null,
  ].filter((l) => typeof l === 'string').join('\n').replace(/\n{3,}/g, '\n\n')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(online ? `${text}\n\n${link}` : text)
      showToast("Ro'yxat nusxalandi")
      return true
    } catch {
      showToast("Nusxalab bo'lmadi — PDF qilib saqlang")
      return false
    }
  }
  const telegram = () => {
    // do'kon manzili berilgan bo'lsa — o'sha suhbat, aks holda mijoz kimga yuborishni o'zi tanlaydi
    const url = SHOP.telegram
      ? `https://t.me/${SHOP.telegram}?text=${encodeURIComponent(text)}`
      : `https://t.me/share/url?url=${encodeURIComponent(online ? link : text)}${online ? `&text=${encodeURIComponent(text)}` : ''}`
    window.open(url, '_blank', 'noopener')
  }
  const print = () => {
    const old = document.title
    document.title = `Tuning ${car.name} ${no}` // PDF fayl nomi
    window.print()
    document.title = old
  }

  return (
    <div className="order">
      <div className="or-bar">
        <button className="main" disabled={!ready} onClick={print}>{ready ? 'PDF saqlash / chop etish' : 'Suratga olinmoqda…'}</button>
        <button onClick={telegram}>Telegram orqali yuborish</button>
        <button onClick={copy}>Matnni nusxalash</button>
        <button onClick={close}>Yopish (Esc)</button>
      </div>
      <article className="or-page" role="dialog" aria-modal="true" aria-labelledby="or-t">
        <header>
          <div>
            <h1 id="or-t">Tuning buyurtmasi</h1>
            <b>{car.name}{plateText && ` · ${plateText}`}</b>
          </div>
          <p>№ {no}<br />{date}<br />{SHOP.name}{SHOP.phone && <><br />{SHOP.phone}</>}</p>
        </header>
        <div className={`or-photos n${shots.length}`}>
          {shots.map(([v, label]) => (
            <figure key={v}>{photos[v] ? <img src={photos[v]} alt={`${car.name} — ${label}`} /> : <div />}<figcaption>{label}</figcaption></figure>
          ))}
        </div>
        <div className="or-who">
          <label>Mijoz<input value={who.name} onChange={edit('name')} placeholder="Ismingiz" autoComplete="name" /></label>
          <label>Telefon<input value={who.phone} onChange={edit('phone')} placeholder="+998" type="tel" autoComplete="tel" /></label>
          <label className="wide">Izoh<input value={who.note} onChange={edit('note')} placeholder="Ustaga qo'shimcha gap" /></label>
        </div>
        <table>
          <thead><tr><th>№</th><th>Ish / detal</th><th>Rang kodi</th><th>Narxi, so'm</th></tr></thead>
          <tbody>
            {items.map(([name, p, hex], i) => (
              <tr key={name}><td>{i + 1}</td><td>{name}</td><td>{hex && <><i style={{ background: hex }} />{hex}</>}</td><td>{formatSum(p)}</td></tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan="3">Jami (taxminiy)</td><td>{formatSum(total)}</td></tr></tfoot>
        </table>
        <p className="or-note">Narxlar taxminiy, aniq narx va muddatni usta mashinani ko'rgach aytadi. Ekrandagi rang haqiqiysidan biroz farq qilishi mumkin.</p>
      </article>
    </div>
  )
}
