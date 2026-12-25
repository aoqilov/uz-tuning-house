import { CLASSES, classOf } from '../race/klass'

const COLOR = Object.fromEntries(CLASSES.map((c) => [c.id, c.color]))

/** Klass belgisi: harf, o'z rangida */
export const Klass = ({ id }) => <span className="klass" style={{ '--k': COLOR[id] }} title={`${id} klass`} aria-label={`${id} klass`}>{id}</span>

/** Mashinaning klassi; was — o'rnatilgan tuning: kiydirib ko'rilayotgani klassni o'zgartirsa, "C → B" bo'lib chiqadi */
export function CarKlass({ carId, build, was = build }) {
  const now = classOf(carId, build)
  const old = classOf(carId, was)
  return <span className="klasses">{old !== now && <><Klass id={old} />→</>}<Klass id={now} /></span>
}
