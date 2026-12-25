// Internetdagi serverga qo'yish (qo'llanma — deploy/README.md). Sozlamalar — deploy/.env
//   npm run deploy:setup         yangi serverni tayyorlash (bir marta; Node'ni yangilash uchun yana ishlatsa bo'ladi)
//   npm run deploy               tekshirish → yig'ish → sinab ko'rish → serverga qo'yish
//   npm run deploy -- sinov      hammasi, faqat serverga yubormaydi (server hali yo'q bo'lsa ham ishlaydi)
//   npm run deploy -- orqaga     oldingi nashrga qaytish
//   npm run deploy -- zaxira     bazadan nusxa olib, shu kompyuterga yuklash
//   npm run deploy -- tikla [nusxa]   nusxalar ro'yxati yoki bazani shu nusxadan tiklash
//   npm run deploy -- holat      server holati va oxirgi yozuvlar
import { spawn } from 'node:child_process'
import { cpSync, createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { resolve4 } from 'node:dns/promises'
import { createServer } from 'node:net'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'
import { SITES, fileAllowed } from '../src/licences.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const at = (...p) => join(ROOT, ...p)
const TMP = process.env.TN_TEMP ?? (existsSync('D:/') ? 'D:/tn-temp' : join(tmpdir(), 'tn-temp')) // C: disk to'la
const STAGE = join(TMP, 'nashr') // serverdagi papkaning aynan o'zi shu yerda yig'iladi
const NODE = ['--disable-warning=ExperimentalWarning']

const [cmd = 'nashr', arg] = process.argv.slice(2)
class Stop extends Error {}
const stop = (text) => { throw new Stop(text) }
const say = (text) => console.log(`\n── ${text}`)

/* ── sozlamalar ── */

// Sinov uchun: UZ_SSH — ssh o'rniga ishlatiladigan dastur, UZ_DEPLOY_ENV — deploy/.env o'rniga boshqa fayl
const TEST = !!process.env.UZ_SSH
const CONFIG = process.env.UZ_DEPLOY_ENV ?? 'deploy/.env'
const readEnv = (f) => (existsSync(resolve(ROOT, f)) ? parseEnv(readFileSync(resolve(ROOT, f), 'utf8')) : {})
const cfg = { SITE: 'notijoriy', ...readEnv(CONFIG) }
function needServer() {
  if (!existsSync(resolve(ROOT, CONFIG))) stop("deploy/.env yo'q. deploy/env.example ni shu nom bilan nusxalab, to'ldiring.")
  if (!/^root@[a-z0-9.:-]+$/i.test(cfg.SERVER ?? '')) stop("deploy/.env: SERVER to'ldirilmagan. Masalan: root@203.0.113.7")
  if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(cfg.DOMAIN ?? '')) stop("deploy/.env: DOMAIN noto'g'ri. Masalan: dragspeed42.uz (https:// va www siz, kichik harflarda)")
}
const contact = () => /export const SHOP = \{[^}]*(phone|telegram): '[^']+'/.test(readFileSync(at('src/data.js'), 'utf8'))

/* ── buyruqlar ── */

const run = (file, args, { env, ...o } = {}) => new Promise((res) => {
  const p = spawn(file, args, { cwd: ROOT, windowsHide: true, env: { ...process.env, ...env }, ...o })
  p.on('error', (e) => res({ code: -1, out: e.message }))
  let out = ''
  for (const s of [p.stdout, p.stderr]) s?.on('data', (d) => (out += d))
  p.on('close', (code) => res({ code, out }))
})
const [SSH_BIN, ...SSH_PRE] = (process.env.UZ_SSH ?? 'ssh').split(' ')
const SSH = [...SSH_PRE, '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=15', '-o', 'ServerAliveInterval=15']
// input — serverdagi buyruqqa beriladigan fayl yoki matn (sir hech qachon buyruqning ichida ketmaydi: u serverda ko'rinib qoladi)
async function ssh(command, { input, file, quiet, password } = {}) {
  const p = spawn(SSH_BIN, [...SSH, ...(password ? [] : ['-o', 'BatchMode=yes']), cfg.SERVER, command], { stdio: [input === undefined && !file ? 'ignore' : 'pipe', quiet ? 'pipe' : 'inherit', quiet ? 'ignore' : 'inherit'], windowsHide: true })
  let out = ''
  p.stdout?.on('data', (d) => (out += d))
  const end = new Promise((res) => { p.on('error', () => res(-1)); p.on('close', res) })
  if (file) pipeline(createReadStream(file), p.stdin).catch(() => {})
  else if (input !== undefined) p.stdin.on('error', () => {}).end(input)
  const code = await end
  return { code, out, ok: code === 0 }
}
const must = async (what, promise) => {
  const r = await promise
  if (r.code !== 0) stop(`${what}${r.out ? `:\n${r.out.trim().split('\n').slice(-25).join('\n')}` : ''}`)
  return r
}
// Windows va git'ning tar dasturi "D:" ni boshqacha tushunadi, shuning uchun nomlar nisbiy
const pack = async (to, dir, names) => (await must("Arxiv yig'ilmadi", run('tar', ['-czf', relative(dir, to).replaceAll('\\', '/'), ...names], { cwd: dir })), to)
// Windows'da yozilgan matn fayllari Linux'da ham ishlasin
const unix = (from, to) => { mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, readFileSync(from, 'utf8').replace(/\r\n/g, '\n')) }

