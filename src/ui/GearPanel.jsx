import { useMemo, useState } from 'react'
import { GEARS_PRICE, formatSum } from '../data'
import { bestGears, ceiling, gearLimits, gearSpeeds, packGears, pull, rules, scaleGears } from '../race/gears'
import { grip } from '../race/sim'
import { kindOf, specOf } from '../race/specs'
import { play } from '../sound'

// Kuchni uzatmalarga bo'lish: grafik, qoidalar va har bir uzatmaning tezligi.
// Hisoblarning o'zi — race/gears.js

const W = 452
const H = 216
const PAD = { l: 30, r: 10, t: 10, b: 24 }
const kN = (f) => (f / 1000).toFixed(1)

function Graph({ spec, used, active }) {
  const [at, setAt] = useState(null)
  const g = useMemo(() => {
    const speeds = gearSpeeds(spec)
    const xMax = Math.min(speeds.at(-1), speeds[used - 1] * 1.12)
    const lines = speeds.map((v, i) => {
      const pts = []
      for (let n = 0; n <= 48; n++) {
        const x = (Math.min(v, xMax) * n) / 48
        const f = pull(spec, i, Math.min(x, v * 0.9999))
        if (f !== null) pts.push([x, f])
      }
      return pts
    })
    const limit = grip(spec)
    const yMax = Math.max(limit, ...lines[0].map((p) => p[1])) * 1.1
    return { speeds, xMax, yMax, lines, limit }
  }, [spec, used])
  const X = (v) => PAD.l + (v / g.xMax) * (W - PAD.l - PAD.r)
  const Y = (f) => H - PAD.b - (f / g.yMax) * (H - PAD.t - PAD.b)
  const path = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('')

  const from = (ceiling(spec, 1) / g.yMax) // shu tezlikdan boshlab quvvat chizig'i grafikka sig'adi
  const top = Array.from({ length: 60 }, (_, n) => from + ((g.xMax - from) * n) / 59).map((v) => [v, ceiling(spec, v)])
  const xStep = g.xMax > 240 ? 60 : 40
  const yStep = g.yMax > 14000 ? 5000 : g.yMax > 7000 ? 3000 : 2000

  // kursor turgan tezlikda eng ko'p tortadigan uzatma
  let tip = null
  if (at !== null) {
    const all = g.speeds.map((_, i) => pull(spec, i, at) ?? 0)
    const f = Math.max(...all)
    if (f) tip = { i: all.indexOf(f), f, share: Math.min(1, f / ceiling(spec, at)) }
  }
  const move = (e) => {
    const b = e.currentTarget.getBoundingClientRect()
    const v = (((e.clientX - b.left) / b.width) * W - PAD.l) / (W - PAD.l - PAD.r)
    setAt(v >= 0 && v <= 1 ? v * g.xMax : null)
  }

  return (
    <div className="gr-plot">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Har bir uzatmaning tortish kuchi tezlikka qarab" onPointerMove={move} onPointerLeave={() => setAt(null)}>
        {Array.from({ length: Math.floor(g.yMax / yStep) + 1 }, (_, n) => n * yStep).map((f) => (
          <g key={f}><path className="grid" d={`M${PAD.l} ${Y(f)}H${W - PAD.r}`} /><text x={PAD.l - 6} y={Y(f) + 4} textAnchor="end">{f / 1000}</text></g>
        ))}
        {Array.from({ length: Math.floor(g.xMax / xStep) + 1 }, (_, n) => n * xStep).map((v) => <text key={v} x={X(v)} y={H - 7} textAnchor="middle">{v}</text>)}
        <path className="top" d={path(top)} />
        <path className="grip" d={`M${PAD.l} ${Y(g.limit)}H${W - PAD.r}`} />
        {g.lines.map((pts, i) => i < Math.max(used, active + 1) && <path key={i} className={'gear' + (i === active || i === tip?.i ? ' on' : '')} d={path(pts)} />)}
        {g.lines.map((pts, i) => {
          if (i >= Math.max(used, active + 1) || !pts.length) return null
          const p = pts.reduce((a, b) => (b[1] >= a[1] ? b : a))
          const v = i ? p[0] : g.speeds[0] * 0.5
          return <text key={i} className="no" x={X(v)} y={Y(pull(spec, i, v) ?? p[1]) - 6} textAnchor="middle">{i + 1}</text>
        })}
        {tip && <><path className="cross" d={`M${X(at)} ${PAD.t}V${H - PAD.b}`} /><circle cx={X(at)} cy={Y(tip.f)} r="4.5" /></>}
      </svg>
      {tip && (
        <div className="gr-tip" style={at > g.xMax * 0.55 ? { right: `${(1 - X(at) / W) * 100 + 3}%` } : { left: `${(X(at) / W) * 100 + 3}%` }}>
          <b>{Math.round(at)} km/soat</b>
          <span>{tip.i + 1}-uzatma: {kN(tip.f)} kN</span>
          <span>Kuchning {Math.round(tip.share * 100)}% i ishlayapti</span>
        </div>
      )}
      <div className="gr-legend">
        <span><i />Uzatmalar, kN</span>
        <span><i className="top" />Dvigatel chegarasi</span>
        <span><i className="grip" />Balon chegarasi</span>
      </div>
    </div>
  )
}

