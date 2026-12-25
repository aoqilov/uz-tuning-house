// Haqiqiy ko'chadan poyga trassasi rejasi: OpenStreetMap → src/race/bunyodkor.json (npm run bunyodkor)
//   --fayl map.json   internetdan olmasdan, saqlangan Overpass javobidan
// Ma'lumot © OpenStreetMap mualliflari, ODbL. Poyga ishlaganda tarmoqqa chiqilmaydi: faqat shu JSON o'qiladi.
//
// Trassa o'qi — Bunyodkor shoh ko'chasining shimoli-sharqqa (markazga) boradigan qatnov qismi. O'yinda oldinga −Z, o'ngga +X.
// Yer tekis emas: start oldidan Cho'ponota ko'prigiga ko'tarilish boshlanadi, u wet.js da (level).
import { readFileSync, writeFileSync } from 'node:fs'

const A = [69.2083, 41.2783], B = [69.2296, 41.2976] // o'qning ikki uchi (uzunlik, kenglik)
const START = 150 // A dan start chizig'igacha, m: stadion startdan keyin o'ngda qoladi
const SHIFT = [-7, 6] // poyga yo'li haqiqiysidan kengroq: chap va o'ng tomon shuncha suriladi
const BOX = '41.2765,69.2045,41.2965,69.2305'

const i = process.argv.indexOf('--fayl')
const osm = i > 0
  ? JSON.parse(readFileSync(process.argv[i + 1], 'utf8'))
  : await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST', headers: { 'User-Agent': 'street-plan/1.0' }, signal: AbortSignal.timeout(50_000),
      body: new URLSearchParams({ data: `[out:json][timeout:40];(way["building"](${BOX});relation["building"](${BOX}););out body geom;` }),
    }).then((r) => {
      if (!r.ok) throw new Error(`OSM javob bermadi: ${r.status}`)
      return r.json()
    })

const KX = Math.cos((41.288 * Math.PI) / 180) * 111320, KY = 111200
const d = [(B[0] - A[0]) * KX, (B[1] - A[1]) * KY]
const L = Math.hypot(...d), [ux, uy] = [d[0] / L, d[1] / L]
const at = ({ lon, lat }) => {
  const [x, y] = [(lon - A[0]) * KX, (lat - A[1]) * KY]
  return [x * uy - y * ux, START - (x * ux + y * uy)] // [x, z]
}

const WHITE = /Госсан|УБДД|хокимият|soliq/ // oq sovet binolari: tik qirrali
const list = []
let stadium = null
const add = (t, geometry) => {
  let p = geometry.map(at)
  if (Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 0.1) p = p.slice(0, -1)
  if (p.length < 3) return
  const xs = p.map((q) => q[0]), zs = p.map((q) => q[1])
  const mid = (Math.min(...xs) + Math.max(...xs)) / 2
  p = p.map(([x, z]) => [+(x + SHIFT[mid < 0 ? 0 : 1]).toFixed(1), +z.toFixed(1)])
  if (t.building === 'stadium') return void (stadium = p)
  const near = Math.min(...xs.map(Math.abs))
  const area = Math.abs(p.reduce((s, [x, z], k) => { const q = p[(k + 1) % p.length]; return s + x * q[1] - q[0] * z }, 0)) / 2
  const floors = parseFloat(t['building:levels'])
  const h = parseFloat(t.height) || (floors ? floors * 3.1 + 1.4 : area > 900 ? 10 : 4.5)
  // yo'ldan ko'rinmaydigan mayda va uzoqdagi binolar kerak emas
  if (area < 45 || Math.max(...zs) > 420 && near > 200 || Math.min(...zs) > 330 || Math.max(...zs) < -1950) return
  if (!WHITE.test(t.name ?? '') && ((near > 170 && h < 24) || (near > 95 && h < 14))) return
  const kind = WHITE.test(t.name ?? '') ? 'white' : /school|kindergarten|hospital/.test(t.building) ? 'stone' : h > 24 ? 'panel' : h > 11 ? 'flat' : 'shop'
  list.push({ kind, h: +h.toFixed(1), p })
}
for (const e of osm.elements) {
  if (!e.tags?.building) continue
  if (e.geometry) add(e.tags, e.geometry)
  else for (const m of e.members ?? []) if (m.role === 'outer' && m.geometry) add(e.tags, m.geometry)
}
list.sort((a, b) => b.p[0][1] - a.p[0][1])
const rows = list.map((b) => '  ' + JSON.stringify(b)).join(',\n')
writeFileSync(new URL('../src/race/bunyodkor.json', import.meta.url), `{"manba":"© OpenStreetMap contributors, ODbL","stadion":${JSON.stringify(stadium)},"binolar":[\n${rows}\n]}\n`)
const by = {}
for (const b of list) by[b.kind] = (by[b.kind] ?? 0) + 1
console.log(`${list.length} ta bino (${Object.entries(by).map((e) => e.join(' ')).join(', ')}), stadion ${stadium.length} nuqta: src/race/bunyodkor.json`)