/* ── nashrni yig'ish ── */

// serverga kerak fayllar: kirish faylidan boshlab import'lar bo'ylab
function imports(file, seen = new Set()) {
  if (seen.has(file)) return seen
  seen.add(file)
  for (const [, to] of readFileSync(file, 'utf8').matchAll(/\bfrom '(\.{1,2}\/[^']+)'/g)) imports(resolve(dirname(file), to), seen)
  return seen
}

async function stage() {
  if (!Object.hasOwn(SITES, cfg.SITE) || cfg.SITE === 'uy') stop("deploy/.env: SITE — notijoriy yoki tijoriy bo'lishi kerak")
  say(`Tekshirish va yig'ish (sayt turi: ${cfg.SITE})`)
  rmSync(STAGE, { recursive: true, force: true })
  mkdirSync(STAGE, { recursive: true })
  await Promise.all([
    must('Server tekshiruvi (npm run server:check) xato berdi', run(process.execPath, [...NODE, 'server/check.mjs'])),
    must('Poyga tekshiruvi (npm run race:check) xato berdi', run(process.execPath, ['tools/race-check.mjs'])),
    must("Sayt yig'ilmadi", run(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', join(STAGE, 'dist'), '--emptyOutDir', '--logLevel', 'warn'], { env: { SITE: cfg.SITE } })),
  ])
  const { build, site } = JSON.parse(readFileSync(join(STAGE, 'dist/build.json'), 'utf8'))
  const extra = ['models', 'parts'].flatMap((d) => (existsSync(join(STAGE, 'dist', d)) ? readdirSync(join(STAGE, 'dist', d)) : [])).filter((f) => !fileAllowed(f, cfg.SITE))
  if (site !== cfg.SITE || extra.length) stop(`Saytga chiqmasligi kerak bo'lgan model qolib ketgan: ${extra}`)

  const need = new Set(['server/index.mjs', 'server/backup.mjs'].flatMap((f) => [...imports(at(f))]))
  for (const f of need) unix(f, join(STAGE, relative(ROOT, f)))
  cpSync(at('node_modules/ws'), join(STAGE, 'node_modules/ws'), { recursive: true })
  for (const f of readdirSync(at('deploy')).filter((f) => /\.(sh|service|timer)$|^Caddyfile$/.test(f))) unix(at('deploy', f), join(STAGE, 'deploy', f))
  writeFileSync(join(STAGE, 'package.json'), '{ "name": "uz-tuning-house", "private": true, "type": "module" }\n')

  say("Sinab ko'rish: serverga ketadigan papkaning o'zi shu kompyuterda ishga tushadi")
  await smoke(build)
  const tgz = await pack(join(TMP, 'nashr.tgz'), STAGE, ['dist', 'server', 'src', 'node_modules', 'deploy', 'package.json'])
  console.log(`Nashr ${build}: ${(statSync(tgz).size / 1e6).toFixed(1)} MB, ${readdirSync(join(STAGE, 'dist/models')).filter((f) => f.endsWith('.glb')).length} ta model fayli`)
  return { build, tgz }
}

// Internetdagidek sozlama bilan, lekin bo'sh baza va ulanmaydigan bot bilan
async function smoke(build) {
  const dir = join(TMP, 'nashr-sinov')
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const port = await new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)) }) })
  const env = { NODE_ENV: 'production', PORT: String(port), HTTPS: '1', PROXY: '1', DB_FILE: join(dir, 'uz.db'), BACKUP_DIR: join(dir, 'zaxira'), TELEGRAM_TOKEN: '0:sinov', TELEGRAM_API: 'http://127.0.0.1:9' }
  const p = spawn(process.execPath, [...NODE, 'server/index.mjs'], { cwd: STAGE, env: { ...process.env, ...env }, windowsHide: true })
  let out = ''
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => (out += d))
  const get = (path, headers) => fetch(`http://127.0.0.1:${port}${path}`, { headers })
  const check = (ok, what) => ok || stop(`Yig'ilgan nashr ishlamadi: ${what}\n${out}`)
  try {
    let info
    for (let i = 0; i < 40 && !info && p.exitCode === null; i++) info = await get('/build.json').then((r) => r.json(), () => sleep(150))
    check(info?.build === build, 'server ochilmadi')
    const page = await get('/')
    check(page.ok && /id="root"/.test(await page.text()), 'bosh sahifa')
    check((await get('/', { 'if-none-match': page.headers.get('etag') })).status === 304, 'brauzer xotirasi (304)')
    check((await (await get('/api/me')).json()).user === null, 'akkaunt so\'rovi')
    const b = await run(process.execPath, [...NODE, 'server/backup.mjs'], { cwd: STAGE, env })
    check(b.code === 0, `zaxira nusxa: ${b.out}`)
    console.log("Sayt, akkaunt so'rovi va zaxira nusxa ishladi")
  } finally {
    p.kill()
  }
}