export function GearPanel({ carId, b, set }) {
  const [active, setActive] = useState(-1)
  const stock = specOf(carId)
  const spec = useMemo(() => specOf(carId, { power: b.power, gears: b.gears }), [carId, b.power, b.gears])
  const { list, used } = useMemo(() => rules(spec), [spec])
  const speeds = gearSpeeds(spec)
  const factory = spec.gears === stock.gears

  const save = (next) => set({ gears: packGears(carId, spec, next) })
  const one = (i, v) => save(speeds.map((x, j) => (j === i ? v : x)))
  const all = (by) => {
    const next = scaleGears(stock, speeds, by)
    play(next === speeds ? 'no' : 'option')
    if (next !== speeds) save(next)
  }

  return (
    <div className="tn-panel gr">
      <Graph spec={spec} used={used} active={active} />
      <ul className="gr-rules">
        {list.map((r, i) => <li key={i} className={r.ok ? 'ok' : 'bad'}><b aria-label={r.ok ? 'Joyida' : "To'g'rilash kerak"}>{r.ok ? '✓' : '!'}</b>{r.text}</li>)}
      </ul>
      <div className="gr-rows" onPointerLeave={() => setActive(-1)}>
        {speeds.map((v, i) => {
          const [lo, hi] = gearLimits(stock, speeds, i)
          return (
            <label key={i} className={i < used ? '' : 'idle'} onPointerEnter={() => setActive(i)} title={i < used ? undefined : '1000 metrda ishlatilmaydi'}>
              <b>{i + 1}</b>
              <input
                type="range" min={Math.ceil(lo)} max={Math.floor(hi)} step="1" value={Math.round(v)}
                aria-label={`${i + 1}-uzatma necha km/soatgacha`} onFocus={() => setActive(i)} onBlur={() => setActive(-1)}
                onChange={(e) => one(i, +e.target.value)}
              />
              <span>{Math.round(v)} km/soat</span>
              <small>{spec.gears[i].toFixed(2)}</small>
            </label>
          )
        })}
      </div>
      <div className="gr-foot">
        <div className="gr-buttons">
          <button className="main" onClick={() => { play('wrench'); save(bestGears(spec, stock)) }}>Avtomatik</button>
          <button onClick={() => all(1 / 1.04)} title="Hammasi qisqaradi: ko'proq tortadi">Qisqaroq</button>
          <button onClick={() => all(1.04)} title="Hammasi uzayadi: tezlik zaxirasi oshadi">Uzunroq</button>
          <button disabled={factory} onClick={() => { play('option'); set({ gears: '' }) }}>Zavod</button>
        </div>
        <p className="hint">
          {kindOf(carId) === 'hybrid'
            ? "Bu gibridda pog'onali quti yo'q: uzatmalar faqat o'yin uchun, smetaga kirmaydi."
            : factory ? 'Hozir zavod nisbatlari.' : `Maxsus shesternalar: +${formatSum(GEARS_PRICE)} so'm (taxminiy)`}
        </p>
      </div>
    </div>
  )
}
