// Usta paketi: detalni yasaydigan usta uchun chizma, 1:1 andoza va STL (dev server ishlab tursin):
//   npm run usta -- byd-old-street [--car byd-song-plus]
// Natija: usta/<detal>/ — chizma.pdf, andoza-a4.pdf, andoza-katta.pdf, stl/*.stl (mm)
// Chizma saytdagi 3D modeldan olinadi, zavod o'lchami EMAS: usta haqiqiy mashinada tekshirib tasdiqlaydi.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as THREE from 'three'
import { TMP, args, at, die, open, site } from './model/lib.mjs'

const a = args()
const S = await site()
const part = S.PARTS.find((p) => p.id === a._[0]) ?? die(`detal topilmadi: ${a._[0]}`)
const carId = a.car ?? Object.keys(part.cars)[0]
const car = S.CARS.find((c) => c.id === carId && c.url) ?? die(`mashina topilmadi: ${carId}`)
if (!part.cars[carId]) die(`${part.id} detali ${carId} ga tushmaydi`)
if (Object.keys(part.cars[carId].fit ?? {}).length) die("bu detal mashinaga surib/kattalashtirib moslangan — vosita hozircha faqat o'z joyida yasalgan detallarni oladi")
const base = a.url ?? 'http://localhost:5173'
await fetch(base).catch(() => die(`${base} ochilmadi — avval npm run dev`))
const OUT = at('usta', part.id)
rmSync(join(OUT, 'stl'), { recursive: true, force: true }) // eski nomdagi fayllar qolmasin
mkdirSync(join(OUT, 'stl'), { recursive: true })
const carName = `${car.brand} ${car.model}`
const today = new Date().toISOString().slice(0, 10)

// ── 1. Geometriya: mm, bog'langan bo'laklarga ajratiladi ─────────────────────────────────
const doc = await open(at('public/parts', `${part.id}.glb`))
const solids = []
for (const node of doc.getRoot().listNodes())
  for (const prim of node.getMesh()?.listPrimitives() ?? []) {
    const M = new THREE.Matrix4().fromArray(node.getWorldMatrix())
    const P = prim.getAttribute('POSITION')
    const I = prim.getIndices()?.getArray() ?? [...Array(P.getCount()).keys()]
    const keys = new Map(), verts = [], id = []
    for (let i = 0; i < P.getCount(); i++) {
      const v = new THREE.Vector3(...P.getElement(i, [])).applyMatrix4(M).multiplyScalar(1000)
      const k = `${Math.round(v.x * 20)},${Math.round(v.y * 20)},${Math.round(v.z * 20)}`
      if (!keys.has(k)) keys.set(k, verts.push(v) - 1)
      id.push(keys.get(k))
    }
    const par = verts.map((_, i) => i)
    const find = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x }
    const tris = []
    for (let i = 0; i < I.length; i += 3) {
      const t = [id[I[i]], id[I[i + 1]], id[I[i + 2]]]
      if (new Set(t).size < 3) continue
      tris.push(t)
      par[find(t[0])] = find(t[1])
      par[find(t[1])] = find(t[2])
    }
    const by = Map.groupBy(tris, (t) => find(t[0]))
    for (const list of by.values()) solids.push(solid(list.map((t) => t.map((i) => verts[i])), prim.getMaterial()?.getName() ?? ''))
  }

function solid(tris, mat) {
  const box = new THREE.Box3().setFromPoints(tris.flat())
  let vol = 0
  const edges = new Map()
  for (const t of tris) {
    vol += t[0].dot(new THREE.Vector3().crossVectors(t[1], t[2])) / 6
    for (let j = 0; j < 3; j++) {
      const k = [t[j], t[(j + 1) % 3]].map((v) => v.toArray().map((n) => Math.round(n * 20)).join()).sort().join('|')
      edges.set(k, (edges.get(k) ?? 0) + 1)
    }
  }
  return { tris, mat, box, size: box.getSize(new THREE.Vector3()), c: box.getCenter(new THREE.Vector3()), vol: Math.abs(vol), closed: [...edges.values()].every((n) => n === 2) }
}

// Qalinlik: yuzalardan ichkariga nur (eng katta yuzalar bo'yicha mediana)
function thickness(s) {
  const T = s.tris.map((t) => new THREE.Triangle(...t)).map((t) => ({ t, area: t.getArea(), n: t.getNormal(new THREE.Vector3()), m: t.getMidpoint(new THREE.Vector3()) })).filter((x) => x.area > 1e-3)
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), out = []
  const step = Math.max(1, Math.floor(T.length / 260))
  for (let i = 0; i < T.length; i += step) {
    ray.direction.copy(T[i].n).negate()
    ray.origin.copy(T[i].m).addScaledVector(ray.direction, 0.02)
    let d = Infinity
    for (const { t } of T) if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) d = Math.min(d, hit.distanceTo(T[i].m))
    if (d < Infinity) out.push([d, T[i].area])
  }
  out.sort((x, y) => x[0] - y[0])
  let half = out.reduce((n, x) => n + x[1], 0) / 2
  return out.find((x) => (half -= x[1]) <= 0)?.[0] ?? 0
}

// Bir xil (yoki ko'zgudagi) bo'laklar bitta qatorga yig'iladi
solids.sort((x, y) => y.vol - x.vol)
const groups = []
for (const s of solids) {
  const near = (p, q, tol) => Math.abs(p - q) <= tol
  const same = groups.find((g) => {
    const f = g.items[0]
    return f.mat === s.mat && near(f.vol, s.vol, f.vol * 0.12) && near(f.size.y, s.size.y, 4) && near(Math.hypot(f.size.x, f.size.z), Math.hypot(s.size.x, s.size.z), 9) && f.size.length() < 600
  })
  if (same) same.items.push(s)
  else groups.push({ items: [s] })
}
groups.forEach((g, i) => {
  const s = (g.main = g.items.find((x) => x.c.x < 0) ?? g.items[0])
  g.n = i + 1
  const raw = thickness(s)
  g.t = Math.round(raw * 2) / 2
  g.wide = s.size.x > 600 && Math.abs(s.c.x) < 5 // chapdan o'ngga yaxlit
  const flat = projArea(s, [2, 0])
  g.wall = s.size.y > g.t * 2.5 && flat / g.t > s.size.y // tik devor: ustdan qaraganda ingichka
  g.len = g.wall ? flat / raw : 0
  g.pair = !g.wide && g.items.length === 2 && g.items[0].c.x * g.items[1].c.x < 0
  g.name = g.wide ? (g.wall ? 'Orqa devor' : 'Tekis plastina') : g.pair ? "Yon qanotcha (chap va o'ng, ko'zgu)" : g.wall ? 'Tik plastina' : 'Kichik plastina'
  if (g.items.length > 2) g.name = 'Tik ustuncha'
  else if (!g.wide && g.items.length === 1 && Math.abs(s.c.x) < 5) g.name = "O'rta ustuncha"
})
const plates = groups.filter((g) => g.wide && !g.wall).sort((x, y) => y.main.c.y - x.main.c.y)
if (plates.length === 2) [plates[0].name, plates[1].name] = ['Ustki plastina', 'Pastki plastina']

