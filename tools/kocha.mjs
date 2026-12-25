// Haqiqiy ko'chadan poyga trassasi rejasi: OpenStreetMap → src/race/karimov.json (npm run kocha)
//   --fayl map.json   internetdan olmasdan, saqlangan OSM faylidan
// Ma'lumot © OpenStreetMap mualliflari, ODbL. Poyga ishlaganda tarmoqqa chiqilmaydi: faqat shu JSON o'qiladi.
//
// Trassa o'qi — Islom Karimov ko'chasining janubiy (sharqqa boradigan) qatnov qismi. O'yinda oldinga −Z, o'ngga (janubga) +X.
import { readFileSync, writeFileSync } from 'node:fs'

const LAT = 41.311663, LON = 69.243304 // Yandex havolasidagi nuqta
const A = [-187, 9], B = [1258, -61] // o'qning ikki uchi, shu nuqtadan metrda (sharq, shimol)
const START = 12 // A dan start chizig'igacha: 1000 m marra Olmazor chorrahasi oldida
const SHIFT = [-4, 3] // poyga yo'li haqiqiysidan kengroq (4 ta 4.6 m li polosa): binolar chapda va o'ngda shuncha suriladi
const BOX = [69.2392, 41.3090, 69.2634, 41.3142]

const i = process.argv.indexOf('--fayl')
const osm = i > 0
  ? JSON.parse(readFileSync(process.argv[i + 1], 'utf8'))
  : await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${BOX}`, { headers: { 'User-Agent': 'street-plan/1.0' }, signal: AbortSignal.timeout(50_000) }).then((r) => {
      if (!r.ok) throw new Error(`OSM javob bermadi: ${r.status}`)
      return r.json()
    })

const len = Math.hypot(B[0] - A[0], B[1] - A[1])
const [ux, uy] = [(B[0] - A[0]) / len, (B[1] - A[1]) / len]
const nodes = new Map(), ways = new Map()
for (const e of osm.elements) {
  if (e.type === 'node') {
    const px = (e.lon - LON) * 83600 - A[0], py = (e.lat - LAT) * 111200 - A[1]
    nodes.set(e.id, [px * uy - py * ux, -(px * ux + py * uy) + START]) // [x, z]
  } else if (e.type === 'way') ways.set(e.id, e)
}
const ring = (w) => w.nodes.map((n) => nodes.get(n)).filter(Boolean).slice(0, -1)

const GLASS = /bank|finance|nest one|hilton|business/i
const STONE = /hokimli|universitet|vazirli|konservator|akademiya|teleradio|театр|teatr|congress|корпус|boshqarma/i
const list = []
const add = (t, poly) => {
  if (poly.length < 3) return
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1])
  const mid = (Math.min(...xs) + Math.max(...xs)) / 2
  const near = Math.min(...xs.map(Math.abs))
  const area = Math.abs(poly.reduce((s, p, k) => { const q = poly[(k + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0)) / 2
  const name = t.name ?? ''
  const floors = parseFloat(t['building:levels'])
  const kind = /xalqlar/i.test(name) ? 'saroy' : /nest one$/i.test(name) ? 'nest' : GLASS.test(name) ? 'glass' : STONE.test(name) ? 'stone' : floors >= 7 ? 'flat' : 'low'
  const h = parseFloat(t.height) || (floors ? floors * 3.3 + 1 : { saroy: 27, stone: 18, glass: 40, nest: 14 }[kind] ?? 8)
  // yo'ldan ko'rinmaydigan mayda va uzoqdagi binolar kerak emas
  if (area < 60 || (near > 130 && h < 28) || (near > 75 && h < 10)) return
  list.push({ kind, h: +h.toFixed(1), ...(name && { name }), p: poly.map(([x, z]) => [+(x + SHIFT[mid < 0 ? 0 : 1]).toFixed(1), +z.toFixed(1)]) })
}
for (const w of ways.values()) if (w.tags?.building) add(w.tags, ring(w))
for (const r of osm.elements)
  if (r.type === 'relation' && r.tags?.building)
    for (const m of r.members) if (m.role === 'outer' && ways.has(m.ref) && !ways.get(m.ref).tags?.building) add(r.tags, ring(ways.get(m.ref)))

list.sort((a, b) => b.p[0][1] - a.p[0][1])
const rows = list.map((b) => '  ' + JSON.stringify(b)).join(',\n')
writeFileSync(new URL('../src/race/karimov.json', import.meta.url), `{"manba":"© OpenStreetMap contributors, ODbL","binolar":[\n${rows}\n]}\n`)
console.log(`${list.length} ta bino yozildi: src/race/karimov.json`)
for (const b of list) if (b.name || b.h > 40) {
  const xs = b.p.map((p) => p[0]), zs = b.p.map((p) => p[1])
  console.log(`  ${b.kind.padEnd(6)} ${String(b.h).padStart(5)} m  x ${Math.min(...xs)}…${Math.max(...xs)}  z ${Math.max(...zs)}…${Math.min(...zs)}  ${b.name ?? ''}`)
}
