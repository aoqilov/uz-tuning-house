// Leapmotor C10 modelini saytga tayyorlash:  npm run leapmotor
// Asl modelda qismlar nomlangan, lekin material umumiy (balon, disk va tormoz bitta; butun salon bitta).
// Bu yerda har bir qism nomiga qarab o'z materialini oladi va bir xil materiallilari bitta mesh'ga birlashadi.
import { statSync } from 'node:fs'
import { flatten, join, prune } from '@gltf-transform/functions'
import sharp from 'sharp'
import { at, getIO, open, strip } from './model/lib.mjs'

const OUT = at('models/leapmotor-c10/leapmotor-c10-raw.glb')
// [qism yo'li (ota-node nomlari bilan), yangi material]; birinchi mos kelgani olinadi
const ROLES = [
  [/Wheel_.._Tire/, 'Tire'], [/Wheel_.._Disc/, 'BrakeDisk'], [/Caliper/, 'Caliper'], [/Wheel_.._ChromePlastic/, 'Rim'],
  [/Paint.*Internal/, 'interior_paint'], [/Paint/, 'CarPaint'], [/Body_Plate/, 'Plate'],
  [/Roof_Glass/, 'RoofGlass'], [/Windshield|WindowGlass|Trunk_Body_Glass/, 'Window'],
  [/HeadLamp_Glass/, 'HeadGlass'], [/HeadLamp_Image/, 'HeadLED'], [/HeadLamp_TurnSignal/, 'HeadTurn'], [/HeadLamp_ChromePlastic/, 'HeadHousing'],
  [/(TailLamp|Trunk_Lamp|HeightStopLight)_Glass/, 'TailGlass'], [/(TailLamp|Trunk_Lamp)_Image|HeightStopLight_Iamge/, 'TailLED'],
  [/(TailLamp|Trunk)_TurnSignal/, 'TailTurn'], [/TailLamp_ChromePlastic/, 'TailHousing'],
  [/MirrorGlass/, 'Mirror'], [/Logo/, 'Logo'],
  [/Body_Leather/, 'Leather'], [/cloth_Internal1/, 'Headliner'], [/cloth_Internal/, 'Carpet'], [/Door_.*Internal/, 'DoorPanel'],
  [/Trunk_(Body|Stents).*(Internal|Stents)/, 'TrunkPanel'], [/ChromePlastic_Internal/, 'CabinPlastic'],
  [/_Image|TurnSignal/, 'ExtImage'], [/Plastic/, 'ExtTrim'],
]

// Salon ranglari umumiy kichik jadvaldan (tekstura) olinadi va deyarli qora: ustidan bo'yab bo'lmaydi.
// Shu qismlar bitta oddiy rangga o'tadi; jadvalda ochiq yoki metall ko'ringan bezaklar asl holicha 'CabinTrim' bo'lib qoladi.
const PLAIN = { Leather: '#3a3a3d', DashLeather: '#3a3a3d', Steering: '#2c2c2e', CabinPlastic: '#3f4043', DoorPanel: '#3f4043', Carpet: '#38383a', Headliner: '#c0c0c0' }
const lin = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)

const doc = await open(at('models/leapmotor-c10/leapmotors_c10.glb'))
strip(doc, 'CarShadow')
const root = doc.getRoot()
// Zaryad qopqog'i modelda ochiq turibdi: kuzovdagi teshikka moslab yopiladi (joyi teshik cheti bo'yicha hisoblangan)
root.listNodes().find((n) => n.getName() === 'Body_Chargerflap_5')
  .setRotation([-0.0132, 0.0015, 0.1768, 0.9842]).setTranslation([89.489, 98.966, -144.74])
