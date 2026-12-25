// Saytdan surat olib, bitta varaqqa yig'adi (dev server ishlab tursin: npm run dev):
//   npm run model:shot -- --part <id>                    shu detal tushadigan hamma mashinada
//   npm run model:shot -- --car malibu --view home,rims  mashinaning o'zi
//   --cars a,b  --view v1,v2 (data.js → VIEWS)  --set '{"paint":"#b5121b"}'  --muhit studiya  --stock (yonida zavod holati)
//   --cam "x,y,z>x,y,z" (aniq kamera, bir nechtasi ";" bilan)  --hud (interfeys bilan)  --chiroq (faralar yoniq)  --out fayl.jpg
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { TMP, args, die, nums, site } from './lib.mjs'

const a = args()
const S = await site()
const base = a.url ?? 'http://localhost:5173'
await fetch(base).catch(() => die(`${base} ochilmadi — avval npm run dev`))
const part = a.part && (S.PARTS.find((p) => p.id === a.part) ?? die(`detal topilmadi: ${a.part}`))
const ids = (a.cars ?? a.car)?.split(',') ?? (part ? Object.keys(part.cars) : die('--part yoki --car kerak'))
const cams = a.cam ? a.cam.split(';').map((c) => c.split('>').map((v) => nums(v, 3))) : null
const views = cams ?? a.view?.split(',') ?? [...new Set([part ? S.SLOTS[part.slot].view : 'home', 'home', ...(part?.slot === 'rim' ? [] : ['part_side'])])]
const extra = a.set ? JSON.parse(a.set) : {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const W = 960, H = 600

async function shoot(id, stock) {
  const car = S.CARS.find((c) => c.id === id && c.url) ?? die(`mashina topilmadi: ${id}`)
  const build = { ...S.DEFAULT_BUILD, ...extra, parts: { ...S.DEFAULT_BUILD.parts, ...extra.parts, ...(part && !stock && { [part.slot]: part.id }) } }
  const url = `${base}/?mashina=${id}&kamera=home&muhit=${a.muhit ?? 'studiya'}#${encodeURIComponent(btoa(JSON.stringify(build)))}`
  const dir = mkdtempSync(join(TMP, 'shot-'))
  const exe = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
  const p = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--use-angle=d3d11', '--no-first-run', 'about:blank'], { stdio: 'ignore' })
  const shots = []
  const log = []
  try {
    const portFile = join(dir, 'DevToolsActivePort')
    for (let i = 0; i < 80 && !existsSync(portFile); i++) await sleep(250)
    await sleep(200)
    const port = readFileSync(portFile, 'utf8').split('\n')[0]
    const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page')
    const ws = new WebSocket(tab.webSocketDebuggerUrl)
    await new Promise((r) => (ws.onopen = r))
    let n = 0
    const wait = new Map()
    ws.onmessage = (e) => {
      const d = JSON.parse(e.data)
      if (d.id) return wait.get(d.id)?.(d.result)
      if (d.method === 'Runtime.exceptionThrown') log.push(d.params.exceptionDetails.exception?.description?.slice(0, 300))
      if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') log.push(d.params.args.map((x) => x.value ?? x.description).join(' ').slice(0, 300))
    }
    const send = (method, params = {}) => new Promise((r) => (wait.set(++n, r), ws.send(JSON.stringify({ id: n, method, params }))))
    const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.value
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false })
    await send('Page.navigate', { url })
    // yuklash tugashi: yuklovchi yo'q va detal sahnada turibdi
    const need = part && !stock ? `(()=>{let k=false;__three.get().scene.traverse(o=>o.name==='part_${part.id}'&&(k=true));return k})()` : 'true'
    let ok = 0
    const t0 = Date.now()
    const state = `JSON.stringify([!!window.__three, document.querySelector('.loader,.loader-mini')?.textContent ?? '', ${need}])`
    for (const end = Date.now() + 45_000; Date.now() < end && ok < 3; await sleep(300))
      ok = (await ev(`!!window.__three&&!document.querySelector('.loader,.loader-mini')&&${need}`)) ? ok + 1 : 0
    if (ok < 3) log.push(`45 s ichida to'liq yuklanmadi [sahna, yuklovchi, detal]: ${await ev(state)}`)
    console.log(`${id}: ${((Date.now() - t0) / 1000).toFixed(0)} s da yuklandi`)
    if (a.chiroq) await ev('__store.getState().lights || __store.getState().toggleLights()')
    await sleep(2500) // rang va podveska silliq o'tib bo'lsin
    if (!a.hud) await ev(`document.head.insertAdjacentHTML('beforeend','<style>.hud{display:none!important}</style>')`)
    const known = S.viewsFor(car)
    for (const v of views) {
      if (!Array.isArray(v)) {
        // saytning o'z kamerasi uchib boradi (salon ichi cheklovlari ham to'g'ri bo'ladi)
        if (!known[v]) log.push(`noma'lum ko'rinish: ${v}`)
        await ev(`__store.getState().setView('${v}')`)
        await sleep(2800)
        shots.push(Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
        continue
      }
      const [pos, target] = v
      const fov = 45
      await ev(`(()=>{const s=__three.get(),c=s.controls;c.dispatchEvent({type:'start'});c.minDistance=.01;c.maxDistance=50;c.maxPolarAngle=3.1;c.target.set(${target});s.camera.position.set(${pos});s.camera.fov=${fov};s.camera.updateProjectionMatrix();c.update()})()`)
      await sleep(700)
      shots.push(Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
    }
    await Promise.race([send('Browser.close'), sleep(1500)])
  } catch (e) {
    log.push(String(e))
  } finally {
    // faqat shu skript ochgan brauzer
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', p.pid, '/T', '/F'], { stdio: 'ignore' })
    else p.kill()
    await sleep(1200)
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }) } catch {}
  }
  return { name: `${id}${stock ? ' (zavod)' : ''}`, shots, log }
}

const jobs = ids.flatMap((id) => (a.stock ? [[id, true], [id, false]] : [[id, false]]))
const rows = []
for (const j of jobs) rows.push(await shoot(...j)) // navbat bilan: ikkita brauzer birga GPU talashib, 3–4 barobar sekin ishlaydi
const out = a.out ?? join(TMP, `${a.part ?? ids[0]}.jpg`)
const label = (t) => Buffer.from(`<svg width="${W}" height="40"><rect width="${W}" height="40" fill="#000a"/><text x="12" y="27" font-size="22" font-family="Arial" fill="#fff">${t}</text></svg>`)
const items = rows.flatMap((r, y) => r.shots.flatMap((input, x) => [
  { input, left: x * W, top: y * H },
  { input: label(`${r.name} · ${Array.isArray(views[x]) ? 'kamera ' + (x + 1) : views[x]}`), left: x * W, top: y * H },
]))
if (items.length) {
  await sharp({ create: { width: W * views.length, height: H * rows.length, channels: 3, background: '#000' } }).composite(items).jpeg({ quality: 86 }).toFile(out)
  console.log(`Surat: ${out}`)
}
const bad = rows.flatMap((r) => r.log.filter(Boolean).map((l) => `${r.name}: ${l}`))
for (const l of bad) console.log(`✗ ${l}`)
console.log(bad.length ? 'Konsolda xato bor' : 'Konsolda xato yo\'q')
process.exit(bad.length || !items.length ? 1 : 0)