/* ── server bilan ishlash ── */

async function outside(build) {
  say(`Internetdan tekshirish: https://${cfg.DOMAIN}`)
  let why = ''
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`https://${cfg.DOMAIN}/build.json`, { signal: AbortSignal.timeout(8000), cache: 'no-store' })
      if ((await r.json()).build === build) return console.log(`Tayyor: https://${cfg.DOMAIN}`)
      why = 'boshqa nashr javob beryapti'
    } catch (e) { why = e.cause?.code ?? e.message }
    await sleep(3000)
  }
  stop(`Server ishlayapti, lekin sayt internetdan ochilmadi (${why}). Domenning A yozuvi server IP siga qaraganini va u tarqalganini tekshiring: bunga bir necha soat ketishi mumkin.`)
}

async function dns() {
  const ip = cfg.SERVER.split('@')[1]
  const seen = await resolve4(cfg.DOMAIN).catch(() => [])
  if (/^\d+(\.\d+){3}$/.test(ip) && !seen.includes(ip)) console.log(`DIQQAT: ${cfg.DOMAIN} hali bu serverga qaramayapti (${seen.join(', ') || "yozuv yo'q"}). Domen sozlamasida A yozuvni ${ip} ga qo'ying; https shundan keyin o'zi yoqiladi.`)
}

