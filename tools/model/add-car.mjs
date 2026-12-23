// Yangi mashina modelini tayyorlash:  npm run car:add -- <fayl.glb> --id cobalt --uzunlik 4.479
// Siqadi, asl faylni saqlaydi va src/data.js uchun boshlang'ich sozlamani chiqaradi (o'zi yozmaydi).
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import * as THREE from 'three'
import { args, at, bbox, die, f3, open, optimize, strip, triangles, validId } from './lib.mjs'

const a = args()
const [src] = a._
if (!src || !validId(a.id) || !(+a.uzunlik > 2)) die('npm run car:add -- <fayl> --id <id> --uzunlik <haqiqiy uzunligi, metr>')
const out = at('public/models', `${a.id}.glb`)
if (existsSync(out) && !a.qayta) die(`${out} bor. Almashtirish uchun --qayta`)
const doc = await open(src)
strip(doc, a.olib)
const { after } = await optimize(doc, out, { keepNodes: true, texture: 2048 })
const keep = at('models', a.id, `source${extname(src).toLowerCase()}`)
if (resolve(src) !== keep && !existsSync(keep)) mkdirSync(at('models', a.id), { recursive: true }), copyFileSync(src, keep)
console.log(`public/models/${a.id}.glb: ${after} uchburchak, ${(statSync(out).size / 1e6).toFixed(1)} MB${after > 400_000 ? ' — OG\'IR, soddalashtirish kerak' : ''}`)

const list = triangles(doc)
const b = bbox(list)
const s = b.getSize(new THREE.Vector3())
if (s.x > s.z) console.log('DIQQAT: mashina X bo\'ylab yotibdi — avval Blender\'da Y atrofida 90° buring')
if (s.y > s.x && s.y > s.z) console.log('DIQQAT: model tik turibdi (Z-up)')
const mats = [...new Set(list.map((t) => t.mat))]
const find = (re) => mats.filter((m) => re.test(m))
const guess = {
  body: find(/car.?paint|body.?paint|^paint|kuzov|exterior.?paint/i), glass: find(/window|windshield|^glass/i),
  rims: find(/rim|wheel|alloy|disk/i), tire: find(/tire|tyre|rubber/i), plate: find(/plate|nomer/i),
  headlights: find(/head.?light|^lights?$/i), taillights: find(/tail|red.?glass|brake.?light/i),
}
console.log('\nTopilgan nomlar (taxmin, suratda tekshiring):', guess)
console.log(`\nsrc/data.js → CARS:
{
  id: '${a.id}', name: '', brand: '', model: '', shape: 'sedan', tag: '',
  url: '/models/${a.id}.glb',
  credit: '${doc.getRoot().getAsset().extras?.author ?? 'MUALLIF VA LITSENZIYA'}',
  normalize: { length: ${+a.uzunlik}, flip: true }, // oldi teskari chiqsa — flip: false
  defaultPaint: '#d9dcdf',
  stats: { accel: 45, top: 48, handling: 48 },
  parts: {
    body: { mats: ${JSON.stringify(guess.body)} }, glass: { mats: ${JSON.stringify(guess.glass)} }, rims: { mats: ${JSON.stringify(guess.rims)} },
    headlights: { mats: ${JSON.stringify(guess.headlights)} }, taillights: { mats: ${JSON.stringify(guess.taillights)} }, hide: { mats: ${JSON.stringify(guess.plate)} },
  },
  wheels: { split: ${JSON.stringify([...new Set([...guess.rims, ...guess.tire])])}, hub: '${guess.tire[0] ?? 'SHINA MATERIALI'}' },
  headlightPos: [0.65, 0.7, -2.0], ambientPos: [0, 0.95, -0.3], neonSize: [3.3, 6.4],
  plates: { front: { y: 0.45, z: ${(-a.uzunlik / 2).toFixed(2)} }, rear: { y: 0.8, z: ${(a.uzunlik / 2).toFixed(2)} } },
}
gabarit: ${f3(s)}`)
