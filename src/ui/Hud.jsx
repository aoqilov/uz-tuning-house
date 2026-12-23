import { useEffect, useMemo, useRef, useState } from 'react'
import { useGLTF, useProgress } from '@react-three/drei'
import {
  ACCENTS, AMBIENT_COLORS, CATEGORIES, ENGINES, FINISHES, FRONT_KITS, KIT_TRIMS, MOODS, NEON_COLORS, PAINTS,
  PLATE_NUMBERS, PLATE_REGIONS, PLATE_TYPES, RIMS, RIM_COLORS, RIM_MODELS, RIM_SIZES, SALON_COLORS, SALON_MATS, SALON_PRESETS, SALON_ZONES, TIRES,
  computePrice, computeStats, formatSum, frontKit, matOf, matPrice, presetPrice, stockMat, styleStars, tireLabel,
} from '../data'
import {
  PLATE_FONT_LOAD, PLATE_MM, convertPlate, drawPlate, fitPlate, formatPlate, plateOf, randomPlate, withDigits,
} from '../plate'
import { encodeBuild, useActiveCar, useStore } from '../store'
import { hasTrim, partOf, partsFor, slotsIn } from '../parts'
import { SLOTS } from '../parts/slots'
import { surfaceThumb } from '../scene/surfaces'
import { rimThumb } from '../scene/wheels'
import { CarSelect } from './CarSelect'
import { SteeringOptions, SteeringPresets } from './SteeringPanel'

/* ───────────── Kichik qismlar ───────────── */

