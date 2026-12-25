// Poyga fizikasini tekshiradi: npm run race:check
//  1) zavod holatidagi tezlanish haqiqiy sinov raqamlariga mosmi (specs.js → real, farq 3% dan oshmasin)
//  2) har bir kuchaytirish va ularning hammasi birga mashinani haqiqatan tezlashtiradimi
//  3) avtomat quti: gaz yashil chiroqqacha bosib turilsa ham 1-uzatmada tezlashadi, raqib ham joyida almashtirmaydi
//  4) nam yo'l (yomg'irli karta): quruqdan sekin, gazni o'ynatgan bosib turgandan tez, raqiblar mahoratiga qarab tezlashadi
//  5) klasslar: zavod holatidagi mashinalar kelishilgan klassda, kuchaytirish klassni pasaytirmaydi
import { POWER, STOCK_POWER, powerIds, powerLabel } from '../src/race/power.js'
import { KNOWN, LEVELS, kindOf, specOf } from '../src/race/specs.js'
import { CLASSES, classOf, classTime } from '../src/race/klass.js'
import { bestGears, gearSpeeds, packGears, pull, readGears, rules } from '../src/race/gears.js'
import { DT, PERFECT, aiInput, aiPlan, autoShift, createRacer, grip, measure, rpmAt, step } from '../src/race/sim.js'

