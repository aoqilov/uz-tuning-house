import { useEffect, useRef } from 'react'
import { PLATE_NUMBERS, PLATE_REGIONS, PLATE_TYPES, formatSum } from '../data'
import { PLATE_FONT_LOAD, PLATE_MM, convertPlate, drawPlate, fitPlate, formatPlate, plateOf, randomPlate, withDigits } from '../plate'
import { useStore } from '../store'

function Choice({ active, onClick, label, desc, price }) {
  return (
    <button className={'choice' + (active ? ' active' : '')} onClick={onClick}>
      <span className="choice-label">{label}</span>
      {desc && <span className="choice-desc">{desc}</span>}
      {price !== null && <span className="choice-price">{price ? `+${formatSum(price)} so'm` : 'Bepul'}</span>}
    </button>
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

export function PlatePanel({ b, set }) {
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