function Swatches({ items, value, onPick, custom }) {
  return (
    <div className="swatches">
      {items.map((it) => {
        const hex = typeof it === 'string' ? it : it.hex
        return (
          <button
            key={hex}
            className={'swatch' + (value === hex ? ' active' : '') + (hex === 'stock' ? ' stock' : '')}
            style={{ '--c': it.swatch ?? hex }}
            title={it.name ?? hex}
            onClick={() => onPick(hex)}
          />
        )
      })}
      {custom && (
        <label className="swatch custom" title="Istalgan rang">
          <input type="color" value={/^#/.test(value) ? value : '#888888'} onChange={(e) => onPick(e.target.value)} />
          <span>+</span>
        </label>
      )}
    </div>
  )
}

function Choice({ active, onClick, label, desc, price }) {
  return (
    <button className={'choice' + (active ? ' active' : '')} onClick={onClick}>
      <span className="choice-label">{label}</span>
      {desc && <span className="choice-desc">{desc}</span>}
      {price !== null && <span className="choice-price">{price ? `+${formatSum(price)} so'm` : 'Bepul'}</span>}
    </button>
  )
}

function Slider({ label, value, min, max, step, unit, onChange }) {
  return (
    <label className="slider">
      <span className="slider-head">
        <span>{label}</span>
        <b>
          {value}
          {unit}
        </b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
    </label>
  )
}

/* ───────────── Yuklangan detallar (src/parts/list) ───────────── */

// Bitta slot variantlari: zavod + shu mashinaga tushadigan detallar. patch — boshqa sozlamalarni ham o'zgartirish
function SlotChoices({ slot, b, set, stock = true, patch }) {
  const car = useActiveCar()
  const list = partsFor(car, slot)
  const active = partOf(b, car, slot)
  if (!list.length) return null
  const pick = (id) => set({ parts: { ...b.parts, [slot]: id }, ...(id !== 'stock' && patch) })
  return (
    <>
      <div className="choices col">
        {stock && <Choice active={!active} label="Standart" desc="Zavod holati" price={0} onClick={() => pick('stock')} />}
        {list.map((p) => (
          <Choice key={p.id} active={active?.id === p.id} label={p.label} desc={p.desc} price={p.price} onClick={() => pick(p.id)} />
        ))}
      </div>
      {active && hasTrim(active) && (
        <>
          <h4>Qoplamasi</h4>
          <div className="choices">
            {Object.entries(KIT_TRIMS).map(([id, t]) => (
              <Choice key={id} active={b.partTrim[slot] === id} label={t.label} price={t.price} onClick={() => set({ partTrim: { ...b.partTrim, [slot]: id } })} />
            ))}
          </div>
        </>
      )}
    </>
  )
}

function PartsPanel({ b, set }) {
  const car = useActiveCar()
  const setView = useStore((s) => s.setView)
  const slots = slotsIn(car, 'parts')
  const [picked, setPicked] = useState(slots[0])
  const slot = slots.includes(picked) ? picked : slots[0]
  if (!slot) return <p className="hint">{car.name} uchun qo'shimcha detallar hali tayyorlanmagan.</p>
  return (
    <>
      <h4>Qism</h4>
      <div className="zones">
        {slots.map((s) => (
          <button key={s} className={'zone' + (s === slot ? ' active' : '')} onClick={() => { setPicked(s); setView(SLOTS[s].view) }}>
            <i className={partOf(b, car, s) ? 'changed' : ''} style={{ '--c': partOf(b, car, s) ? 'var(--acc)' : 'transparent' }} />
            {SLOTS[s].label}
          </button>
        ))}
      </div>
      <h4>{SLOTS[slot].label}</h4>
      <SlotChoices slot={slot} b={b} set={set} />
    </>
  )
}

/* ───────────── Har bir kategoriya paneli ───────────── */

function PaintPanel({ b, set }) {
  const car = useActiveCar()
  const paints = useMemo(() => [{ name: 'Zavod rangi', hex: 'stock', swatch: car.defaultPaint }, ...PAINTS], [car])
  const name = paints.find((p) => p.hex === b.paint)?.name ?? 'Maxsus rang'
  return (
    <>
      <h4>Rang — {name}</h4>
      <Swatches items={paints} value={b.paint} onPick={(paint) => set({ paint })} custom />
      <h4>Qoplama</h4>
      <div className="choices">
        {Object.entries(FINISHES).map(([id, f]) => (
          <Choice key={id} active={b.finish === id} label={f.label} price={f.price} onClick={() => set({ finish: id })} />
        ))}
      </div>
    </>
  )
}

// Balon diametri (faqat wheelKit'i bor mashinada)
function TireSize({ b, set }) {
  const { wheelKit } = useActiveCar()
  return <Slider label="Balon diametri" value={b.tireD} min={wheelKit.tire[0]} max={wheelKit.tire[1]} step={1} unit=" sm" onChange={(tireD) => set({ tireD })} />
}

function RimsPanel({ b, set }) {
  const car = useActiveCar()
  const rimPart = partOf(b, car, 'rim')
  const rims = partsFor(car, 'rim')
  return (
    <>
      {car.wheelKit && (
        <>
          <h4>Disk modeli — {rimPart?.label ?? RIM_MODELS[b.rimModel].label}</h4>
          <div className="rim-models">
            {Object.entries(RIM_MODELS).map(([id, r]) => (
              <button
                key={id}
                className={!rimPart && b.rimModel === id ? 'active' : ''}
                title={r.price ? `${r.label} · +${formatSum(r.price)} so'm` : r.label}
                onClick={() => set({ rimModel: id, parts: { ...b.parts, rim: 'stock' } })}
              >
                <img src={rimThumb(id)} alt="" />
                {r.label}
              </button>
            ))}
          </div>
          {rims.length > 0 && <h4>Boshqa disklar</h4>}
          <SlotChoices slot="rim" b={b} set={set} stock={false} />
          <h4>O'lcham — {tireLabel(b, car)}</h4>
          <div className="chips">
            {RIM_SIZES.map((n) => (
              <button key={n} className={b.rimSize === n ? 'active' : ''} onClick={() => set({ rimSize: n })}>
                R{n}
              </button>
            ))}
          </div>
          <TireSize b={b} set={set} />
        </>
      )}
      {!car.wheelKit && rims.length > 0 && <h4>Disk modeli — {rimPart?.label ?? 'Zavod'}</h4>}
      {!car.wheelKit && <SlotChoices slot="rim" b={b} set={set} />}
      <h4>Disk rangi</h4>
      <div className="choices">
        {Object.entries(RIMS).map(([id, r]) => (
          <Choice key={id} active={b.rim === id} label={r.label} price={r.price} onClick={() => set({ rim: id })} />
        ))}
      </div>
      {b.rim === 'custom' && (
        <>
          <h4>Istalgan rang</h4>
          <Swatches items={RIM_COLORS} value={b.rimColor} onPick={(rimColor) => set({ rimColor })} custom />
        </>
      )}
      <p className="hint">
        {car.wheelKit
          ? "Zavod o'lchami: 235/50 R19, 72 sm. Balon kattalashsa, mashina ham ko'tariladi."
          : rims.length ? 'Disk o\'lchami bu mashinada o\'zgarmaydi.' : `${car.name} uchun boshqa disk modellari hali tayyorlanmagan.`}
      </p>
    </>
  )
}

function BumperPanel({ b, set }) {
  const car = useActiveCar()
  const lights = useStore((s) => s.lights)
  const toggleLights = useStore((s) => s.toggleLights)
  const kits = car.kits?.front
  const active = frontKit(b, car) ?? 'stock'

  // bo'lim ochilganda to'plam faylini oldindan yuklab qo'yamiz — tanlaganda kutilmaydi
  useEffect(() => {
    if (car.kits) useGLTF.preload(car.kits.url, '/draco/')
  }, [car])

  const front = partOf(b, car, 'front')
  const noKit = { bumper: 'stock' }
  if (!kits && partsFor(car, 'front').length)
    return (
      <>
        <h4>Old bamper</h4>
        <SlotChoices slot="front" b={b} set={set} />
      </>
    )
  if (!kits) return <p className="hint">{car.name} uchun bamper to'plamlari hali tayyorlanmagan.</p>

  return (
    <>
      <h4>Old bamper</h4>
      <div className="choices col">
        {['stock', ...Object.keys(kits)].map((id) => {
          const k = FRONT_KITS[id]
          return <Choice key={id} active={!front && active === id} label={k.label} desc={k.desc} price={k.price} onClick={() => set({ bumper: id, parts: { ...b.parts, front: 'stock' } })} />
        })}
      </div>
      <SlotChoices slot="front" b={b} set={set} stock={false} patch={noKit} />
      {active !== 'stock' && (
        <>
          <h4>Splitter qoplamasi</h4>
          <div className="choices">
            {Object.entries(KIT_TRIMS).map(([id, t]) => (
              <Choice key={id} active={b.kitTrim === id} label={t.label} price={t.price} onClick={() => set({ kitTrim: id })} />
            ))}
          </div>
        </>
      )}
      {FRONT_KITS[active].drl && (
        <>
          <h4>DRL chiroqlar</h4>
          <div className="choices two">
            <Choice active={!lights} label="O'chiq" price={null} onClick={() => lights && toggleLights()} />
            <Choice active={lights} label="Yoqilgan" price={null} onClick={() => !lights && toggleLights()} />
          </div>
        </>
      )}
      <p className="hint">
        Sport GT'da panjara va havo olgich tishlari qora bo'ladi. DRL «Faralar» bilan birga yonadi.
      </p>
    </>
  )
}

function TintPanel({ b, set }) {
  return (
    <>
      <Slider label="Qoraytirish" value={Math.round(b.tint * 100)} min={0} max={95} step={5} unit="%" onChange={(v) => set({ tint: v / 100 })} />
      <p className="hint">Eslatma: O'zbekistonda tonirovka uchun ruxsatnoma talab qilinadi.</p>
    </>
  )
}

function StancePanel({ b, set }) {
  return (
    <>
      <Slider label="Pasaytirish" value={b.drop} min={0} max={5} step={0.5} unit=" sm" onChange={(drop) => set({ drop })} />
      <Slider label="Camber" value={b.camber} min={0} max={8} step={0.5} unit="°" onChange={(camber) => set({ camber })} />
      <Slider label="G'ildirak chiqishi" value={b.offset} min={0} max={4} step={0.5} unit=" sm" onChange={(offset) => set({ offset })} />
      <p className="hint">Camber 3° dan oshsa ko'rinish chiroyli, lekin boshqaruv yomonlashadi.</p>
    </>
  )
}

function NeonPanel({ b, set }) {
  const mood = useStore((s) => s.mood)
  const setMood = useStore((s) => s.setMood)
  return (
    <>
      <div className="choices two">
        <Choice active={!b.neon} label="O'chiq" onClick={() => set({ neon: false })} />
        <Choice active={b.neon} label="Yoqilgan" price={1_600_000} onClick={() => set({ neon: true })} />
      </div>
      <h4>Neon rangi</h4>
      <Swatches items={NEON_COLORS} value={b.neonColor} onPick={(neonColor) => set({ neonColor, neon: true })} />
      {mood === 'studiya' && (
        <button className="link" onClick={() => setMood('garaj')}>
          Neon qorong'ida yaxshi ko'rinadi — Garaj muhitiga o'tish
        </button>
      )}
    </>
  )
}

function InteriorPanel({ b, set }) {
  const car = useActiveCar()
  const setView = useStore((s) => s.setView)
  const zones = car.zones ?? []
  const [picked, setPicked] = useState(zones[0])
  const zone = zones.includes(picked) ? picked : zones[0]
  const info = SALON_ZONES[zone]

  const palette = useMemo(
    () => [{ name: 'Zavod', hex: 'stock', swatch: car.zoneStock?.[zone] }, ...(info.accent ? ACCENTS : SALON_COLORS)],
    [car, zone, info],
  )
  const colorName = palette.find((c) => c.hex === b.salon[zone])?.name ?? 'Maxsus'

  const pickZone = (z) => {
    setPicked(z)
    setView(SALON_ZONES[z].view) // kamera shu qismga uchadi
  }
  const paint = (hex) => set({ salon: { ...b.salon, [zone]: hex } })
  // zonadagi rang (zavod holatida — mashinaning zavod rangi)
  const hexOf = (z) => (b.salon[z] === 'stock' ? car.zoneStock?.[z] : b.salon[z]) ?? '#888888'
  const mats = car.salonMats && stockMat(zone) ? Object.keys(SALON_MATS) : []
  const mat = matOf(b.salonMat, zone)
  const pickMat = (id) => set({ salonMat: { ...b.salonMat, [zone]: id === stockMat(zone) ? 'stock' : id } })
  const presetActive = (p) =>
    zones.every((z) => (p.set[z] ?? 'stock') === b.salon[z] && (!car.salonMats || !stockMat(z) || matOf(b.salonMat, z) === (p.mats?.[z] ?? stockMat(z))))
  const applyPreset = (p) =>
    set({
      salon: { ...b.salon, ...Object.fromEntries(zones.map((z) => [z, p.set[z] ?? 'stock'])) },
      ...(car.salonMats && { salonMat: Object.fromEntries(Object.keys(b.salonMat).map((z) => [z, p.mats?.[z] ?? 'stock'])) }),
    })

  return (
    <>
      {zones.length > 2 && (
        <>
          <h4>Tayyor uslublar</h4>
          <div className="choices">
            {SALON_PRESETS.map((p) => (
              <Choice key={p.name} active={presetActive(p)} label={p.name} desc={p.desc} price={presetPrice(p, car)} onClick={() => applyPreset(p)} />
            ))}
          </div>
        </>
      )}
      <h4>Qism</h4>
      <div className="zones">
        {zones.map((z) => {
          const v = b.salon[z]
          return (
            <button key={z} className={'zone' + (z === zone ? ' active' : '')} onClick={() => pickZone(z)}>
              <i className={v === 'stock' ? '' : 'changed'} style={{ '--c': v === 'stock' ? car.zoneStock?.[z] : v }} />
              {SALON_ZONES[z].label}
            </button>
          )
        })}
      </div>
      {zone === 'steering' && car.steer && <SteeringPresets b={b} set={set} Choice={Choice} />}
      <h4>
        {zone === 'steering' && car.steer ? 'Ushlagich' : info.label} — {colorName}
      </h4>
      <Swatches items={palette} value={b.salon[zone]} onPick={paint} custom />
      {mats.length > 0 && (
        <>
          <h4>Material — {SALON_MATS[mat].label}</h4>
          <div className="rim-models mats">
            {mats.map((id) => (
              <button
                key={id}
                className={mat === id ? 'active' : ''}
                title={`${SALON_MATS[id].desc} · ${matPrice(zone, id) ? `+${formatSum(matPrice(zone, id))} so'm` : 'Zavod'}`}
                onClick={() => pickMat(id)}
              >
                <img src={surfaceThumb(id, hexOf(zone), hexOf('piping'))} alt="" />
                {SALON_MATS[id].label}
              </button>
            ))}
          </div>
          <p className="hint">
            {SALON_MATS[mat].desc}{matPrice(zone, mat) ? ` · +${formatSum(matPrice(zone, mat))} so'm` : ' · zavod materiali'}
          </p>
        </>
      )}
      {zone === 'steering' && car.steer && <SteeringOptions b={b} set={set} car={car} Choice={Choice} Swatches={Swatches} />}
      <h4>Ambient yorug'lik</h4>
      <div className="choices two">
        <Choice active={!b.ambient} label="O'chiq" onClick={() => set({ ambient: false })} />
        <Choice active={b.ambient} label="Yoqilgan" price={2_500_000} onClick={() => set({ ambient: true })} />
      </div>
      <div style={{ marginTop: 8 }}>
        <Swatches items={AMBIENT_COLORS} value={b.ambientColor} onPick={(ambientColor) => set({ ambientColor, ambient: true })} />
      </div>
      <p className="hint">Qismni tanlang — kamera o'sha joyga boradi. Sichqoncha bilan salon ichida aylantirib ko'ring. «Z» — zavod holati.</p>
    </>
  )
}

function EnginePanel({ b, set }) {
  return (
    <div className="choices col">
      {ENGINES.map((e, i) => (
        <Choice key={i} active={b.engine === i} label={e.label} desc={e.desc} price={e.price} onClick={() => set({ engine: i })} />
      ))}
    </div>
  )
}

function TiresPanel({ b, set }) {
  const car = useActiveCar()
  return (
    <>
      {car.wheelKit && (
        <>
          <h4>O'lcham — {tireLabel(b, car)}</h4>
          <TireSize b={b} set={set} />
        </>
      )}
    <div className="choices col">
      {Object.entries(TIRES).map(([id, t]) => (
        <Choice key={id} active={b.tires === id} label={t.label} desc={t.desc} price={t.price} onClick={() => set({ tires: id })} />
      ))}
    </div>
    </>
  )
}

// Nomerning 2D ko'rinishi — 3D teksturani chizadigan funksiyaning o'zi bilan
function PlatePreview({ plate }) {
  const ref = useRef()
  const { type, region, text } = plate
  useEffect(() => {
    let alive = true
    const draw = () => alive && drawPlate(ref.current, { type, region, text })
    draw()
    document.fonts?.load(PLATE_FONT_LOAD).then(draw, () => {})
    return () => {
      alive = false
    }
  }, [type, region, text])
  return <canvas ref={ref} className="plate-preview" width={PLATE_MM[0] * 1.25} height={PLATE_MM[1] * 1.25} />
}

function PlatePanel({ b, set }) {
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
  const plate = plateOf(b)
  const region = PLATE_REGIONS.find((r) => r.code === plate.region)
  const digits = plate.text.replace(/\D/g, '')
  const setText = (plateText) => set({ plateText, plate: true })

  return (
    <>
      <PlatePreview plate={plate} />
      <div className="chips">
        <button className={view === 'plate' ? 'active' : ''} onClick={() => setView('plate')}>Old nomer</button>
        <button className={view === 'plate_rear' ? 'active' : ''} onClick={() => setView('plate_rear')}>Orqa nomer</button>
      </div>
      <h4>Raqam</h4>
      <input
        className="field plate-input"
        value={formatPlate(plate.type, plate.text)}
        placeholder={PLATE_TYPES[plate.type].example.slice(3)}
        onChange={(e) => setText(fitPlate(plate.type, e.target.value))}
        spellCheck={false}
        autoComplete="off"
        aria-label="Davlat raqami"
      />
      <div className="chips">
        <button onClick={() => setText(randomPlate(plate.type))}>Tasodifiy</button>
        {PLATE_NUMBERS.map((n) => (
          <button key={n} className={digits === n ? 'active' : ''} onClick={() => setText(withDigits(plate.type, plate.text, n))}>
            {n}
          </button>
        ))}
      </div>
      <h4>Hudud — {region.name}</h4>
      <select className="field" value={plate.region} onChange={(e) => set({ plateRegion: e.target.value, plate: true })}>
        {PLATE_REGIONS.map((r) => (
          <option key={r.code} value={r.code}>
            {r.code} — {r.name}
          </option>
        ))}
      </select>
      <h4>Egasi</h4>
      <div className="choices two">
        {Object.entries(PLATE_TYPES).map(([id, t]) => (
          <Choice
            key={id}
            active={plate.type === id}
            label={t.label}
            desc={t.example}
            price={null}
            onClick={() => set({ plateType: id, plateText: convertPlate(plate.text, id), plate: true })}
          />
        ))}
      </div>
      <h4>Nomer</h4>
      <div className="choices two">
        <Choice active={b.plate} label="O'rnatilgan" price={null} onClick={() => set({ plate: true })} />
        <Choice active={!b.plate} label="Olib qo'yish" price={null} onClick={() => set({ plate: false })} />
      </div>
      <p className="hint">Faqat lotin harflari. «Faralar» yoqilsa, orqa nomer yoritiladi. Chiroyli raqam (777, 001...) ko'rinish reytingini oshiradi.</p>
    </>
  )
}

const PANELS = {
  paint: PaintPanel, rims: RimsPanel, bumper: BumperPanel, parts: PartsPanel, tint: TintPanel, stance: StancePanel,
  neon: NeonPanel, interior: InteriorPanel, engine: EnginePanel, tires: TiresPanel, plate: PlatePanel,
}

/* ───────────── Asosiy bloklar ───────────── */

function TopBar() {
  const openSelect = useStore((s) => s.openSelect)
  const car = useActiveCar()
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark">UZ</span>
        <div>
          <div className="brand-name">TUNING HOUSE</div>
          <div className="brand-sub">Mashinani sozlash</div>
        </div>
      </div>
      <button className="carsel" onClick={openSelect}>
        <b>{car.name}</b>
        <span className="tag">‹ Mashina tanlash</span>
      </button>
    </header>
  )
}

function Toolbar() {
  const s = useStore()
  const car = useActiveCar()
  const moods = Object.keys(MOODS)

  const share = async () => {
    const url = `${location.origin}${location.pathname}?mashina=${s.carId}#${encodeBuild(s.build)}`
    try {
      await navigator.clipboard.writeText(url)
      s.showToast("Havola nusxalandi — do'stingizga yuboring!")
    } catch {
      s.showToast('Havola manzil qatorida — uni nusxalang.')
    }
  }

  return (
    <div className="toolbar">
      <button className={s.autoRotate ? 'on' : ''} onClick={s.toggleAutoRotate}>Aylantirish</button>
      <button className={s.lights ? 'on' : ''} onClick={s.toggleLights}>Faralar</button>
      {car.doors && (
        <button className={Object.values(s.doors).some(Boolean) ? 'on' : ''} onClick={s.toggleDoors} title="Bitta eshikni ochish uchun uning ustiga bosing">
          Eshiklar
        </button>
      )}
      <button onClick={() => s.setMood(moods[(moods.indexOf(s.mood) + 1) % moods.length])}>
        Muhit: {MOODS[s.mood].label}
      </button>
      <button onClick={() => s.setPhoto(true)}>Foto</button>
      <button onClick={share}>Ulashish</button>
      <button onClick={() => { s.resetBuild(); s.showToast('Zavod holatiga qaytarildi') }}>Qaytarish</button>
    </div>
  )
}

function CategoryMenu() {
  const category = useStore((s) => s.category)
  const setCategory = useStore((s) => s.setCategory)
  const car = useActiveCar()
  const list = CATEGORIES.filter((c) => c.id !== 'parts' || slotsIn(car, 'parts').length)
  return (
    <nav className="menu">
      <div className="menu-title">SOZLASH</div>
      {list.map((c, i) => (
        <button
          key={c.id}
          className={'menu-item' + (category === c.id ? ' active' : '')}
          onClick={() => setCategory(category === c.id ? null : c.id)}
        >
          <span className="menu-num">{String(i + 1).padStart(2, '0')}</span>
          {c.label}
        </button>
      ))}
    </nav>
  )
}

function OptionsPanel() {
  const category = useStore((s) => s.category)
  const goHome = useStore((s) => s.goHome)
  const b = useStore((s) => s.build)
  const set = useStore((s) => s.setBuild)
  if (!category) return null
  const Panel = PANELS[category]
  return (
    <section className="options" key={category}>
      <div className="options-head">
        <h3>{CATEGORIES.find((c) => c.id === category).label}</h3>
        <button onClick={goHome} aria-label="Yopish">✕</button>
      </div>
      <Panel b={b} set={set} />
    </section>
  )
}

function StatBar({ label, base, value }) {
  const up = value >= base
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <div className="stat-track">
        <div className="stat-base" style={{ width: `${Math.min(base, value)}%` }} />
        <div
          className={up ? 'stat-up' : 'stat-down'}
          style={{ left: `${Math.min(base, value)}%`, width: `${Math.abs(value - base)}%` }}
        />
      </div>
      <span className="stat-val">{Math.round(value)}</span>
    </div>
  )
}