const mats = {}
const pixels = new Map()
const sample = async (tex) => {
  if (!pixels.has(tex)) pixels.set(tex, await sharp(tex.getImage()).ensureAlpha().raw().toBuffer({ resolveWithObject: true }))
  const { data, info: { width: w, height: h } } = pixels.get(tex)
  const wrap = (v, n) => Math.min(n - 1, Math.floor((v - Math.floor(v)) * n))
  return (u, v) => data.subarray((wrap(v, h) * w + wrap(u, w)) * 4)
}
// Charm modelda yaxlit: o'rindiq, panel va rul alohida bo'yalishi uchun bo'lakning joyiga qarab ajratiladi.
// lo, hi — bo'lak qutisi, sayt koordinatasida (metr, oldi −Z)
function leatherRole({ lo, hi }) {
  const side = lo[0] * hi[0] > 0 && Math.min(Math.abs(lo[0]), Math.abs(hi[0])) > 0.1
  if ((side && lo[2] > -0.58 && hi[2] < 0.3) || (lo[2] > 0.55 && hi[2] < 1.45)) return 'Leather' // old va orqa o'rindiqlar
  if (hi[0] < -0.15 && lo[1] > 0.85 && lo[2] > -0.8 && hi[2] < -0.55) return 'Steering'
  if (lo[1] > 1 || lo[2] > 1.5) return 'CabinTrim' // ichki oyna, ustunlar, yukxona qopqog'ining ichi
  return hi[0] - lo[0] > 1.2 && lo[1] < 0.4 ? 'Carpet' : 'DashLeather'
}
// har bir uchburchak uchun material nomi: bir-biriga tegib turgan uchburchaklar — bitta bo'lak
function leatherParts(node, p) {
  const m = node.getWorldMatrix()
  const P = p.getAttribute('POSITION')
  const idx = p.getIndices().getArray()
  const pos = Array.from({ length: P.getCount() }, (_, i) => {
    const a = P.getElement(i, [])
    return [0, 1, 2].map((r) => (r === 1 ? 1 : -1) * (m[r] * a[0] + m[4 + r] * a[1] + m[8 + r] * a[2] + m[12 + r]))
  })
  const ids = new Map()
  const up = []
  const find = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]]
    return i
  }
  const at = pos.map((q) => {
    const k = q.map((v) => Math.round(v * 2000)).join()
    if (!ids.has(k)) up.push(ids.size), ids.set(k, ids.size)
    return ids.get(k)
  })
  for (let i = 0; i < idx.length; i += 3) for (const j of [1, 2]) up[find(at[idx[i + j]])] = find(at[idx[i]])
  const box = new Map()
  for (const i of idx) {
    const r = find(at[i])
    if (!box.has(r)) box.set(r, { lo: [...pos[i]], hi: [...pos[i]] })
    const b = box.get(r)
    pos[i].forEach((v, k) => ((b.lo[k] = Math.min(b.lo[k], v)), (b.hi[k] = Math.max(b.hi[k], v))))
  }
  return (i) => leatherRole(box.get(find(at[idx[i]])))
}
// uchburchaklarni materialga qarab guruhlaydi: { material: indekslar }
async function splitCabin(node, p, name) {
  const color = await sample(p.getMaterial().getBaseColorTexture())
  const metal = await sample(p.getMaterial().getMetallicRoughnessTexture())
  const uv = p.getAttribute('TEXCOORD_0')
  const idx = p.getIndices().getArray()
  const roleAt = name === 'Leather' ? leatherParts(node, p) : () => name
  const out = {}
  for (let i = 0; i < idx.length; i += 3) {
    const t = [0, 1, 2].map((j) => uv.getElement(idx[i + j], []))
    const [u, v] = [0, 1].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3)
    const trim = metal(u, v)[2] > 128 || (name !== 'Headliner' && color(u, v)[0] > 120)
    ;(out[trim ? 'CabinTrim' : roleAt(i)] ??= []).push(idx[i], idx[i + 1], idx[i + 2])
  }
  return out
}
for (const node of root.listNodes()) {
  if (!node.getMesh()) continue
  const path = []
  for (let n = node; n?.getName; n = n.getParentNode?.()) path.unshift(n.getName())
  const name = ROLES.find(([re]) => re.test(path.slice(3).join('/')))?.[1]
  if (!name) throw new Error(`qism tanilmadi: ${path.join('/')}`)
  for (const p of node.getMesh().listPrimitives()) {
    const src = p.getMaterial()
    if (!PLAIN[name]) {
      p.setMaterial((mats[name] ??= src.clone().setName(name)))
      continue
    }
    for (const [part, list] of Object.entries(await splitCabin(node, p, name))) {
      mats[part] ??= PLAIN[part] ? src.clone().setName(part).setBaseColorTexture(null).setBaseColorFactor([...lin(PLAIN[part]), 1]) : src.clone().setName(part)
      const index = doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(list)).setBuffer(root.listBuffers()[0])
      node.getMesh().addPrimitive(p.clone().setIndices(index).setMaterial(mats[part]))
    }
    node.getMesh().removePrimitive(p)
  }
  // yukxona qopqog'i alohida bo'yaladi, shuning uchun kuzovga qo'shilmaydi (faqat nomlangani birlashmay qoladi)
  const own = name === 'CarPaint' && /Trunk_Body_Paint/.test(path.join('/')) ? 'trunk' : ''
  node.setName(own).getMesh().setName(own)
}
await doc.transform(flatten(), join({ keepNamed: true }), prune())
for (const n of root.listNodes()) if (n.getMesh() && !n.getName()) n.setName(n.getMesh().listPrimitives()[0].getMaterial().getName())
await (await getIO()).write(OUT, doc)
for (const n of root.listNodes()) if (n.getMesh()) console.log(n.getName(), n.getMesh().listPrimitives().map((p) => p.getIndices().getCount() / 3).join('+'))
console.log(`${OUT}: ${(statSync(OUT).size / 1e6).toFixed(1)} MB`)
