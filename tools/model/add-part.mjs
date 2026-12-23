// Detalni saytga qo'shish:
//   npm run part:add -- <fayl> --slot spoiler --id ducktail --label "Ducktail" --cars byd-song-plus,malibu
//   --cars hammasi     modeli bor hamma mashinaga (universal: yangi mashinaga ham moslanadi)
//   --price 3500000  --desc "..."  --rol paint|trim|original...   --olib "regex" (kerakmas node/materiallar)
//   --rot 0,90,0  --olcham 1.35 (m)  --scale 1  --qayta (borini almashtirish)
//   --manba URL  --muallif "..."  --litsenziya "CC BY 4.0"
// Yangi mashinaga moslash (GLB'ga tegmaydi):  npm run part:fit -- <id> --cars malibu
import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { args, at, autoFit, die, f3, getIO, json, measureCar, nums, open, optimize, roundFit, site, strip, validId } from './lib.mjs'

const a = args()
const refit = a._[0] === 'fit' && a._.shift()
const S = await site()
const ready = S.CARS.filter((c) => c.url)
const all = a.cars === 'hammasi'
const targets = () => {
  if (typeof a.cars !== 'string') die(`--cars kerak: ${ready.map((c) => c.id).join(', ')} yoki hammasi`)
  return all ? ready : a.cars.split(',').map((id) => ready.find((c) => c.id === id.trim()) ?? die(`mashina topilmadi yoki 3D modeli yo'q: ${id} (bor: ${ready.map((c) => c.id).join(', ')})`))
}
const opts = { rot: a.rot && nums(a.rot, 3), size: a.olcham && +a.olcham, scale: a.scale && +a.scale }

async function place(doc, slot, cars) {
  const out = {}
  // mashinalar bir-biriga bog'liq emas
  await Promise.all(cars.map(async (cfg) => {
    const { fit, notes } = autoFit(doc, slot, S.SLOTS[slot], await measureCar(cfg), opts)
    out[cfg.id] = { fit: roundFit(fit) }
    console.log(`  ${cfg.id}: pos ${f3(fit.pos)} rot ${f3(fit.rot)} scale ${fit.scale.toFixed(4)}${fit.mirror ? ' + ko\'zgu nusxa' : ''}${notes.map((n) => `\n    · ${n}`).join('')}`)
  }))
  return out
}
const save = (file, m) => writeFileSync(file, JSON.stringify(m, null, 2).replace(/\[[^[\]{}"]*\]/g, (s) => s.replace(/\s+/g, ' ').replace('[ ', '[').replace(' ]', ']')) + '\n')

if (refit) {
  const id = a._[0]
  const file = at('src/parts/list', `${id}.json`)
  if (!validId(id) || !existsSync(file)) die(`detal topilmadi: ${id}`)
  const m = json(file)
  const cars = targets()
  const busy = cars.filter((c) => m.cars[c.id])
  if (busy.length && !a.qayta && !all) die(`${busy.map((c) => c.id)} uchun joylashuv bor; qo'lda to'g'rilangani o'chmasin — almashtirish uchun --qayta`)
  const fresh = await place(await (await getIO()).read(at('public/parts', `${id}.glb`)), m.slot, a.qayta ? cars : cars.filter((c) => !m.cars[c.id]))
  for (const [car, v] of Object.entries(fresh)) m.cars[car] = { ...m.cars[car], ...v }
  if (all) m.universal = true
  save(file, m)
} else {
  const [src] = a._
  if (!src) die('fayl ko\'rsatilmagan')
  if (!validId(a.id)) die('--id kerak: kichik lotin harf, raqam va "-" (masalan, spoiler-ducktail)')
  if (!S.SLOTS[a.slot]) die(`--slot kerak: ${Object.keys(S.SLOTS).join(', ')}`)
  if (typeof a.label !== 'string') die('--label kerak (menyudagi nomi)')
  const rol = a.rol ?? (a.slot === 'rim' ? 'rim' : 'original')
  if (!S.ROLES[rol]) die(`--rol noto'g'ri: ${Object.keys(S.ROLES).join(', ')}`)
  const price = +(a.price ?? 0)
  if (!Number.isFinite(price)) die('--price son bo\'lsin')
  const file = at('src/parts/list', `${a.id}.json`)
  if (existsSync(file) && !a.qayta) die(`"${a.id}" bor. Almashtirish uchun --qayta`)
  const cars = targets()

  const doc = await open(src)
  const removed = strip(doc, a.olib)
  if (a.olib && !removed) die(`--olib "${a.olib}" hech narsaga mos kelmadi`)
  const extras = doc.getRoot().getAsset().extras ?? {}
  const glb = at('public/parts', `${a.id}.glb`)
  const { before, after } = await optimize(doc, glb, { maxTris: a.slot === 'rim' ? 40_000 : 100_000 })
  console.log(`${a.id}.glb: ${before} → ${after} uchburchak, ${(statSync(glb).size / 1024).toFixed(0)} KB`)
  console.log(`materiallar: ${doc.getRoot().listMaterials().map((m) => m.getName() || '(nomsiz)').join(', ')}`)

  // asl fayl saqlanadi — keyin boshqa sozlama bilan qayta ishlash uchun
  const dir = at('models/parts', a.id)
  mkdirSync(dir, { recursive: true })
  const keep = `${dir}/source${extname(src).toLowerCase()}`
  if (extname(src).toLowerCase() !== '.gltf' && !existsSync(keep)) copyFileSync(src, keep)

  console.log('Taxminiy joylashuv (suratga qarab to\'g\'rilanadi):')
  save(file, {
    slot: a.slot, label: a.label, desc: a.desc || undefined, price,
    universal: all || undefined,
    materials: { '*': rol },
    cars: await place(await (await getIO()).read(glb), a.slot, cars),
    source: { file: basename(src), author: a.muallif ?? extras.author, license: a.litsenziya ?? extras.license, url: a.manba ?? extras.source },
  })
  console.log(`\nYozildi: src/parts/list/${a.id}.json\nKeyingi: npm run model:shot -- --part ${a.id}`)
}
