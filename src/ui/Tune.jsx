import { useEffect, useMemo, useRef, useState } from 'react'
import { useGLTF } from '@react-three/drei'
import { MOODS, computePrice, formatSum, visualRating } from '../data'
import { SITE } from '../licences'
import { rules } from '../race/gears'
import { specOf, statsOf } from '../race/specs'
import { buildMenu, locate } from '../menu'
import { surfaceThumb } from '../scene/surfaces'
import { rimThumb } from '../scene/wheels'
import { audio, play, setAudio } from '../sound'
import { encodeBuild, useActiveCar, useStore } from '../store'
import { GearPanel } from './GearPanel'
import { Arrow, MenuIcon, ToolIcon } from './icons'
import { CarKlass } from './Klass'
import { PlatePanel } from './PlatePanel'

const priceText = (p) => (p === undefined ? '' : p ? `+${formatSum(p)} so'm` : 'Bepul')

// Tepadagi lenta: tanlangan band doim o'rtada
function Strip({ items, at, shape, onPick, onEnter }) {
  return (
    <>
      <div className="tn-pos"><i style={{ left: `${items.length > 1 ? 1 + (at / (items.length - 1)) * 98 : 50}%` }} /></div>
      <div className="tn-strip">
        <Arrow d="left" label="Oldingi" disabled={!at} onClick={() => onPick(at - 1)} />
        <div className="tn-icons">
          {[-2, -1, 0, 1, 2].map((d) => {
            const it = items[at + d]
            return it ? (
              <button key={it.id} className={'tn-icon' + (d ? '' : ' on')} title={it.label} aria-label={it.label} aria-current={!d || undefined} onClick={() => (d ? onPick(at + d) : onEnter())}>
                <MenuIcon id={it.icon} shape={shape} />
              </button>
            ) : <span key={d} />
          })}
        </div>
        <Arrow d="right" label="Keyingi" disabled={at === items.length - 1} onClick={() => onPick(at + 1)} />
      </div>
      <div className="tn-name" aria-live="polite">{items[at].label}</div>
    </>
  )
}

// Chapdagi variantlar. installed — hozir mashinada turgani (to'q sariq nuqta)
function Options({ item, installed, onPick, onStep }) {
  const box = useRef()
  useEffect(() => {
    const el = box.current?.querySelector('.on')
    if (el) box.current.scrollTop = el.offsetTop - box.current.offsetTop - box.current.clientHeight / 2 + el.clientHeight / 2
  }, [item.id, item.value])
  return (
    <div className="tn-list">
      <Arrow d="up" label="Oldingi variant" onClick={() => onStep(-1)} />
      <div className="tn-opts" ref={box}>
        {item.options.map((o) => (
          <button key={o.id} className={'tn-opt' + (o.id === item.value ? ' on' : '')} aria-pressed={o.id === item.value} onClick={() => onPick(o)}>
            {o.rim && <img src={rimThumb(o.rim)} alt="" />}
            {o.surface && <img className="mat" src={surfaceThumb(...o.surface)} alt="" />}
            {o.swatch && <i style={{ '--c': o.swatch }} />}
            <span>{o.label}</span>
            {o.id === installed && <em title="O'rnatilgan" />}
          </button>
        ))}
      </div>
      <Arrow d="down" label="Keyingi variant" onClick={() => onStep(1)} />
    </div>
  )
}

