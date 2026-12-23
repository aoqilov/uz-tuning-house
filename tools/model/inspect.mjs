// Faylni tekshirish (hech narsani o'zgartirmaydi):  npm run model:inspect -- <fayl>
import { statSync } from 'node:fs'
import * as THREE from 'three'
import { args, bbox, die, f3, open, triangles } from './lib.mjs'

const { _: [file] } = args()
if (!file) die('npm run model:inspect -- <fayl.glb|fbx|obj|stl|blend>')
const doc = await open(file)
const root = doc.getRoot()
const list = triangles(doc)
if (!list.length) die('faylda uchburchakli shakl topilmadi')
const area = (v) => {
  const [a, b, c] = [0, 0, 0].map(() => new THREE.Vector3())
  let s = 0
  for (let i = 0; i < v.length; i += 9) s += b.fromArray(v, i + 3).sub(a.fromArray(v, i)).cross(c.fromArray(v, i + 6).sub(a)).length() / 2
  return s
}
const size = (l) => f3(bbox(l).getSize(new THREE.Vector3()))
const tris = (l) => l.reduce((n, t) => n + t.v.length / 9, 0)
const table = (title, key, max) => {
  const by = Object.entries(Object.groupBy(list, (t) => t[key] || '(nomsiz)')).map(([name, l]) => [name, l, l.reduce((n, t) => n + area(t.v), 0)])
  console.log(`\n${title} (${by.length}):  nom | uchburchak | yuza % | o'lcham XYZ | markaz`)
  const total = by.reduce((n, b) => n + b[2], 0) || 1
  by.sort((a, b) => b[2] - a[2])
  for (const [name, l, a] of by.slice(0, max)) console.log(`  ${name} | ${tris(l)} | ${((a / total) * 100).toFixed(1)} | ${size(l)} | ${f3(bbox(l).getCenter(new THREE.Vector3()))}`)
  if (by.length > max) console.log(`  … yana ${by.length - max} ta`)
}
console.log(`${file}\nhajmi ${(statSync(file).size / 1e6).toFixed(1)} MB | ${tris(list)} uchburchak | tekstura ${root.listTextures().length} ta | gabarit XYZ ${size(list)}`)
const b = bbox(list)
console.log(`min ${f3(b.min)}  max ${f3(b.max)}`)
const { extras, copyright, generator } = root.getAsset()
console.log(`muallif/litsenziya: ${JSON.stringify(extras ?? copyright ?? null)}${extras || copyright ? '' : ' — faylda yozilmagan, foydalanuvchidan so\'rang'} | ${generator ?? ''}`)
table('MATERIALLAR', 'mat', 60)
table('NODE\'LAR', 'node', 60)
