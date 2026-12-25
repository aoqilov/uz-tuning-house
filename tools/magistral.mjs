// Haqiqiy magistraldan poyga trassasi rejasi: OpenStreetMap → src/race/yangi.json (npm run magistral)
//   --fayl a.json b.json   internetdan olmasdan, saqlangan OSM fayllaridan
// Ma'lumot © OpenStreetMap mualliflari, ODbL. Poyga ishlaganda tarmoqqa chiqilmaydi: faqat shu JSON o'qiladi.
//
// Yangi O'zbekiston ko'chasi, g'arbga (markazga) boradigan qatnov qismi. Haqiqiy yo'l tunnel oldida chapga buriladi, drag trassasi esa
// to'g'ri. Shuning uchun har bir bino "yo'l bo'ylab necha metr, yo'ldan necha metr chetda" qilib o'lchanadi va to'g'ri o'qqa ko'chiriladi
// (o'zi buzilmaydi: faqat suriladi va buriladi). O'yinda oldinga −Z, o'ngga (shimolga, park tomonga) +X.
import { readFileSync, writeFileSync } from 'node:fs'

const A = [69.45267, 41.3195], B = [69.43735, 41.32494] // to'g'ri bo'lakning ikki uchi
const START = 870 // A dan start chizig'igacha, m: parkning sharqiy burchagi
const CUT = [1500, 2060, 400] // monument va tunnel orasidagi bo'lak shuncha metrga qisqartiriladi: ikkalasi ham 1000 m ichiga sig'sin
const SHIFT = [-9, 5] // poyga yo'li haqiqiysidan kengroq: chapdagi va o'ngdagi binolar shuncha suriladi
const BOXES = [[69.414, 41.3185, 69.436, 41.33], [69.436, 41.3155, 69.458, 41.33]]

