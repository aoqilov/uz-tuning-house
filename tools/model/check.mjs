// Hamma detallarni tekshirish:  npm run model:check
import { existsSync, readdirSync, statSync } from 'node:fs'
import * as THREE from 'three'
import { at, bbox, countTris, f3, fitMatrix, getIO, measureCar, site, triangles, validId } from './lib.mjs'

const S = await site()
const io = await getIO()
const errors = []
const warns = []
const ready = S.CARS.filter((c) => c.url)
const used = [...new Set(S.PARTS.flatMap((p) => Object.keys(p.cars ?? {})))]
const cars = Object.fromEntries(await Promise.all(ready.filter((c) => used.includes(c.id)).map(async (c) => [c.id, await measureCar(c)])))

await Promise.all(S.PARTS.map(async (p) => {
  const err = (t) => errors.push(`${p.id}: ${t}`)
  const warn = (t) => warns.push(`${p.id}: ${t}`)
  if (!validId(p.id)) err('fayl nomi: kichik lotin harf, raqam, "-"')
  if (!S.SLOTS[p.slot]) return err(`noma'lum slot "${p.slot}"`)
  if (!p.label) err('label yo\'q')
  if (!Number.isFinite(p.price)) err('price son emas')
  for (const [m, r] of Object.entries(p.materials ?? {})) if (!S.ROLES[r]) err(`materials.${m}: noma'lum rol "${r}"`)
  if (!Object.keys(p.cars ?? {}).length) err('cars bo\'sh — hech qaysi mashinada ko\'rinmaydi')
  if (p.universal) for (const c of ready) if (!p.cars[c.id]) warn(`universal, lekin ${c.id} ga moslanmagan → npm run part:fit -- ${p.id} --cars ${c.id}`)
  if (!p.source?.license) warn('litsenziya yozilmagan')
  const file = at('public', p.url)
  if (!existsSync(file)) return err(`fayl yo'q: public${p.url}`)
  const mb = statSync(file).size / 1e6
  if (mb > 3) warn(`og'ir: ${mb.toFixed(1)} MB (3 MB gacha)`)
  const doc = await io.read(file)
  const n = countTris(doc)
  if (n > 120_000) warn(`${n} uchburchak — ko'p`)
  const names = doc.getRoot().listMaterials().map((m) => m.getName())
  for (const m of Object.keys(p.materials ?? {})) if (m !== '*' && !names.includes(m)) err(`materials: GLB'da "${m}" yo'q (bor: ${names.join(', ')})`)
  for (const [id, place] of Object.entries(p.cars)) {
    const car = cars[id]
    if (!car) { err(`cars.${id}: bunday mashina yo'q yoki modeli yo'q`); continue }
    const b = bbox(triangles(doc, fitMatrix(place.fit)))
    if (p.slot === 'rim') {
      const s = b.getSize(new THREE.Vector3())
      const r = Math.max(s.y, s.z) / 2
      if (Math.abs(r / car.wheels.fl.rim - 1) > 0.08) warn(`${id}: disk radiusi ${r.toFixed(3)}, zavodniki ${car.wheels.fl.rim.toFixed(3)}`)
      continue
    }
    const zone = car.box.clone().expandByScalar(0.3)
    if (!zone.containsBox(b)) err(`${id}: detal mashinadan uzoqda — min ${f3(b.min)} max ${f3(b.max)}`)
    if (b.min.y < 0.05) warn(`${id}: yerga juda yaqin (${b.min.y.toFixed(3)} m)`)
  }
}))
for (const f of readdirSync(at('public/parts'))) if (f.endsWith('.glb') && !S.PARTS.some((p) => p.url === `/parts/${f}`)) warns.push(`public/parts/${f}: JSON'i yo'q (ishlatilmaydi)`)
for (const c of ready) if (!existsSync(at('public', c.url))) errors.push(`${c.id}: model yo'q: public${c.url}`)
for (const w of warns) console.log(`! ${w}`)
for (const e of errors) console.log(`✗ ${e}`)
console.log(`${S.PARTS.length} ta detal, ${ready.length} ta mashina: ${errors.length} xato, ${warns.length} ogohlantirish`)
process.exit(errors.length ? 1 : 0)
