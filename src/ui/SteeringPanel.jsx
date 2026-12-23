import { useEffect, useRef } from 'react'
import { SALON_COLORS, SALON_MATS, formatSum, matOf } from '../data'
import {
  DEFAULT_STEER, STEER_MARKERS, STEER_PADDLES, STEER_PRESETS, STEER_PRICE, STEER_RINGS, STEER_STITCHES, STEER_TOP_MATS, STEER_TRIMS, steerOpt,
} from '../steering'
import { surfaceThumb } from '../scene/surfaces'

// "Salon → Rul" bo'limi. Swatches va Choice — Hud.jsx dan (umumiy ko'rinish)

export function SteeringPresets({ b, set, Choice }) {
  // "Rul" tanlanganda panel shu yerga suriladi — tanlovlar pastda ko'rinmay qolmasin
  const head = useRef()
  useEffect(() => {
    head.current.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [])
  const active = (p) =>
    b.salon.steering === p.color && b.salonMat.steering === p.mat &&
    Object.keys(DEFAULT_STEER).every((k) => b.steer[k] === (p.set[k] ?? 'stock'))
  const apply = (p) =>
    set({ salon: { ...b.salon, steering: p.color }, salonMat: { ...b.salonMat, steering: p.mat }, steer: { ...DEFAULT_STEER, ...p.set } })
  return (
    <>
      <h4 ref={head}>Rul uslubi</h4>
      <div className="choices">
        {STEER_PRESETS.map((p) => (
          <Choice key={p.name} active={active(p)} label={p.name} desc={p.desc} price={null} onClick={() => apply(p)} />
        ))}
      </div>
    </>
  )
}

export function SteeringOptions({ b, set, car, Choice, Swatches }) {
  const s = b.steer
  const pick = (patch) => set({ steer: { ...s, ...patch } })
  const grip = b.salon.steering === 'stock' ? car.zoneStock.steering : b.salon.steering
  const piping = b.salon.piping === 'stock' ? car.zoneStock.piping : b.salon.piping
  const top = s.top === 'stock' ? grip : s.top
  const stitch = s.stitch === 'stock' ? piping : s.stitch
  const nameOf = (list, v, stock) => (v === 'stock' ? stock : list.find((c) => c.hex === v)?.name ?? 'Maxsus')
  const list = (map, key) => (
    <div className="choices">
      {Object.entries(map).map(([id, o]) => (
        <Choice key={id} active={steerOpt(map, s[key]) === o} label={o.label} price={o.price} onClick={() => pick({ [key]: id })} />
      ))}
    </div>
  )
  const mats = [['stock', matOf(b.salonMat, 'steering'), 'Bir xil'], ...STEER_TOP_MATS.map((id) => [id, id, SALON_MATS[id].label])]
  const topMat = STEER_TOP_MATS.includes(s.topMat) ? s.topMat : 'stock'

  return (
    <>
      <h4>Ustki qism — {nameOf(SALON_COLORS, s.top, 'Ushlagich rangida')}</h4>
      <Swatches items={[{ name: 'Ushlagich rangida', hex: 'stock', swatch: grip }, ...SALON_COLORS]} value={s.top} onPick={(v) => pick({ top: v })} custom />
      <div className="rim-models mats" style={{ marginTop: 8 }}>
        {mats.map(([id, look, label]) => (
          <button
            key={id}
            className={topMat === id ? 'active' : ''}
            title={id === 'stock' ? 'Ushlagich materiali bilan bir xil' : `${SALON_MATS[id].desc} · +${formatSum(STEER_PRICE.topMat)} so'm`}
            onClick={() => pick({ topMat: id })}
          >
            <img src={surfaceThumb(look, top, stitch)} alt="" />
            {label}
          </button>
        ))}
      </div>
      <h4>Tikuv — {nameOf(STEER_STITCHES, s.stitch, 'Salon tikuvi rangida')}</h4>
      <Swatches items={[{ name: 'Salon tikuvi rangida', hex: 'stock', swatch: piping }, ...STEER_STITCHES]} value={s.stitch} onPick={(v) => pick({ stitch: v })} custom />
      <h4>«Soat 12» belgisi — {nameOf(STEER_MARKERS, s.marker, "yo'q")}</h4>
      <Swatches items={[{ name: "Yo'q", hex: 'stock', swatch: top }, ...STEER_MARKERS]} value={s.marker} onPick={(v) => pick({ marker: v })} custom />
      <h4>Kegaylar</h4>
      {list(STEER_TRIMS, 'trim')}
      <h4>Emblema halqasi</h4>
      {list(STEER_RINGS, 'ring')}
      <h4>Uzatma lepestkalari</h4>
      {list(STEER_PADDLES, 'paddle')}
    </>
  )
}