const i = process.argv.indexOf('--fayl')
const parts = i > 0
  ? process.argv.slice(i + 1).map((f) => JSON.parse(readFileSync(f, 'utf8')))
  : await Promise.all(BOXES.map((b) => fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${b}`, { headers: { 'User-Agent': 'street-plan/1.0' }, signal: AbortSignal.timeout(50_000) }).then((r) => {
      if (!r.ok) throw new Error(`OSM javob bermadi: ${r.status}`)
      return r.json()
    })))

const [kx, ky] = [111200 * Math.cos((41.323 * Math.PI) / 180), 111200]
const L = Math.hypot((B[0] - A[0]) * kx, (B[1] - A[1]) * ky)
const [ux, uy] = [((B[0] - A[0]) * kx) / L, ((B[1] - A[1]) * ky) / L]
const at = ({ lon, lat }) => { const [px, py] = [(lon - A[0]) * kx, (lat - A[1]) * ky]; return [px * uy - py * ux, px * ux + py * uy] } // [o'ngga, oldinga]
const nodes = new Map(), ways = new Map(), rels = new Map()
for (const { elements } of parts) for (const e of elements) (e.type === 'node' ? nodes : e.type === 'way' ? ways : rels).set(e.id, e.type === 'node' ? { ...e, q: at(e) } : e)
const line = (w) => w.nodes.map((n) => nodes.get(n)?.q).filter(Boolean)
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

// yo'l o'qi: bir tomonlama trunk bo'laklari ketma-ket ulanadi
const trunk = [...ways.values()].filter((w) => w.tags?.highway === 'trunk' && w.nodes.every((n) => nodes.has(n)))
let way = trunk.filter((w) => { const p = line(w); return p.at(-1)[1] > p[0][1] && p.some((q) => Math.abs(q[0]) < 4 && q[1] > 0 && q[1] < 900) }).sort((a, b) => line(a)[0][1] - line(b)[0][1])[0]
const ids = [...way.nodes]
while ((way = trunk.find((w) => w.nodes[0] === ids.at(-1)))) ids.push(...way.nodes.slice(1))
const axis = ids.map((n) => nodes.get(n).q)
const run = [0]
for (let k = 1; k < axis.length; k++) run.push(run[k - 1] + dist(axis[k - 1], axis[k]))
const near = (p) => {
  let best = null
  for (let k = 1; k < axis.length; k++) {
    const [a, b] = [axis[k - 1], axis[k]]
    const l = run[k] - run[k - 1] || 1e-9
    const d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
    const t = Math.max(0, Math.min(l, (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]))
    const off = dist(p, [a[0] + d[0] * t, a[1] + d[1] * t])
    if (!best || off < best.off) best = { off, s: run[k - 1] + t, x: Math.sign((p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0]) * off, turn: Math.atan2(d[0], d[1]) }
  }
  return best
}
const S0 = near([0, 0]).s
const zOf = (s) => -(s - START - CUT[2] * Math.max(0, Math.min(1, (s - CUT[0]) / (CUT[1] - CUT[0]))))

// ko'pburchakni to'g'ri o'qqa qo'yish; keyin eng tor to'rtburchagi [markaz x, z, bo'yi, eni, burchak]
const place = (poly) => {
  const c = [0, 1].map((k) => poly.reduce((s, p) => s + p[k], 0) / poly.length)
  const { x, s, turn } = near(c)
  const [cs, sn] = [Math.cos(turn), Math.sin(turn)]
  const X = x + SHIFT[x < 0 ? 0 : 1], Z = zOf(s - S0)
  return poly.map((p) => { const [dx, dy] = [p[0] - c[0], p[1] - c[1]]; return [X + dx * cs - dy * sn, Z - (dx * sn + dy * cs)] })
}
const frame = (p) => {
  let best = null
  for (let a = -90; a < 90; a++) {
    const [c, s] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]
    const u = p.map(([x, z]) => x * c + z * s), v = p.map(([x, z]) => z * c - x * s)
    const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)]
    const [w, d] = [u1 - u0, v1 - v0]
    if (w >= d - 1e-6 && (!best || w * d < best.area)) best = { area: w * d, o: [((u0 + u1) / 2) * c - ((v0 + v1) / 2) * s, ((u0 + u1) / 2) * s + ((v0 + v1) / 2) * c, w, d, a] }
  }
  return best.o.map((n) => +n.toFixed(1))
}

const KIND = [ // [tur, shart(teglar, nomi)]
  ['stadion', (t, n) => /olimpiya stadioni/i.test(n) && t.building], ['velotrek', (t) => t.sport === 'cycling' && t.building],
  ['monument', (t, n) => t.historic === 'monument' && /mustaqillik/i.test(n)], ['olov', (t, n) => /olimpiya olovi/i.test(n)],
  ['expo', (t, n) => /asian expo/i.test(n)], ['amfiteatr', (t, n) => /amfiteatr|амфитеатр/i.test(n)],
  ['kutubxona', (t, n) => /kutubxona/i.test(n)], ['universitet', (t, n) => t.building === 'university' || /yotoqxona|sport binosi/i.test(n)],
  ['maydon', (t) => t.leisure === 'pitch' && !['running', 'skateboard'].includes(t.sport)],
  ['saroy', (t) => t.building && ['18', '10', '9'].includes(t.height)], ['bino', (t) => t.building],
]
const thin = (p) => {
  const [a, b] = [p[0], p.at(-1)]
  const l = dist(a, b)
  const off = p.map((q) => (l < 0.01 ? dist(a, q) : Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / l))
  const k = off.indexOf(Math.max(...off))
  return off[k] < 1 || p.length < 3 ? [a, b] : [...thin(p.slice(0, k + 1)), ...thin(p.slice(k)).slice(1)]
}

const list = []
const add = (t, poly) => {
  const kind = KIND.find(([, f]) => f(t, t.name ?? ''))?.[0]
  if (!kind || !poly.length) return
  if (poly.length === 1) { const [[x, z]] = place(poly); return list.push({ kind, h: parseFloat(t.height) || 0, o: [+x.toFixed(1), +z.toFixed(1)] }) }
  const p = place(poly)
  const o = frame(p)
  const [x, z, w, d] = o
  const h = parseFloat(t.height) || (parseFloat(t['building:levels']) || 2) * 3.6
  if (z > 160 || z < -1750 || Math.abs(x) > 620 || w * d < (kind === 'maydon' ? 3000 : kind === 'bino' ? 700 : 60)) return
  if (/amfiteatr/.test(kind) || (kind === 'bino' && h < 8 && w * d < 1600)) return // daraxtlar ortida qoladi, yo'ldan ko'rinmaydi
  if ((kind === 'bino' || kind === 'universitet') && Math.min(...p.map((q) => Math.abs(q[0]))) < 30) return // yo'l ustida qolib ketmasin
  const slim = thin([...p, p[0]]).slice(0, -1) // to'g'ri chiziqdagi ortiqcha nuqtalar tashlanadi
  list.push({ kind, h: +h.toFixed(1), ...(t.name && { name: t.name }), o, ...(/bino|universitet|kutubxona|expo/.test(kind) && { p: slim.map((q) => q.map((n) => +n.toFixed(1))) }) })
}
const ring = (w) => line(w).slice(0, -1)
for (const n of nodes.values()) if (n.tags) add(n.tags, [n.q])
for (const w of ways.values()) if (w.tags) add(w.tags, ring(w))
for (const r of rels.values()) if (r.tags?.building) for (const m of r.members) if (m.role === 'outer' && ways.has(m.ref) && !ways.get(m.ref).tags?.building) add(r.tags, ring(ways.get(m.ref)))

// tunnel: yopiq qismi
const t = trunk.find((w) => w.tags.tunnel && ids.includes(w.nodes[0]) && ids.includes(w.nodes.at(-1)))
const tunnel = [line(t)[0], line(t).at(-1)].map((q) => +zOf(near(q).s - S0).toFixed(1))

list.sort((a, b) => b.o[1] - a.o[1])
writeFileSync(new URL('../src/race/yangi.json', import.meta.url), `{"manba":"© OpenStreetMap contributors, ODbL","tunnel":${JSON.stringify(tunnel)},"joylar":[\n${list.map((b) => '  ' + JSON.stringify(b)).join(',\n')}\n]}\n`)
console.log(`${list.length} ta joy yozildi: src/race/yangi.json; tunnel z ${tunnel.join(' … ')}`)
for (const b of list) console.log(`  ${b.kind.padEnd(12)} ${String(b.h).padStart(5)} m  ${b.o.join('  ')}  ${b.p?.length ?? ''} ${b.name ?? ''}`)