const DO = {
  async sinov() {
    await stage()
    if (!contact()) console.log("Eslatma: src/data.js dagi SHOP bo'sh. Internetga chiqarishdan oldin Telegram yoki telefon yozing.")
    console.log('\nNashr tayyor, serverga yuborilmadi (sinov).')
  },
  async nashr() {
    needServer()
    if (!contact() && !TEST) stop("src/data.js dagi SHOP bo'sh: odamlar ma'lumotlari haqida kimga yozishini bilishi kerak. Telegram nomi yoki telefon yozing.")
    const { build, tgz } = await stage()
    say('Serverga yuborish')
    const dir = `/srv/uz/releases/${build}`
    await must('Nashr serverga qo\'yilmadi', ssh(`mkdir -p ${dir} && { tar -xzf - -C ${dir} --no-same-owner || { rm -rf ${dir}; exit 1; }; } && bash ${dir}/deploy/release.sh ${build}`, { file: tgz }))
    await outside(build)
  },
  async setup() {
    needServer()
    const token = cfg.TELEGRAM_TOKEN?.trim()
    if (!/^\d+:[\w-]{30,}$/.test(token ?? '')) stop("deploy/.env: TELEGRAM_TOKEN yo'q yoki noto'g'ri")
    if (token === readEnv('server/.env').TELEGRAM_TOKEN?.trim()) stop("deploy/.env va server/.env da bitta token turibdi. Bot ikki joyda birga ishlamaydi: @BotFather da ikkinchi bot ochib, uning tokenini server/.env ga qo'ying.")
    await dns()
    if (!(await ssh('true', { quiet: true })).ok) {
      const key = ['id_ed25519.pub', 'id_rsa.pub'].map((f) => join(homedir(), '.ssh', f)).find(existsSync)
      if (!key) stop("Bu kompyuterda ssh kaliti yo'q. Terminalda ssh-keygen -t ed25519 ni ishga tushiring (savollarga Enter), keyin qayta urinib ko'ring.")
      say("Kalitni serverga qo'yish: server parolini bir marta yozing (yozayotganda ko'rinmaydi)")
      await ssh('umask 077; mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys', { input: `${readFileSync(key, 'utf8').trim()}\n`, password: true })
      if (!(await ssh('true', { quiet: true })).ok) stop("Serverga kalit bilan kirib bo'lmadi. IP manzil va parolni tekshiring.")
    }
    const files = ['setup.sh', 'uz.service', 'uz-backup.service', 'uz-backup.timer', 'Caddyfile']
    const dir = join(TMP, 'nashr-setup')
    rmSync(dir, { recursive: true, force: true })
    for (const f of files) unix(at('deploy', f), join(dir, f))
    const tgz = await pack(join(TMP, 'nashr-setup.tgz'), dir, files)
    await must('Server tayyorlanmadi', ssh(`d=$(mktemp -d) && tar -xzf - -C $d --no-same-owner && bash $d/setup.sh ${cfg.DOMAIN} < /dev/null && rm -rf $d`, { file: tgz }))
    await must('Token serverga yozilmadi', ssh('umask 077; cat > /srv/uz/.env.new && mv /srv/uz/.env.new /srv/uz/.env && { ! systemctl is-active -q uz || systemctl restart uz; }', { input: `TELEGRAM_TOKEN=${token}\n` }))
    console.log('\nServer tayyor. Endi: npm run deploy')
  },
  async orqaga() {
    needServer()
    await must("Oldingi nashrga qaytib bo'lmadi", ssh('bash /srv/uz/current/deploy/release.sh --orqaga'))
  },
  async zaxira() {
    needServer()
    const { out } = await must('Serverda nusxa olinmadi', ssh('systemctl start uz-backup.service && ls -1 /srv/uz/backup | tail -n 1', { quiet: true }))
    const name = out.trim().split('\n').at(-1)
    if (!/^uz-\d{8}-\d{4}\.db$/.test(name)) stop(`Nusxa topilmadi: ${name}`)
    const dir = TEST ? join(TMP, 'zaxira-sinov') : at('server/data/zaxira')
    mkdirSync(dir, { recursive: true })
    const part = join(dir, `${name}.part`)
    const p = spawn(SSH_BIN, [...SSH, '-o', 'BatchMode=yes', cfg.SERVER, `cat /srv/uz/backup/${name}`], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true })
    const [code] = await Promise.all([new Promise((r) => p.on('close', r)), pipeline(p.stdout, createWriteStream(part))])
    if (code !== 0) stop('Nusxa yuklanmadi')
    renameSync(part, join(dir, name))
    // bu yerda ham 14 kundan ortiq turmaydi
    const old = `uz-${new Date(Date.now() - 14 * 24 * 3_600_000).toISOString().slice(0, 10).replaceAll('-', '')}`
    for (const f of readdirSync(dir)) if (/^uz-\d{8}-\d{4}\.db$/.test(f) && f < old) rmSync(join(dir, f))
    console.log(`Yuklandi: ${join(dir, name)} (${Math.ceil(statSync(join(dir, name)).size / 1024)} KB)`)
  },
  async tikla() {
    needServer()
    if (!arg) {
      await must("Ro'yxat olinmadi", ssh('ls -1 /srv/uz/backup'))
      return console.log('\nTiklash: npm run deploy -- tikla <nusxa nomi>')
    }
    if (!/^uz-\d{8}-\d{4}\.db$/.test(arg)) stop(`Nusxa nomi noto'g'ri: ${arg}`)
    await must('Baza tiklanmadi', ssh(`bash /srv/uz/current/deploy/restore.sh ${arg}`))
  },
  async holat() {
    needServer()
    await ssh("systemctl --no-pager -n 0 status uz caddy uz-backup.timer; echo; ls -1 /srv/uz/releases; readlink /srv/uz/current; ls -1 /srv/uz/backup | tail -n 3; df -h /; echo; journalctl -u uz -n 30 --no-pager -o short-iso")
  },
}

try {
  if (!Object.hasOwn(DO, cmd)) stop(`Bunday buyruq yo'q: ${cmd}. Bor: ${Object.keys(DO).join(', ')}`)
  await DO[cmd]()
} catch (e) {
  if (!(e instanceof Stop)) throw e
  console.error(`\nXATO: ${e.message}`)
  process.exitCode = 1
}