function projArea(s) {
  // ustdan ko'rinish yuzasi (mm²)
  let A = 0
  for (const [p, q, r] of s.tris) {
    const c = (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x)
    if (c > 0) A += c / 2
  }
  return A
}

const all = solid(solids.flatMap((s) => s.tris), '')
const W = all.size.x, D = all.size.z, H = all.size.y
const front = all.box.min.z // eng oldingi nuqta

// ── 2. STL (binar, mm; Z yuqoriga — printer va CNC dasturlari uchun) ────────────────────
function stl(file, tris) {
  const b = Buffer.alloc(84 + tris.length * 50)
  b.write(`${part.id} mm - TAXMINIY, usta tekshirsin`, 0, 'ascii')
  b.writeUInt32LE(tris.length, 80)
  const conv = (v) => [v.x, -v.z + front, v.y - all.box.min.y] // x, old→−y… , z tepaga
  tris.forEach((t, i) => {
    const n = new THREE.Triangle(...t).getNormal(new THREE.Vector3())
    let o = 84 + i * 50
    for (const v of [[n.x, -n.z, n.y], ...t.map(conv)]) for (const k of v) o = b.writeFloatLE(k, o)
  })
  writeFileSync(join(OUT, 'stl', file), b)
}
const slug = (s) => s.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')
stl('0-hammasi.stl', all.tris)
for (const g of groups) {
  g.files = g.pair ? [['chap', g.items.find((s) => s.c.x < 0)], ["ong", g.items.find((s) => s.c.x > 0)]] : [['', g.main]]
  g.files = g.files.map(([side, s]) => {
    const f = `${g.n}-${slug(g.name.split(' (')[0])}${side && '-' + side}.stl`
    stl(f, s.tris)
    return f
  })
}

// ── 3. Chizma: ko'rinmas chiziqlarni olib tashlab, qirralarni proyeksiyalash ─────────────
// Qarash: u — varaqda o'ngga, v — yuqoriga, w — tomoshabin tomonga
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const VIEWS = {
  front: [V(-1, 0, 0), V(0, 1, 0), V(0, 0, -1)],
  top: [V(-1, 0, 0), V(0, 0, 1), V(0, 1, 0)], // oldi varaqning pastida
  side: [V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)], // chap tomon, oldi chapda
}
{
  const w = V(-0.55, 0.62, -0.75).normalize()
  const u = V(0, 1, 0).cross(w).normalize()
  VIEWS.iso = [u, w.clone().cross(u), w]
}

function edgesOf(tris) {
  const E = new Map()
  const key = (v) => `${Math.round(v.x * 20)},${Math.round(v.y * 20)},${Math.round(v.z * 20)}`
  for (const t of tris) {
    const n = new THREE.Triangle(...t).getNormal(new THREE.Vector3())
    for (let j = 0; j < 3; j++) {
      const [p, q] = [t[j], t[(j + 1) % 3]]
      const k = [key(p), key(q)].sort().join('|')
      if (!E.has(k)) E.set(k, { p, q, n: [] })
      E.get(k).n.push(n)
    }
  }
  return [...E.values()]
}

function project(tris, [u, v, w], res = 1) {
  const pt = (p) => [p.dot(u), p.dot(v), p.dot(w)]
  const T = tris.map((t) => t.map(pt))
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const t of T) for (const [x, y] of t) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]
  const pad = 3
  const nx = Math.ceil((x1 - x0) / res) + pad * 2, ny = Math.ceil((y1 - y0) / res) + pad * 2
  const Z = new Float32Array(nx * ny).fill(-Infinity)
  const px = (x) => (x - x0) / res + pad, py = (y) => (y - y0) / res + pad
  for (const [A, B, C] of T) {
    const [ax, ay, bx, by, cx, cy] = [px(A[0]), py(A[1]), px(B[0]), py(B[1]), px(C[0]), py(C[1])]
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if (Math.abs(d) < 1e-9) continue
    for (let j = Math.max(0, Math.floor(Math.min(ay, by, cy))); j <= Math.min(ny - 1, Math.ceil(Math.max(ay, by, cy))); j++)
      for (let i = Math.max(0, Math.floor(Math.min(ax, bx, cx))); i <= Math.min(nx - 1, Math.ceil(Math.max(ax, bx, cx))); i++) {
        const l = ((by - cy) * (i - cx) + (cx - bx) * (j - cy)) / d
        const m = ((cy - ay) * (i - cx) + (ax - cx) * (j - cy)) / d
        if (l < -1e-6 || m < -1e-6 || l + m > 1 + 1e-6) continue
        const z = l * A[2] + m * B[2] + (1 - l - m) * C[2]
        if (z > Z[j * nx + i]) Z[j * nx + i] = z
      }
  }
  const get = (i, j) => (i < 0 || j < 0 || i >= nx || j >= ny ? -Infinity : Z[j * nx + i])
  const lines = [] // { a, b, out } — out: tashqi kontur
  for (const { p, q, n } of edgesOf(tris)) {
    const f = n.map((k) => k.dot(w))
    const sil = n.length !== 2 || f[0] * f[1] <= 0
    if (!sil && n[0].dot(n[1]) > 0.82) continue // 35° dan keskin qirralar
    const [A, B] = [pt(p), pt(q)]
    const len = Math.hypot(B[0] - A[0], B[1] - A[1])
    if (len < 0.02) continue
    const k = Math.max(1, Math.ceil(len / (res * 2)))
    const [ox, oy] = [(-(B[1] - A[1]) / len) * 2.2, ((B[0] - A[0]) / len) * 2.2]
    let run = null
    for (let i = 0; i < k; i++) {
      const m = (i + 0.5) / k
      const [x, y, z] = [0, 1, 2].map((c) => A[c] + (B[c] - A[c]) * m)
      const [ix, iy] = [Math.round(px(x)), Math.round(py(y))]
      let near = Infinity
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) near = Math.min(near, get(ix + dx, iy + dy))
      const see = z > near - 1.2
      const out = sil && [1, -1].some((g) => get(Math.round(px(x) + g * ox), Math.round(py(y) + g * oy)) === -Infinity)
      const at = (t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]
      if (see && run && run.out === out) run.b = at((i + 1) / k)
      else {
        if (run) lines.push(run)
        run = see ? { a: at(i / k), b: at((i + 1) / k), out } : null
      }
    }
    if (run) lines.push(run)
  }
  return { lines, x0, y0, x1, y1 }
}