let bad = 0
const n = (v, d = 2) => (v == null ? '—' : v.toFixed(d))
// nitro bilan butun yo'lak: 60 km/soat dan bosiladi
function withNos(spec) {
  const r = createRacer(spec)
  r.rpm = (spec.launch[0] + spec.launch[1]) / 2
  for (let t = 0; r.finish === null; t += DT) step(r, { gas: true, shift: r.rpm >= ((PERFECT[0] + PERFECT[1]) / 2) * spec.redline, nos: r.v > 60 / 3.6 }, t)
  return r.finish
}
// shu tezlikka necha soniyada yetadi (a'lo haydalganda, 4 km yo'lakda: 1000 m da yetib bo'lmaydigan tezliklar ham bor)
function reach(spec, kmh) {
  const r = createRacer(spec, 4000)
  r.rpm = (spec.launch[0] + spec.launch[1]) / 2
  let t = 0
  for (; r.v * 3.6 < kmh && t < 90; t += DT) step(r, { gas: true, shift: r.rpm >= ((PERFECT[0] + PERFECT[1]) / 2) * spec.redline, nos: false }, t)
  return t
}
for (const id of KNOWN) {
  const spec = specOf(id)
  const m = measure(spec)
  console.log(`\n${id} (${spec.kind}, ${spec.hp} o.k.): 0–100 ${n(m.t100)} s, 402 m ${n(m.t402)} s, 1000 m ${n(m.t1000)} s, marrada ${n(m.trap, 0)} km/soat`)
  if (!spec.real) (bad++, console.log("  XATO: real raqamlari yo'q"))
  const { speeds = [], ...times } = spec.real ?? {}
  for (const [k, want, got] of [...Object.entries(times).map(([k, v]) => [k, v, m[k]]), ...speeds.map(([v, t]) => [`0–${n(v, 0)} km/soat`, t, reach(spec, v)])]) {
    const d = (got / want - 1) * 100
    const ok = Math.abs(d) <= 3
    if (!ok) bad++
    console.log(`  ${ok ? 'mos ' : 'XATO'} ${k}: hisobda ${n(got)}, haqiqiy ${n(want)} (${d > 0 ? '+' : ''}${n(d, 1)}%)`)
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

/* ── Avtomat quti ── */
console.log('\nAvtomat quti (gaz yashil chiroqqacha bosib turilgan)')
for (const id of KNOWN)
  for (const st of ['stock', 's2'])
    for (const wet of [false, true]) {
      const spec = specOf(id, { power: Object.fromEntries(Object.keys(POWER).map((p) => [p, st])) })
      // 2-uzatmaga o'tish payti g'ildirak aylanishi (shataksirash bilan) qizil chiziqning qancha qismi: rejadagidan (want) past bo'lmasin
      const drive = (input, want) => {
        const r = createRacer(spec, undefined, wet)
        let first = null
        for (let t = -3.6; r.finish === null && t < 120; t += DT) {
          const wheel = (rpmAt(spec, r.gear, r.v) * (1 + 0.45 * r.skid)) / spec.redline
          const was = r.gear
          step(r, input(r, t), t)
          if (first === null && r.gear > was) first = wheel
        }
        return { first, want, finish: r.finish, early: spec.gears.length > 1 && !(first > want - 0.03) }
      }
      const auto = drive((r) => ({ gas: true, shift: autoShift(r) }), 0.9)
      // raqib: har bir mahorat, omadining chekkalari bilan
      const rivals = Object.values(LEVELS).flatMap((level) => [0, 0.5, 1].map((luck) => {
        const plan = aiPlan(spec, level, () => luck)
        return drive((r, t) => aiInput(plan, r, t), plan.shift[0])
      }))
      const wrong = []
      if (auto.finish === null) wrong.push('marraga yetmadi')
      if (auto.early) wrong.push(`avtomat 1-uzatmadan erta chiqdi (${n(auto.first * 100, 0)}%)`)
      for (const r of rivals.filter((r) => r.early)) wrong.push(`raqib 1-uzatmadan erta chiqdi (${n(r.first * 100, 0)}%, rejada ${n(r.want * 100, 0)}%)`)
      bad += wrong.length
      console.log(`  ${`${id} ${st}${wet ? ' nam' : ''}`.padEnd(22)} 1000 m ${n(auto.finish)} s${auto.first === null ? '' : `, 2-uzatmaga qizil chiziqning ${n(auto.first * 100, 0)}% ida o'tadi`}${wrong.length ? `  XATO: ${wrong.join('; ')}` : ''}`)
    }

/* ── Nam yo'l ── */
function onWet(spec, gas) {
  const r = createRacer(spec, undefined, true)
  r.rpm = (spec.launch[0] + spec.launch[1]) / 2
  for (let t = 0; r.finish === null && t < 120; t += DT) step(r, { gas: gas(r, t), shift: r.rpm >= ((PERFECT[0] + PERFECT[1]) / 2) * spec.redline, nos: false }, t)
  return r
}
// odam: shataksirashni 0,2 s kechikib sezadi, gazni 0,15 s ga qo'yib yuboradi, keyin kamida 0,25 s bosib turadi
const human = () => {
  const seen = []
  let [off, free] = [-1, 0]
  return (r, t) => {
    seen.push(r.skid)
    if (t < off) return false
    if (seen[Math.max(0, seen.length - Math.round(0.2 / DT))] <= 0.45 || t <= free) return true
    off = t + 0.15
    free = off + 0.25
    return false
  }
}
console.log("\nNam yo'l (yomg'irli karta)")
for (const id of KNOWN)
  for (const st of ['stock', 's2']) {
    const spec = specOf(id, { power: Object.fromEntries(Object.keys(POWER).map((p) => [p, st])) })
    const [dry, held, again, soft] = [measure(spec), onWet(spec, () => true), onWet(spec, () => true), onWet(spec, human())]
    // raqiblar: o'rtacha omad bilan, har bir mahoratda
    const rivals = Object.values(LEVELS).map((level) => {
      const [r, plan] = [createRacer(spec, undefined, true), aiPlan(spec, level, () => 0.5)]
      for (let t = -3; r.finish === null && t < 120; t += DT) step(r, aiInput(plan, r, t), t)
      return r.finish
    })
    const wrong = []
    if (!(held.t100 > dry.t100 && soft.t100 > dry.t100)) wrong.push("quruqdan sekin bo'lishi kerak")
    if (!(soft.finish < held.finish && soft.t100 < held.t100)) wrong.push("gazni o'ynatish foyda bermadi")
    if (held.finish !== again.finish) wrong.push('bir xil boshqaruvda natija har xil')
    if (!(rivals[0] > rivals[1] && rivals[1] > rivals[2])) wrong.push('mahoratli raqib tezroq emas')
    bad += wrong.length
    console.log(`  ${`${id} ${st}`.padEnd(16)} 0–100: quruq ${n(dry.t100)}, bosib turib ${n(held.t100)}, gazni o'ynatib ${n(soft.t100)} s · 1000 m: ${n(held.finish)} → ${n(soft.finish)} s · raqiblar ${rivals.map((v) => n(v)).join(' / ')}${wrong.length ? `  XATO: ${wrong.join('; ')}` : ''}`)
  }

/* ── Klasslar ── */
// Foydalanuvchi bilan kelishilgan (2026-12-25). Yangi mashina qo'shilganda shu yerga ham yoziladi
const AGREED = { matiz: 'D', spark: 'D', 'nexia-2': 'D', 'byd-song-plus': 'C', malibu: 'C', 'kia-k5': 'C', 'leapmotor-c10': 'C', 'skyline-r34': 'B', 'rx7-fd': 'B', 'supra-a80': 'B', 'zeekr-001': 'B', ferrari: 'A' }
console.log('\nKlasslar (1000 m vaqti bo\'yicha)')
const rank = (id) => CLASSES.findIndex((c) => c.id === id)
for (const id of KNOWN) {
  const [stock, full] = ['stock', 's2'].map((st) => ({ power: Object.fromEntries(Object.keys(POWER).map((p) => [p, st])) }))
  const [a, b] = [classOf(id, stock), classOf(id, full)]
  const wrong = []
  if (a !== AGREED[id]) wrong.push(`kelishilgani ${AGREED[id] ?? 'yozilmagan'}`)
  if (rank(b) < rank(a)) wrong.push('kuchaytirilganda klassi pasaydi')
  // uzatmalarni ataylab yomon sozlab, klassni pasaytirib bo'lmasin
  if (specOf(id).gears.length > 1) {
    const slow = { ...stock, gears: packGears(id, specOf(id), gearSpeeds(specOf(id)).map((v) => v * 1.6)) }
    if (!(measure(specOf(id, slow)).t1000 > classTime(id, stock) + 0.3)) wrong.push('sinov uzatmasi sekinlashtirmadi')
    if (classOf(id, slow) !== a || classTime(id, slow) > classTime(id, stock)) wrong.push("yomon uzatma klassni o'zgartirdi")
  }
  bad += wrong.length
  console.log(`  ${id.padEnd(16)} ${a} (${n(classTime(id, stock), 1)} s) → ${b} (${n(classTime(id, full), 1)} s)${wrong.length ? `  XATO: ${wrong.join('; ')}` : ''}`)
}

console.log(bad ? `\n${bad} ta xato` : "\nHammasi mos: 0 xato")
process.exit(bad ? 1 : 0)