function StatsPanel() {
  const b = useStore((s) => s.build)
  const car = useActiveCar()
  const st = useMemo(() => computeStats(b, car), [b, car])
  const stars = styleStars(b, car)
  return (
    <section className="stats">
      <StatBar label="Tezlanish" base={car.stats.accel} value={st.accel} />
      <StatBar label="Maks. tezlik" base={car.stats.top} value={st.top} />
      <StatBar label="Boshqaruv" base={car.stats.handling} value={st.handling} />
      <div className="stat">
        <span className="stat-label">Ko'rinish</span>
        <div className="stars">
          {[1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={stars >= i ? 'star full' : stars >= i - 0.5 ? 'star half' : 'star'}>★</span>
          ))}
        </div>
      </div>
    </section>
  )
}

function PricePanel() {
  const b = useStore((s) => s.build)
  const showToast = useStore((s) => s.showToast)
  const car = useActiveCar()
  const { items, total } = useMemo(() => computePrice(b, car), [b, car])
  return (
    <section className="price">
      <div className="price-title">SMETA <small>(taxminiy)</small></div>
      <ul>
        {items.length === 0 && <li className="muted">Hali hech narsa tanlanmagan</li>}
        {items.map(([name, p]) => (
          <li key={name}>
            <span>{name}</span>
            <span>{formatSum(p)}</span>
          </li>
        ))}
      </ul>
      <div className="price-total">
        <span>JAMI</span>
        <b>{formatSum(total)} so'm</b>
      </div>
      <button
        className="cta"
        disabled={!total}
        onClick={() => showToast('Demo: bu yerga Telegram bot yoki ariza formasi ulanadi.')}
      >
        Buyurtma berish
      </button>
    </section>
  )
}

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
  const toast = useStore((s) => s.toast)
  const screen = useStore((s) => s.screen)
  const car = useActiveCar()

  // URL'ni build bilan sinxron saqlash (sahifa yangilansa ham saqlanib qoladi)
  useEffect(
    () =>
      useStore.subscribe((s, prev) => {
        if (s.build !== prev.build) history.replaceState(null, '', `#${encodeBuild(s.build)}`)
      }),
    [],
  )

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      const s = useStore.getState()
      if (s.photo) s.setPhoto(false)
      else if (s.category) s.goHome()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <Loader />
      {photo ? (
        <PhotoBar />
      ) : screen === 'select' ? (
        <div className="hud">
          <CarSelect />
          <div className="credits">{car.credit}</div>
        </div>
      ) : (
        <div className="hud">
          <TopBar />
          <Toolbar />
          <CategoryMenu />
          <OptionsPanel />
          <div className="bottom">
            <StatsPanel />
            <PricePanel />
          </div>
          <div className="credits">{car.credit}</div>
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </>
  )
}