// Kesim: x = const tekisligi → (oldidan orqaga masofa, balandlik) kesmalari
function cut(tris, x) {
  const seg = []
  for (const t of tris) {
    const pts = []
    for (let j = 0; j < 3; j++) {
      const [p, q] = [t[j], t[(j + 1) % 3]]
      if ((p.x - x) * (q.x - x) < 0) pts.push(p.clone().lerp(q, (x - p.x) / (q.x - p.x)))
    }
    if (pts.length === 2) seg.push(pts.map((p) => [p.z - front, p.y]))
  }
  return seg
}
// Kesmalardan yopiq konturlar (shtrixlash uchun)
function loops(seg) {
  const k = ([x, y]) => `${Math.round(x * 20)},${Math.round(y * 20)}`
  const m = new Map()
  seg.forEach((s, i) => s.forEach((p) => m.set(k(p), [...(m.get(k(p)) ?? []), i])))
  const used = new Set(), out = []
  seg.forEach((s, i) => {
    if (used.has(i)) return
    const path = [...s]
    used.add(i)
    for (;;) {
      const e = path.at(-1)
      const j = (m.get(k(e)) ?? []).find((n) => !used.has(n))
      if (j === undefined) break
      used.add(j)
      path.push(k(seg[j][0]) === k(e) ? seg[j][1] : seg[j][0])
    }
    if (path.length > 3) out.push(path)
  })
  return out
}

