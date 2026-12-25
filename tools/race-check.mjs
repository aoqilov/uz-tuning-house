// Poyga fizikasini tekshiradi: npm run race:check
//  1) zavod holatidagi tezlanish haqiqiy sinov raqamlariga mosmi (specs.js → real, farq 3% dan oshmasin)
//  2) har bir kuchaytirish va ularning hammasi birga mashinani haqiqatan tezlashtiradimi
import { POWER, STOCK_POWER, powerIds, powerLabel } from '../src/race/power.js'
import { KNOWN, kindOf, specOf } from '../src/race/specs.js'
import { bestGears, gearSpeeds, packGears, pull, readGears, rules } from '../src/race/gears.js'
import { DT, PERFECT, createRacer, grip, measure, step } from '../src/race/sim.js'

let bad = 0
const n = (v, d = 2) => (v == null ? '—' : v.toFixed(d))
// nitro bilan butun yo'lak: 60 km/soat dan bosiladi
function withNos(spec) {
  const r = createRacer(spec)
  r.rpm = (spec.launch[0] + spec.launch[1]) / 2
  for (let t = 0; r.finish === null; t += DT) step(r, { gas: true, shift: r.rpm >= ((PERFECT[0] + PERFECT[1]) / 2) * spec.redline, nos: r.v > 60 / 3.6 }, t)
  return r.finish
}
for (const id of KNOWN) {
  const spec = specOf(id)
  const m = measure(spec)
  console.log(`\n${id} (${spec.kind}, ${spec.hp} o.k.): 0–100 ${n(m.t100)} s, 402 m ${n(m.t402)} s, 1000 m ${n(m.t1000)} s, marrada ${n(m.trap, 0)} km/soat`)
  if (!spec.real) (bad++, console.log("  XATO: real raqamlari yo'q"))
  for (const [k, want] of Object.entries(spec.real ?? {})) {
    const d = (m[k] / want - 1) * 100
    const ok = Math.abs(d) <= 3
    if (!ok) bad++
    console.log(`  ${ok ? 'mos ' : 'XATO'} ${k}: hisobda ${n(m[k])}, haqiqiy ${n(want)} (${d > 0 ? '+' : ''}${n(d, 1)}%)`)
  }
  const kind = kindOf(id)
  const base = withNos(spec)
  // balon foydasi kuch oshganda bilinadi: u boshqa qismlar 1-bosqichda turgan mashinada tekshiriladi
  const s1 = Object.fromEntries(Object.keys(POWER).map((p) => [p, 's1']))
  // torti zavod balonining ilashishidan kichik mashinada balonning foydasi bo'lmasligi to'g'ri (do'konda izoh chiqadi)
  const calm = specOf(id, { power: { ...s1, tires: 'stock' } })
  const idle = Math.max(...Array.from({ length: 40 }, (_, i) => pull(calm, 0, i * 2) ?? 0)) < grip(calm)
  for (const part of powerIds(kind)) {
    const rest = part === 'tires' ? { ...s1, tires: 'stock' } : STOCK_POWER
    const from = withNos(specOf(id, { power: rest }))
    let was = from
    const out = ['s1', 's2'].map((st) => {
      const sp = specOf(id, { power: { ...rest, [part]: st } })
      const t = withNos(sp)
      const x = measure(sp).t100
      if (x > measure(specOf(id, { power: rest })).t100 * 1.005) (bad++, console.log(`  XATO: ${powerLabel(part, kind)} ${st} 0–100 ni yomonlashtirdi (${n(x)})`))
      if (part === 'tires' && idle ? t > was : t >= was) (bad++, console.log(`  XATO: ${powerLabel(part, kind)} ${st} tezlashtirmadi (${n(was, 3)} → ${n(t, 3)})`))
      was = t
      return `${sp.hp} o.k. 0–100 ${n(x)} · 1000 m ${n(t - from)} s`
    })
    console.log(`  ${powerLabel(part, kind).padEnd(20)} ${out.join('  |  ')}${part === 'tires' && idle ? "  (torti ilashishdan kichik: foydasi yo'q)" : ''}`)
  }
  for (const st of ['s1', 's2']) {
    const sp = specOf(id, { power: Object.fromEntries(Object.keys(POWER).map((p) => [p, st])) })
    const x = measure(sp)
    console.log(`  Hammasi ${st}: ${sp.hp} o.k., 0–100 ${n(x.t100)} s, 1000 m ${n(x.t1000)} s (nitro bilan ${n(withNos(sp))}; zavod ${n(m.t1000)} / ${n(base)}), marrada ${n(x.trap, 0)} km/soat`)
  }
  // avtomatik taqsimot: qoidalarga mos, zavoddan sekin emas, saqlab-o'qilganda o'zgarmaydi
  if (spec.gears.length > 1)
    for (const st of ['stock', 's1', 's2']) {
      const power = Object.fromEntries(Object.keys(POWER).map((p) => [p, st]))
      const sp = specOf(id, { power })
      const gears = packGears(id, spec, bestGears(sp, spec))
      const own = specOf(id, { power, gears })
      const [a, b] = [measure(sp), measure(own)]
      const wrong = rules(own).list.filter((r) => !r.ok).map((r) => r.text)
      if (!readGears(id, spec, gears)) wrong.push("saqlangan nisbatlar o'qilmadi")
      if (b.t1000 >= a.t1000) wrong.push('zavoddan sekin')
      if (wrong.length) (bad++, console.log(`  XATO: uzatmalar ${st}: ${wrong.join('; ')}`))
      console.log(`  Uzatmalar ${st.padEnd(5)} ${gearSpeeds(own).map((v) => n(v, 0)).join(' ')} km/soat: 0–100 ${n(a.t100)} → ${n(b.t100)} s, 1000 m ${n(a.t1000)} → ${n(b.t1000)} s`)
    }
}
console.log(bad ? `\n${bad} ta xato` : "\nHammasi mos: 0 xato")
process.exit(bad ? 1 : 0)