function Colors({ item, onPick }) {
  return (
    <div className="tn-colors">
      {item.colors.map((c) => (
        <button
          key={c.hex} className={'swatch' + (c.hex === item.color ? ' active' : '') + (c.hex === 'stock' ? ' stock' : '')}
          style={{ '--c': c.swatch ?? c.hex }} title={c.name ?? c.hex} aria-label={c.name ?? c.hex} aria-pressed={c.hex === item.color} onClick={() => onPick(c.hex)}
        />
      ))}
      <label className="swatch custom" title="Istalgan rang">
        <input type="color" aria-label="Istalgan rang" value={/^#/.test(item.color) ? item.color : '#888888'} onChange={(e) => onPick(e.target.value)} />
      </label>
    </div>
  )
}

function Tools() {
  const s = useStore()
  const car = useActiveCar()
  const [snd, setSnd] = useState({ ...audio })
  const moods = Object.keys(MOODS)
  const share = async () => {
    const url = `${location.origin}${location.pathname}?mashina=${s.carId}#${encodeBuild(s.saved ?? s.build)}`
    try {
      await navigator.clipboard.writeText(url)
      s.showToast("Havola nusxalandi — do'stingizga yuboring!")
    } catch {
      s.showToast('Havola manzil qatorida — uni nusxalang.')
    }
  }
  const list = [
    ['music', snd.music ? "Musiqani o'chirish" : 'Musiqani yoqish', () => setSnd(setAudio({ music: !snd.music })), snd.music, !snd.music],
    ['sfx', snd.sfx ? "Tovushlarni o'chirish" : 'Tovushlarni yoqish', () => setSnd(setAudio({ sfx: !snd.sfx })), snd.sfx, !snd.sfx],
    ['lights', 'Faralar', s.toggleLights, s.lights],
    car.doors && ['doors', 'Eshiklar (bittasini ochish — ustiga bosing)', s.toggleDoors, Object.values(s.doors).some(Boolean)],
    ['rotate', 'Aylantirish', s.toggleAutoRotate, s.autoRotate],
    ['mood', `Muhit: ${MOODS[s.mood].label}`, () => {
      const next = moods[(moods.indexOf(s.mood) + 1) % moods.length]
      s.setMood(next)
      s.showToast(`Muhit: ${MOODS[next].label}`)
    }],
    ['photo', 'Foto rejim', () => s.setPhoto(true)],
    ['share', 'Ulashish', share],
    ['reset', 'Zavod holatiga qaytarish', () => { s.resetBuild(); s.showToast('Zavod holatiga qaytarildi') }],
  ].filter(Boolean)
  return (
    <div className="tn-tools">
      {list.map(([id, label, onClick, on, off]) => (
        <button key={id} className={on ? 'on' : ''} title={label} aria-label={label} onClick={onClick}><ToolIcon id={id} off={off} /></button>
      ))}
    </div>
  )
}

// Kuchaytirishda: hozirgi ko'rsatkichlar; kulrang chiziq — o'rnatilgani, yashil — kiydirib ko'rilayotgani
function Stats({ carId, build, installed, onGears }) {
  const now = statsOf(carId, build)
  const was = statsOf(carId, installed)
  const rows = [
    ['Quvvat', 'hp', 'o.k.', 0, (v) => v / 900],
    ['0–100 km/soat', 't100', 's', 2, (v) => (11 - v) / 9],
    ['1000 metr', 't1000', 's', 2, (v) => (33 - v) / 17],
  ]
  const w = (k) => `${Math.min(1, Math.max(0.03, k)) * 100}%`
  // kuch oshgach uzatmalar unga to'g'ri kelmay qolsa — aytib turiladi
  const spec = specOf(carId, build)
  const tip = onGears && spec.gears.length > 1 && spec.hp !== specOf(carId).hp && rules(spec).list.find((r) => !r.ok)
  return (
    <div className="tn-stats">
      {rows.map(([label, key, unit, digits, bar]) => {
        const d = now[key] - was[key]
        return (
          <div key={key}>
            <span>{label}<b>{now[key].toFixed(digits)} {unit}{Math.abs(d) >= 0.005 && <em className={(key === 'hp') === d > 0 ? '' : 'worse'}> {d > 0 ? '+' : '−'}{Math.abs(d).toFixed(digits)}</em>}</b></span>
            <p><i className="was" style={{ width: w(bar(was[key])) }} /><i style={{ width: w(bar(now[key])) }} /></p>
          </div>
        )
      })}
      {tip && <button className="tn-tip" onClick={onGears}>{tip.text}<u>Kuchni uzatmalarga bo'lish</u></button>}
    </div>
  )
}

function Bill({ bill }) {
  const openOrder = useStore((s) => s.openOrder)
  return (
    <section className="tn-bill">
      <h2>Smeta (taxminiy)</h2>
      <ul>
        {!bill.items.length && <li>Hali hech narsa tanlanmagan</li>}
        {bill.items.map(([name, p]) => <li key={name}><span>{name}</span><span>{formatSum(p)}</span></li>)}
      </ul>
      <p><span>Jami</span><b>{formatSum(bill.total)} so'm</b></p>
      {SITE !== 'notijoriy' && <button className="cta" disabled={!bill.items.length} onClick={openOrder}>Buyurtma berish</button>}
    </section>
  )
}

function Ask({ diff }) {
  const answer = useStore((s) => s.answer)
  const go = (yes) => { play(yes ? 'wrench' : 'back'); answer(yes) }
  return (
    <div className="tn-shade">
      <div className="tn-ask" role="alertdialog" aria-modal="true" aria-labelledby="ask-t">
        <p id="ask-t">Mashina ko'rinishi o'zgardi. O'rnatilsinmi?</p>
        <small>Smeta: {diff < 0 ? '−' : '+'}{formatSum(Math.abs(diff))} so'm</small>
        <div>
          <button className="main" autoFocus onClick={() => go(true)}>Ha</button>
          <button onClick={() => go(false)}>Yo'q</button>
        </div>
      </div>
    </div>
  )
}

// Tuning ekrani: ← → band, ↑ ↓ variant, Enter — kirish / o'rnatish, Esc — orqaga
export function Tune() {
  const s = useStore()
  const car = useActiveCar()
  const [billOpen, setBillOpen] = useState(false)
  const menu = useMemo(() => buildMenu(car, s.build), [car, s.build])
  const { title, items, at } = locate(menu, s.shop, s.item)
  const item = items[at]
  // o'rnatilgan holatdagi menyu: "O'rnatilgan" belgisi shundan
  const old = useMemo(() => (s.saved ? buildMenu(car, s.saved) : menu), [car, s.saved, menu])
  const oldItem = locate(old, s.shop, item.id).items.find((n) => n.id === item.id)
  const bill = useMemo(() => computePrice(s.build, car), [s.build, car])
  const oldTotal = useMemo(() => (s.saved ? computePrice(s.saved, car).total : bill.total), [s.saved, car, bill])
  const rating = visualRating(s.build, car)
  const option = item.options?.find((o) => o.id === item.value)
  // variant narxi + rang narxi (zavod rangi bepul)
  const paid = item.basePrice ?? (item.color && item.color !== 'stock' ? item.colorPrice : 0)
  const price = option?.price === undefined && !paid ? '' : priceText((option?.price ?? 0) + (paid ?? 0))
  const colorName = item.colors && (item.colors.find((c) => c.hex === item.color)?.name ?? (item.color ? 'Maxsus rang' : null))

  // to'plam faylini oldindan yuklab qo'yamiz — tanlaganda kutilmaydi
  useEffect(() => {
    if (s.shop[0] === 'body' && car.kits) useGLTF.preload(car.kits.url, '/draco/')
  }, [s.shop, car])

  // fara rangi tanlanayotganda faralar o'zi yonadi, chiqilganda oldingi holiga qaytadi
  useEffect(() => {
    if (!item.lights || useStore.getState().lights) return
    useStore.setState({ lights: true })
    return () => useStore.setState({ lights: false })
  }, [item.lights])

  // yukxona audiosi: orqa eshik o'zi ochiladi
  useEffect(() => {
    const key = item.opens
    if (!key || useStore.getState().doors[key]) return
    const set = (v) => useStore.setState((st) => ({ doors: { ...st.doors, [key]: v } }))
    set(true)
    return () => set(false)
  }, [item.opens])

  const focus = (i) => {
    if (!items[i]) return
    play('move')
    s.setMenu(s.shop, items[i].id)
    if (items[i].view !== s.view) s.setView(items[i].view)
  }
  const pick = (patch) => { play('option'); s.preview(patch) }
  const step = (d) => {
    const list = item.options
    if (!list) return
    const i = list.findIndex((o) => o.id === item.value)
    pick(list[(Math.max(i, d > 0 ? -1 : 0) + d + list.length) % list.length].patch)
  }
  const enter = () => {
    if (item.items) {
      play('open')
      s.setMenu([...s.shop, item.id], item.items[0].id)
      s.setView(item.items[0].view)
    } else if (s.saved) {
      play(item.sound ?? 'wrench')
      s.install()
      s.showToast("O'rnatildi")
    } else play('no')
  }
  const back = () => {
    const leave = () => {
      if (!s.shop.length) return useStore.getState().openMenu()
      const shop = s.shop.slice(0, -1)
      const last = s.shop.at(-1)
      s.setMenu(shop, last)
      s.setView(locate(menu, shop, last).items.find((n) => n.id === last).view)
    }
    play('back')
    // guruh ichidan (rul → salon) chiqishda so'ralmaydi, faqat do'kondan
    if (s.shop.length > 1) leave()
    else s.guard(leave)
  }

  useEffect(() => {
    const onKey = (e) => {
      const st = useStore.getState()
      const tag = e.target.tagName
      if (st.ask) {
        if (e.key === 'Escape') useStore.setState({ ask: null })
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') document.querySelector('.tn-ask button:not(:focus)')?.focus()
        return
      }
      if (e.key === 'Escape') billOpen ? setBillOpen(false) : back()
      else if (tag === 'INPUT' || tag === 'SELECT') return
      else if (e.key === 'ArrowLeft') focus(at - 1)
      else if (e.key === 'ArrowRight') focus(at + 1)
      else if (e.key === 'ArrowUp') step(-1)
      else if (e.key === 'ArrowDown') step(1)
      else if (e.key === 'Enter' && tag !== 'BUTTON') { if (!e.repeat) enter() }
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    // sichqoncha bilan bosilgan tugmada fokus qolmaydi — Enter doim "O'rnatish" bo'lib ishlaydi
    <div className="tn" onClick={(e) => e.detail && e.target.closest('button')?.blur()}>
      <div className="tn-top">
        <div className="tn-title">
          <h1>{title}</h1>
          <span><CarKlass carId={car.id} build={s.build} was={s.saved ?? s.build} />{car.name}</span>
        </div>
        <Strip items={items} at={at} shape={car.shape} onPick={focus} onEnter={enter} />
      </div>

      <div className="tn-mid">
        {item.panel === 'gears' && <GearPanel key={car.id} carId={car.id} b={s.build} set={s.preview} />}
        {item.panel === 'plate' && <div className="tn-panel"><PlatePanel b={s.build} set={s.preview} /></div>}
        {item.options && <Options item={item} installed={oldItem?.value} onPick={(o) => pick(o.patch)} onStep={step} />}
        <div className="tn-rate">
          <span>Ko'rinish</span>
          <b>{rating.toFixed(2)} ★</b>
          <div><i style={{ height: `${rating * 10}%` }} /></div>
        </div>
        <Tools />
      </div>

      <div className="tn-bottom">
        {(s.shop[0] ?? item.id) === 'power' && <Stats carId={car.id} build={s.build} installed={s.saved ?? s.build} onGears={s.shop[0] === 'power' && item.id !== 'gears' ? () => focus(items.findIndex((n) => n.id === 'gears')) : null} />}
        {!item.items && !item.panel && (
          <div className="tn-info">
            <div className="tn-what">
              <b>{[option?.label, colorName].filter(Boolean).join(' · ') || item.label}</b>
              <small>
                {[option?.desc, item.note, price].filter(Boolean).join(' · ')}
                {option && option.id === oldItem?.value && !s.saved && <u> · O'rnatilgan</u>}
              </small>
            </div>
            {item.colors && <Colors item={item} onPick={(hex) => pick(item.setColor(hex))} />}
            {item.sliders && (
              <div className="tn-sliders">
                {item.sliders.map((l) => (
                  <label key={l.label} className="slider">
                    <span>{l.label}<b>{l.value}{l.unit}</b></span>
                    <input type="range" min={l.min} max={l.max} step={l.step} value={l.value} onChange={(e) => s.preview(l.set(+e.target.value))} />
                  </label>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="tn-actions">
          {billOpen && <Bill bill={bill} />}
          <button className="tn-sum" aria-expanded={billOpen} onClick={() => setBillOpen(!billOpen)}>
            <small>Smeta {billOpen ? '▾' : '▴'}</small>
            {formatSum(bill.total)} so'm
          </button>
          <div className="tn-buttons">
            <button onClick={back}>{s.shop.length ? 'Orqaga' : 'Menyu'}</button>
            {!s.shop.length && <button onClick={() => { play('open'); s.guard(s.openSelect) }}>Mashina tanlash</button>}
            {!s.shop.length && <button onClick={() => { play('open'); s.openRace() }}>Drag poyga</button>}
            {s.saved && <button onClick={() => { play('back'); s.revert() }}>Bekor qilish</button>}
            <button className="main" disabled={!item.items && !s.saved} onClick={enter}>{item.items ? 'Davom etish' : "O'rnatish"}</button>
          </div>
        </div>
      </div>
      {s.ask && <Ask diff={bill.total - oldTotal} />}
    </div>
  )
}