// ── 4. Brauzer: suratlar, modeldagi bamper o'lchovi, PDF ─────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const dir = mkdtempSync(join(TMP, 'usta-'))
const chrome = spawn(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--use-angle=d3d11', '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' })
try {
  const portFile = join(dir, 'DevToolsActivePort')
  for (let i = 0; i < 80 && !existsSync(portFile); i++) await sleep(250)
  await sleep(300)
  const port = readFileSync(portFile, 'utf8').split('\n')[0]
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page')
  const ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let n = 0
  const wait = new Map()
  ws.onmessage = (e) => { const d = JSON.parse(e.data); if (d.id) wait.get(d.id)?.(d) }
  const send = (method, params = {}) => new Promise((r, no) => (wait.set(++n, (d) => (d.error ? no(new Error(d.error.message)) : r(d.result))), ws.send(JSON.stringify({ id: n, method, params }))))
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description)
    return r.result.value
  }
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 800, deviceScaleFactor: 1, mobile: false })

  const visit = async (withPart) => {
    const build = { ...S.DEFAULT_BUILD, parts: { ...S.DEFAULT_BUILD.parts, ...(withPart && { [part.slot]: part.id }) }, partTrim: { ...S.DEFAULT_BUILD.partTrim, [part.slot]: 'black' }, paint: '#f4f5f7' }
    await send('Page.navigate', { url: 'about:blank' })
    await send('Page.navigate', { url: `${base}/?mashina=${carId}&kamera=home&muhit=underground#${encodeURIComponent(btoa(JSON.stringify(build)))}` })
    const need = withPart ? `(()=>{let k=false;__three.get().scene.traverse(o=>o.name==='part_${part.id}'&&(k=true));return k})()` : 'true'
    let ok = 0
    for (let i = 0; i < 150 && ok < 4; i++) { await sleep(300); ok = (await ev(`!!window.__three&&!document.querySelector('.loader,.loader-mini')&&${need}`).catch(() => false)) ? ok + 1 : 0 }
    if (ok < 4) throw new Error('sayt yuklanmadi')
    await ev(`document.head.insertAdjacentHTML('beforeend','<style>.hud{display:none!important}</style>')`)
  }
  const isFront = all.c.z < 0
  const sg = isFront ? -1 : 1
  await visit(true)
  const shots = []
  for (const [p, t] of [[[-2.5, 0.75, 4.9 * sg], [0, 0.55, 1.4 * sg]], [[-1.7, 0.32, 3.9 * sg], [-0.45, 0.36, 1.9 * sg]]]) {
    await ev(`(()=>{const s=__three.get(),c=s.controls;c.dispatchEvent({type:'start'});c.minDistance=.01;c.target.set(${t});s.camera.position.set(${p});c.update()})()`)
    await sleep(1800)
    shots.push(`data:image/png;base64,${(await send('Page.captureScreenshot', { format: 'png' })).data}`)
  }
  // Bamper (detalsiz, modeldan): oldidan nur. Balandlik — detal ustidan biroz yuqorida
  await visit(false)
  const X = [0, 100, 200, 300, 400, 500, 600, 700, 800].filter((x) => x < W / 2 - 60)
  const CUTS = [0, 400, 700].filter((x) => x < W / 2 - 60)
  const levelY = Math.round(Math.max(all.box.min.y + 60, plates[0] ? plates[0].main.box.max.y + 12 : 0) / 5) * 5
  const ask = [...X.map((x) => [x, levelY]), ...CUTS.flatMap((x) => Array.from({ length: 40 }, (_, i) => [x, all.box.min.y - 10 + i * 8]))]
  const hits = await ev(`(()=>{const s=__three.get(),r=s.raycaster,L=[];s.scene.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||!o.visible)return;o.geometry.boundingBox||o.geometry.computeBoundingBox();const b=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);if(b.max.y>.15&&b.max.x-b.min.x<2.4&&b.max.z-b.min.z<5.2)L.push(o)});
    const O=s.camera.position.clone(),D=O.clone().set(0,0,${-sg});r.near=0;r.far=9;return ${JSON.stringify(ask)}.map(([x,y])=>{r.set(O.clone().set(-x/1000,y/1000,${sg * 3.4}),D.clone());const h=r.intersectObjects(L,false)[0];return h?[h.point.z*1000,h.object.name]:null})})()`)
  const prof = X.map((x, i) => hits[i]?.[0] ?? null)
  const bumper = CUTS.map((_, k) => Array.from({ length: 40 }, (_, i) => [hits[X.length + k * 40 + i]?.[0], all.box.min.y - 10 + i * 8]).filter(([z, y]) => z != null && Math.abs(z - front) < D && y > 200))

  // ── varaqlar ──
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const r0 = (v) => Math.round(v)
  const path = (lines, f) => lines.map(({ a: p, b: q }) => { const [x, y] = f(p), [X2, Y2] = f(q); return `M${x.toFixed(2)} ${y.toFixed(2)}L${X2.toFixed(2)} ${Y2.toFixed(2)}` }).join('')
  // proyeksiyani (cx, cy) markazga k masshtabda chizadi
  const draw = (pr, cx, cy, k, bold = 0.35) => {
    const f = ([x, y]) => [cx + (x - (pr.x0 + pr.x1) / 2) * k, cy - (y - (pr.y0 + pr.y1) / 2) * k]
    return `<path d="${path(pr.lines.filter((l) => !l.out), f)}" stroke-width="0.13"/><path d="${path(pr.lines.filter((l) => l.out), f)}" stroke-width="${bold}"/>`
  }
  const txt = (x, y, s, o = '') => `<text x="${x}" y="${y}" ${o}>${esc(s)}</text>`
  const dimH = (x1, x2, y, label, from = y) => `<g class="dim"><path d="M${x1} ${from}V${y + 1.5 * Math.sign(y - from || 1)}M${x2} ${from}V${y + 1.5 * Math.sign(y - from || 1)}M${x1} ${y}H${x2}" marker-start="none"/><path class="ar" d="M${x1} ${y}l2.4 -.8v1.6zM${x2} ${y}l-2.4 -.8v1.6z"/>${txt((x1 + x2) / 2, y - 1, label, 'text-anchor="middle"')}</g>`
  const dimV = (y1, y2, x, label, from = x) => `<g class="dim"><path d="M${from} ${y1}H${x + 1.5 * Math.sign(x - from || 1)}M${from} ${y2}H${x + 1.5 * Math.sign(x - from || 1)}M${x} ${y1}V${y2}"/>${Math.abs(y2 - y1) > 6 ? `<path class="ar" d="M${x} ${y1}l-.8 2.4h1.6zM${x} ${y2}l-.8 -2.4h1.6z"/>` : ''}<text transform="translate(${x + (x > from ? 3.6 : -1.2)} ${(y1 + y2) / 2}) rotate(-90)" text-anchor="middle">${esc(label)}</text></g>`
  const WARN = "TAXMINIY CHIZMA. Saytdagi 3D modeldan olingan, zavod o'lchami emas. Kesish yoki quyishdan oldin usta haqiqiy mashinada tekshirib, 5-varaqni imzolashi shart."
  const css = `*{box-sizing:border-box;margin:0}body{font:3.6mm/1.4 Arial,sans-serif;color:#111;-webkit-print-color-adjust:exact}svg{display:block}svg *{vector-effect:none}path{fill:none;stroke:#111;stroke-linecap:round}text{font:3.4px Arial;fill:#111}.dim path{stroke:#1550a8;stroke-width:.13}.dim .ar{fill:#1550a8;stroke:none}.dim text{fill:#1550a8;font-size:3.3px}`
  const A3 = [420, 297], pages = 5
  const sheet = (no, title, body, scale = '') => `<section><div class="body">${body}</div><footer><div><b>${esc(part.label)}</b><br>${esc(carName)}</div><div><b>${esc(title)}</b><br>${scale || "O'lchamlar millimetrda (mm)"}</div><div class="w">${WARN}</div><div>Detal: ${part.id}<br>${today}</div><div class="no">${no}/${pages}</div></footer></section>`

  const P = { front: project(all.tris, VIEWS.front), top: project(all.tris, VIEWS.top), side: project(all.tris, VIEWS.side), iso: project(all.tris, VIEWS.iso) }

  // 2-varaq: umumiy ko'rinishlar
  const k2 = 1 / 5
  const [w2, d2, h2] = [W * k2, D * k2, H * k2]
  const cx = 200, yF = 42, yT = 42 + 26 + d2 / 2 + 20
  const yTop = yT - d2 / 2, yBot = yT + d2 / 2 // tepa ko'rinishda oldi pastda (orqa detalda aksincha)
  const nose = (z) => yBot - (z - front) * k2
  const st = prof.map((z, i) => ({ x: X[i], z }))
  let s2 = txt(cx, 14, "OLDIDAN KO'RINISH", 'text-anchor="middle" font-weight="700"') + draw(P.front, cx, yF, k2) +
    dimH(cx - w2 / 2, cx + w2 / 2, yF - h2 / 2 - 8, r0(W), yF - h2 / 2) + dimV(yF - h2 / 2, yF + h2 / 2, cx + w2 / 2 + 5, r0(H), cx + w2 / 2) +
    txt(cx, yTop - 5, `USTDAN KO'RINISH (mashina ${isFront ? 'oldi pastda' : 'orqasi tepada'})`, 'text-anchor="middle" font-weight="700"') + draw(P.top, cx, yT, k2) +
    dimV(yTop, yBot, cx + w2 / 2 + 5, r0(D), cx + w2 / 2) +
    `<path d="M${cx} ${yF - 14}V${yBot + 8}" stroke-dasharray="6 1.5 1 1.5" stroke-width=".13"/>`
  CUTS.forEach((x, i) => { const q = cx - x * -k2; const L = 'ABC'[i]; s2 += `<path d="M${q} ${yBot + 2}v6M${q} ${yTop - 1}v-3" stroke-width=".5"/>${txt(q + 1.2, yBot + 7.5, L)}`; if (x) s2 += dimH(cx, q, yBot + 9 + i * 6, x, yBot + 2) })
  const ys = yBot + 48
  s2 += txt(20 + d2 / 2, ys - h2 / 2 - 12, "CHAPDAN KO'RINISH (oldi chapda)", 'text-anchor="middle" font-weight="700"') + draw(P.side, 24 + d2 / 2, ys, k2) + dimH(24, 24 + d2, ys + h2 / 2 + 8, r0(D), ys + h2 / 2) + dimV(ys - h2 / 2, ys + h2 / 2, 24 + d2 + 6, r0(H), 24 + d2)
  const ki = Math.min(200 / (P.iso.x1 - P.iso.x0), 42 / (P.iso.y1 - P.iso.y0))
  s2 += txt(270, ys - 20, "UMUMIY KO'RINISH (masshtabsiz)", 'text-anchor="middle" font-weight="700"') + draw(P.iso, 270, ys + 7, ki, 0.25)

  // 3-varaq: kesimlar va kontur jadvali
  const k3 = 1 / 2
  let s3 = ''
  CUTS.forEach((x, i) => {
    const segs = groups.map((g) => ({ g, l: g.items.flatMap((s) => loops(cut(s.tris, -x - 0.01))) }))
    const pts = segs.flatMap((s) => s.l.flat())
    if (!pts.length) return
    const zs = pts.map((p) => p[0]), hs = pts.map((p) => p[1])
    const [z0, z1, y0, y1] = [Math.min(...zs), Math.max(...zs), Math.min(...hs), Math.max(...hs)]
    const ox = 22 + i * 128, oy = 78 // y0 shu chiziqda
    const f = ([z, y]) => [ox + (z - z0) * k3, oy - (y - y0) * k3]
    s3 += txt(ox, 16, `${'ABC'[i]}–${'ABC'[i]} KESIM: markazdan ${x} mm`, 'font-weight="700"')
    const b = bumper[i].map(([z, y]) => [z - front, y]).filter(([z, y]) => z - z0 < 190 && y < y0 + 105)
    if (b.length > 1) s3 += `<path d="M${b.map((p) => f(p).map((v) => v.toFixed(2)).join(' ')).join('L')}" style="stroke:#c22" stroke-width=".3" stroke-dasharray="2 1.2"/>`
    for (const { g, l } of segs) for (const c of l) {
      s3 += `<path d="M${c.map((p) => f(p).map((v) => v.toFixed(2)).join(' ')).join('L')}Z" style="fill:${g.main.mat === 'black' ? '#777' : '#cfd6de'}" stroke-width=".25"/>`
    }
    s3 += dimH(ox, f([z1, 0])[0], oy + 9, r0(z1 - z0), oy) + dimV(f([0, y1])[1], oy, ox - 5, r0(y1 - y0), ox)
    s3 += txt(ox, oy + 17, `yerdan pastki nuqtagacha: ${r0(y0)} mm`)
  })
  // chetki kontur: har 50 mm da oldingi chetning chuqurligi
  const lip = (tris, x) => { const p = cut(tris, -x - 0.01).flat().map((q) => q[0]); return p.length ? [Math.min(...p), Math.max(...p)] : null }
  const rows = []
  for (let x = 0; x < W / 2; x += 50) rows.push([x, ...plates.map((g) => lip(g.main.tris, x))])
  const table3 = plates.length ? `<div class="tb"><h3>Kontur jadvali (bir yarmi, ikkinchisi ko'zgu)</h3><p>Chuqurlik detalning eng oldingi nuqtasidan orqaga o'lchanadi. Har 50 mm da ikkita nuqta: oldingi chet va orqa chet.</p><table><tr><th>Markazdan</th>${rows.map((r) => `<td>${r[0]}</td>`).join('')}</tr>${plates.map((g, i) => [0, 1].map((e) => `<tr><th>${g.n}. ${g.name}: ${e ? 'orqa' : 'old'} chet</th>${rows.map((r) => `<td>${r[i + 1] ? r0(r[i + 1][e]) : '–'}</td>`).join('')}</tr>`).join('')).join('')}</table></div>` : ''

  const smallView = (g) => { // tik bo'lak: eng keng yuzasiga tik qaraladi
    const s = g.main
    let best = null
    for (let d = 0; d < 180; d += 1) {
      const w = V(Math.cos((d * Math.PI) / 180), 0, Math.sin((d * Math.PI) / 180))
      const u = V(0, 1, 0).cross(w)
      const e = s.tris.flat().map((p) => p.dot(u))
      const len = Math.max(...e) - Math.min(...e)
      if (!best || len > best.len) best = { len, v: [u, V(0, 1, 0), w] }
    }
    return project(s.tris, best.v, 0.25)
  }

  // 4-varaq: bo'laklar
  const dens = 1.05e-6 // ABS, kg/mm³
  const total = groups.reduce((m, g) => m + g.items.reduce((q, s) => q + s.vol, 0), 0)
  const list4 = groups.map((g) => {
    const s = g.main
    const vw = g.wide ? VIEWS.top : VIEWS.side
    const pr = project(s.tris, vw, g.wide ? 1 : 0.5)
    const k = Math.min(96 / (pr.x1 - pr.x0), 24 / (pr.y1 - pr.y0), 1)
    const flatLen = !g.wide && !g.pair ? (() => { const q = smallView(g); return q.x1 - q.x0 })() : 0
    const dims = flatLen ? `${r0(flatLen)} × ${r0(s.size.y)}` : g.wall ? `yoyilgan uzunligi ≈ ${r0(g.len)}, balandligi ${r0(s.size.y)}` : g.wide ? `${r0(s.size.x)} × ${r0(s.size.z)}` : `${r0(Math.hypot(s.size.x, s.size.z))} × ${r0(s.size.y)}`
    return `<tr><td class="n">${g.n}</td><td><svg width="100mm" height="28mm" viewBox="0 0 100 28">${draw(pr, 50, 14, k, 0.3)}</svg></td><td><b>${g.name}</b></td><td>${g.items.length} dona</td><td>${dims} mm</td><td>${g.t} mm</td><td>${s.mat === 'black' ? 'qora, xira' : 'mijoz tanlaydi'}</td><td>${g.files.join('<br>')}</td></tr>`
  }).join('')

  const line = '<td class="fill"></td><td class="fill"></td>'
  const z00 = prof[0]
  const lowBump = bumper[0]?.filter(([z]) => z - front < 190).sort((p, q) => p[1] - q[1])[0]
  const css1 = `@page{size:420mm 297mm;margin:0}section{width:420mm;height:296.5mm;padding:8mm 10mm;display:flex;flex-direction:column;page-break-after:always;overflow:hidden}.body{flex:1;min-height:0}footer{display:flex;border:.35mm solid #111;font-size:3.1mm}footer div{padding:1.5mm 3mm;border-right:.2mm solid #111;min-width:42mm}footer .w{flex:1;color:#b01515;font-weight:700}footer .no{border:0;min-width:14mm;font-size:5mm;text-align:center}
  h1{font-size:9mm}h2{font-size:5.4mm;margin:4mm 0 2mm}h3{font-size:4.4mm;margin-bottom:1mm}table{border-collapse:collapse;width:100%}td,th{border:.2mm solid #666;padding:1.3mm 2mm;text-align:left}th{background:#eef0f3}.warn{border:.6mm solid #b01515;color:#b01515;padding:3mm 4mm;margin:4mm 0;font-weight:700}.imgs{display:flex;gap:6mm}.imgs img{width:calc(50% - 3mm);border:.2mm solid #999}.cols{display:flex;gap:8mm}.cols>*{flex:1}ol,ul{padding-left:6mm}li{margin:.8mm 0}.tb table{font-size:2.9mm}.tb td,.tb th{padding:1mm 1.2mm;text-align:center;white-space:nowrap}.fill{width:32mm}.n{font-size:6mm;font-weight:700;text-align:center}.chk td{height:8.4mm}.sig th{width:42mm}`
  const html = `<!doctype html><meta charset="utf-8"><style>${css}${css1}</style>` +
    sheet(1, 'Topshiriq', `<h1>${esc(part.label)}: ${esc(carName)}</h1><p>${esc(part.desc ?? '')}</p><div class="warn">${WARN}</div><div class="imgs">${shots.map((s) => `<img src="${s}">`).join('')}</div>
      <div class="cols"><div><h2>Umumiy</h2><table><tr><th>Kengligi × chuqurligi × balandligi</th><td>${r0(W)} × ${r0(D)} × ${r0(H)} mm</td></tr><tr><th>Bo'laklar</th><td>${solids.length} dona, ${groups.length} xil (4-varaq)</td></tr><tr><th>Og'irligi, ABS plastikda</th><td>≈ ${(total * dens).toFixed(1)} kg</td></tr><tr><th>Eng past nuqtasi yerdan</th><td>≈ ${r0(all.box.min.y)} mm (zavod podveskasida)</td></tr></table></div>
      <div><h2>Paketda nima bor</h2><ul><li><b>chizma.pdf</b>: shu hujjat, A3 da chop eting</li><li><b>andoza-a4.pdf</b>: 1:1 andoza, oddiy printer uchun, varaqlar yelimlanadi</li><li><b>andoza-katta.pdf</b>: 1:1 andoza, keng formatli printer uchun</li><li><b>stl/</b>: 3D printer yoki CNC uchun, birligi mm</li></ul></div>
      <div><h2>Tartib</h2><ol><li>5-varaqdagi o'lchovlarni haqiqiy mashinada oling</li><li>Farq bo'lsa, bizga yuboring: chizmani tuzatamiz</li><li>Kartondan andoza kesib, bamperga qo'yib ko'ring</li><li>Bitta sinov nusxasini yasab, kiydiring</li><li>Shundan keyingina mijozga yasang</li></ol></div></div>`) +
    sheet(2, "Umumiy ko'rinishlar", `<svg width="400mm" height="258mm" viewBox="0 0 400 258">${s2}</svg>`, 'Masshtab 1:5 (A3 da, 100% chop etilsa), mm') +
    sheet(3, 'Kesimlar va kontur', `<svg width="400mm" height="104mm" viewBox="0 0 400 104">${s3}</svg><p>Kulrang: detal. <span style="color:#c22">Qizil uzuq chiziq: bamper yuzasi (3D modeldan, taxminiy)</span>. Mashina oldi chapda. A, B, C kesimlar joyi 2-varaqda. <b>Modelda bo'laklar bir-biriga kirib turadi</b> (devor va ustunchalar plastinalar ichiga o'tgan): kesishgan joyni usta o'zi qirqib yoki o'yib moslaydi.</p><br>${table3}<br><h3>Mahkamlash (modelda yo'q, usta belgilaydi)</h3><p>Taklif: ustki plastina bamperning pastki qirrasiga ostidan vint bilan, har 200–250 mm da, ustiga ikki tomonlama avto-skotch. Plastinalar orasidagi ustunchalarga burchak yoki yelim. Vint joylarini haqiqiy bamper ostini ko'rib tanlang: radiator, datchik va simlarga tegmasin.</p>`, 'Kesimlar 1:2 (A3 da, 100% chop etilsa), mm') +
    sheet(4, "Bo'laklar ro'yxati", `<h2>Bo'laklar</h2><table><tr><th>№</th><th>Ko'rinishi (masshtabsiz)</th><th>Nomi</th><th>Soni</th><th>O'lchami</th><th>Qalinligi</th><th>Rangi</th><th>STL fayl</th></tr>${list4}</table><br><p>Qalinliklar ko'rinish uchun tanlangan, mustahkamlik hisobi qilinmagan. Materialga qarab (ABS, stekloplastik, karbon) usta o'zgartirishi mumkin: tashqi kontur saqlansin. Kontur modeldagi bamperdan nuqtama-nuqta olingan: mayda to'lqinlarni silliqlang.</p>`) +
    sheet(5, 'Usta tekshiruvi', `<div class="cols"><div><h2>1. Haqiqiy bamperni o'lchang</h2><p>Bamper oldiga to'g'ri reyka qo'ying: yerdan <b>${levelY} mm</b> balandda, mashinaga ko'ndalang, markazda bamperga tegib tursin. Har nuqtada reykadan bampergacha masofani o'lchang.</p><table class="chk"><tr><th>Markazdan, mm</th><th>Modelda, mm</th><th>Chapda</th><th>O'ngda</th></tr>${st.map((p) => `<tr><td>${p.x}</td><td>${p.z == null ? '–' : r0(Math.abs(p.z - z00))}</td>${line}</tr>`).join('')}</table></div>
      <div><h2>2. Balandlik va joy</h2><table class="chk"><tr><th>O'lchov</th><th>Modelda, mm</th><th>Haqiqiy</th></tr><tr><td>Yerdan bamper pastki qirrasigacha, markazda</td><td>${lowBump ? '≈ ' + r0(lowBump[1]) : '–'}</td><td class="fill"></td></tr><tr><td>Yerdan detalning eng past nuqtasigacha</td><td>${r0(all.box.min.y)}</td><td class="fill"></td></tr><tr><td>Detal kengligi</td><td>${r0(W)}</td><td class="fill"></td></tr></table>
      <h2>3. Belgilang</h2><table class="chk">${["O'lchamlar haqiqiy mashinaga mos (farq bo'lsa yozildi)", "Karton andoza bamperga qo'yib ko'rildi", "Mahkamlash joylari tanlandi, simlarga tegmaydi", "Material va qalinlik tanlandi", "G'ildirak to'liq burilganda tegmaydi", 'Datchik, kamera va radiator havosi to\'silmagan', "Sinov nusxasi kiydirildi va mos tushdi"].map((t) => `<tr><td style="width:9mm"></td><td>${t}</td></tr>`).join('')}</table></div>
      <div><h2>4. Usta xulosasi</h2><table class="chk"><tr><td style="width:9mm"></td><td><b>Yasash mumkin</b>, o'zgarishsiz</td></tr><tr><td></td><td><b>Tuzatish kerak</b>, izoh yozildi</td></tr><tr><td></td><td><b>Bu holda yasab bo'lmaydi</b></td></tr></table><h2>Izoh</h2><div style="border:.2mm solid #666;height:72mm"></div><table class="chk sig" style="margin-top:4mm"><tr><th>Material</th><td></td></tr><tr><th>Narxi va muddati</th><td></td></tr><tr><th>Usta, telefon</th><td></td></tr><tr><th>Sana, imzo</th><td></td></tr></table></div></div>`)

  // ── andozalar (1:1) ──
  const sheets = groups.filter((g) => g.wide).map((g) => ({ g, pr: project(g.main.tris, VIEWS.top, 0.5) }))
  const small = groups.filter((g) => !g.wide)
  const ruler = (x, y) => `<g><path d="M${x} ${y}h100" stroke-width=".3"/>${Array.from({ length: 11 }, (_, i) => `<path d="M${x + i * 10} ${y}v${i % 5 ? 2 : 4}" stroke-width=".2"/>`).join('')}${txt(x, y - 1.5, "Tekshiring: bu chiziq aniq 100 mm bo'lsin")}</g>`
  const half = ({ pr }) => { // chap yarmi: u ≥ 0 (ustdan qaraganda o'ng tomonda)
const L = pr.lines.flatMap((l) => {
      const [p, q] = l.a[0] < l.b[0] ? [l.a, l.b] : [l.b, l.a]
      if (q[0] <= 0) return []
      return [{ ...l, a: p[0] < 0 ? [0, p[1] + ((q[1] - p[1]) * -p[0]) / (q[0] - p[0])] : p, b: q }]
    })
    return { lines: L, x0: 0, x1: pr.x1, y0: pr.y0, y1: pr.y1 }
  }
  const real = (pr, ox, oy, thin = true) => { // chap past burchak (pr.x0, pr.y0) → (ox, oy)
    const f = ([x, y]) => [ox + x - pr.x0, oy - (y - pr.y0)]
    return `${thin ? `<path d="${path(pr.lines.filter((l) => !l.out), f)}" stroke-width=".15" style="stroke:#888"/>` : ''}<path d="${path(pr.lines.filter((l) => l.out), f)}" stroke-width=".4"/>`
  }
  const SM = 'TAXMINIY: avval karton nusxasini haqiqiy bamperga qo\'yib tekshiring'
  // A4: foydali maydon 190 × 277, qadam 180 × 262 (qo'shni varaqlar ustma-ust tushadi)
  const [TW, TH, SX, SY] = [190, 262, 180, 252]
  let a4 = '', count = 0, plan = ''
  for (const s of sheets) {
    const pr = half(s)
    const [w, h] = [pr.x1 - pr.x0, pr.y1 - pr.y0]
    const [nx, ny] = [Math.max(1, Math.ceil((w - 10) / SX)), Math.max(1, Math.ceil((h - 4) / SY))]
    const art = real(pr, 0, h, false)
    let mini = ''
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const [X0, Y0] = [i * SX, h + 6 - (j + 1) * SY - 10] // pastdan yuqoriga: old chet 1-qatorda
      const inside = pr.lines.some(({ a: p, b: q }) => [p, q].some(([x, y]) => { const [m, l] = [x - pr.x0, h - (y - pr.y0)]; return m >= X0 && m <= X0 + TW && l >= Y0 && l <= Y0 + TH }))
      const name = `${s.g.n}-${'ABCDEFGH'[i]}${j + 1}`
      mini += `<rect x="${X0}" y="${Y0}" width="${SX}" height="${SY}" fill="${inside ? '#fff' : '#ddd'}" stroke="#1550a8" stroke-width="1.5"/>${inside ? `<text x="${X0 + SX / 2}" y="${Y0 + SY / 2}" text-anchor="middle" style="font-size:34px;fill:#1550a8">${name}</text>` : ''}`
      if (!inside) continue
      count++
      a4 += `<section><svg width="190mm" height="277mm" viewBox="0 0 190 277"><defs><clipPath id="c${count}"><rect width="${TW}" height="${TH}"/></clipPath></defs><g clip-path="url(#c${count})"><g transform="translate(${-X0} ${-Y0})">${art}${i === 0 ? `<path d="M0 0V${h}" stroke-width=".25" stroke-dasharray="8 2 1 2"/>` : ''}</g></g><rect width="${TW}" height="${TH}" fill="none" stroke="#1550a8" stroke-width=".12"/><path d="M${SX} 0V${TH}M0 10H${TW}" style="stroke:#1550a8" stroke-width=".12" stroke-dasharray="2 2"/>${txt(0, 267, `${name} · ${s.g.n}. ${s.g.name} · ${part.label}, ${carName}`, 'font-weight="700"')}${txt(0, 272, `Ko'k uzuq chiziqqa keyingi varaq qo'yiladi. ${i === 0 ? 'Chap chet: mashina markazi. ' : ''}TAXMINIY: avval kartonda tekshiring.`)}</svg></section>`
    }
    plan += `<h3>${s.g.n}. ${s.g.name}</h3><svg width="112mm" height="${(112 * (ny * SY + 30)) / (nx * SX + 30)}mm" viewBox="-15 ${h - ny * SY - 25} ${nx * SX + 30} ${ny * SY + 30}">${mini}<g style="stroke-width:3">${`<path d="${path(pr.lines.filter((l) => l.out), ([x, y]) => [x - pr.x0, h - (y - pr.y0)])}" stroke-width="3"/>`}</g></svg>`
  }
  // kichik bo'laklar bitta varaqda
  let y = 24, sm = '', longs = ''
  for (const g of small) {
    const pr = smallView(g)
    const [w, h] = [pr.x1 - pr.x0, pr.y1 - pr.y0]
    const name = `${g.n}. ${g.name}: ${g.items.length} dona, qalinligi ${g.t} mm`
    if (w <= 186) {
      sm += txt(4, y, name, 'font-weight="700"') + real(pr, 2, y + 4 + h)
      y += h + 18
      continue
    }
    let row = 24, body = ''
    for (let x = 0; x < w; x += 170) {
      const id = `l${g.n}_${x}`
      const last = x + 180 >= w
      body += `<clipPath id="${id}"><rect x="1" y="${row - 1}" width="${last ? 188 : 180}" height="${h + 2}"/></clipPath><g clip-path="url(#${id})">${real(pr, 2 - x, row + h)}</g>`
      for (const m of [x && 7, !last && 177]) if (m) body += `<path d="M${m} ${row - 3}v${h + 6}" style="stroke:#1550a8" stroke-width=".15" stroke-dasharray="2 2"/>`
      row += h + 16
      if (last) break
    }
    longs += `<section><svg width="190mm" height="277mm" viewBox="0 0 190 277">${txt(4, 10, name + ", 1:1", 'font-weight="700"')}${txt(4, 16, "Ikki parcha: ko'k uzuq chiziqlarni ustma-ust qo'yib yelimlang. Bo'lak biroz egik: uzunligiga 3–5 mm zaxira qoldiring.")}${body}${ruler(5, 262)}${txt(4, 274, SM + '.')}</svg></section>`
  }
  const cssA4 = `@page{size:210mm 297mm;margin:0}section{width:210mm;height:296.5mm;padding:10mm;page-break-after:always;overflow:hidden}h1{font-size:7mm}h3{margin:4mm 0 1mm}`
  const a4html = `<!doctype html><meta charset="utf-8"><style>${css}${cssA4}</style><section><h1>1:1 andoza: ${esc(part.label)}</h1><p>${esc(carName)}. Detalning bir yarmi: ikkinchi yarmi uchun andozani ag'daring.</p><p style="color:#b01515;font-weight:700;margin:2mm 0">${WARN.replace('5-varaqni', 'chizma.pdf dagi 5-varaqni')}</p><p><b>Chop etish:</b> "Haqiqiy o'lcham" yoki "100%" ni tanlang, "Sahifaga moslash" ni o'chiring. Keyin pastdagi chizg'ichni o'lchab ko'ring.</p><br><svg width="190mm" height="12mm" viewBox="0 0 190 12">${ruler(5, 6)}</svg>${plan}</section>${a4}${sm ? `<section><svg width="190mm" height="277mm" viewBox="0 0 190 277">${txt(4, 10, "Kichik bo'laklar, 1:1", 'font-weight="700"')}${sm}${ruler(5, 262)}${txt(4, 274, SM + '.')}</svg></section>` : ''}${longs}`

  // katta varaq: hamma keng bo'laklar to'liq, ustma-ust
  const BW = Math.ceil(W + 60)
  let by = 40, big = ''
  for (const s of sheets) {
    const h = s.pr.y1 - s.pr.y0
    big += `<text x="30" y="${by}" style="font-size:12px;font-weight:700">${s.g.n}. ${s.g.name}, qalinligi ${s.g.t} mm</text>` + real(s.pr, BW / 2 - (s.pr.x1 - s.pr.x0) / 2, by + 8 + h, false) + `<path d="M${BW / 2} ${by + 4}V${by + 12 + h}" stroke-width=".25" stroke-dasharray="12 3 2 3"/>`
    by += h + 40
  }
  let sx = 30, sh = 0
  for (const g of small) {
    const pr = smallView(g)
    big += `<text x="${sx}" y="${by}" style="font-size:9px;font-weight:700">${g.n}. ${g.name.split(' (')[0]}, ${g.items.length} dona, qalinligi ${g.t} mm</text>` + real(pr, sx, by + 8 + pr.y1 - pr.y0)
    sx += Math.max(pr.x1 - pr.x0, 260) + 40
    sh = Math.max(sh, pr.y1 - pr.y0)
  }
  if (small.length) by += sh + 40
  const BH = Math.ceil(by + 30)
  const bightml = `<!doctype html><meta charset="utf-8"><style>${css}@page{size:${BW}mm ${BH}mm;margin:0}</style><svg width="${BW}mm" height="${BH - 1}mm" viewBox="0 0 ${BW} ${BH - 1}"><text x="30" y="18" style="font-size:12px;font-weight:700">1:1 andoza: ${esc(part.label)}, ${esc(carName)}. Mashina oldi pastda.</text><text x="30" y="${BH - 14}" style="font-size:9px;fill:#b01515">${esc(SM)}.</text>${ruler(BW - 140, BH - 20)}${big}</svg>`

  const pdf = async (file, content) => {
    const f = join(dir, 'p.html')
    writeFileSync(f, content)
    await send('Page.navigate', { url: 'file:///' + f.replace(/\\/g, '/') })
    await sleep(900)
    writeFileSync(join(OUT, file), Buffer.from((await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true })).data, 'base64'))
  }
  await pdf('chizma.pdf', html)
  await pdf('andoza-a4.pdf', a4html)
  await pdf('andoza-katta.pdf', bightml)
  console.log(`Tayyor: usta/${part.id}/  ${r0(W)}×${r0(D)}×${r0(H)} mm, andoza ${count} varaq A4, katta ${BW}×${BH} mm`)
  console.log('bamper (modelda):', st.map((p) => `${p.x}:${p.z == null ? '-' : r0(p.z - z00)}`).join(' '), '| y =', levelY)
  for (const g of groups) console.log(` ${g.n}. ${g.name} ×${g.items.length}, qalinligi ${g.t}, ${g.items.every((s) => s.closed) ? 'yopiq' : 'TESHIK BOR'}`)
} finally {
  spawnSync('taskkill', ['/pid', chrome.pid, '/T', '/F'], { stdio: 'ignore' })
  await sleep(1000)
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }) } catch {}
}
