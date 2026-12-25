import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, useGLTF, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { CARS, DEFAULT_BUILD, FINISHES, RIMS, frontKit, lampOf, matOf, vinylOf, wheelsOf } from '../data'
import { lightsOn, useCarStore } from '../store'
import { INTERIOR_ENV, makeZoneMaterial } from './salon'
import { LicensePlates } from './Plate'
import { CabinDetail } from './CabinDetail'
import { PARTS } from '../parts'
import { CarParts, OnTail } from './CarParts'
import { TrunkAudio } from './TrunkAudio'
import { buildHinges } from './hinges'
import { createWheels } from './wheels'
import { createBodyPaint } from './bodypaint'
import { boxUV, createCabinMaterials, doorUV, splitMesh } from './cabin'
import { setSurface } from './surfaces'
import { createGlass, thinGlass } from './glass'
import { markInner } from './optimize'
import { buildPopup } from './popup'

const DRACO = '/draco/'
const { damp, degToRad } = THREE.MathUtils

// Asl qiymatlar obyektning o'zida saqlanadi — kod qayta yuklansa (HMR) ham buzilmaydi
const orig = (o) =>
  (o.userData.orig ??= { material: o.material, x: o.position.x, y: o.position.y, rotX: o.rotation.x })

const nameMatches = (name, list) => list.some((n) => (n instanceof RegExp ? n.test(name) : n === name))

// spec: { nodes: [...] } — node nomi (o'zi yoki ota-node'lari), { mats: [...] } — asl material nomi
function findMeshes(root, spec) {
  if (!spec) return []
  const out = []
  root.traverse((o) => {
    if (!o.isMesh) return
    if (spec.mats && nameMatches(orig(o).material.name, spec.mats)) return void out.push(o)
    if (spec.nodes) for (let p = o; p; p = p.parent) if (nameMatches(p.name, spec.nodes)) return void out.push(o)
  })
  return out
}

/* ───────────── 1. Model tuzilmasini tayyorlash (bir marta) ───────────── */

// Model masshtabini metrga, oldini −Z ga, g'ildiraklarni yerga (y=0) keltiradi
function prepareModel(scene, salon, cfg) {
  if (scene.userData.prepared) return scene.userData.prepared

  // Blender'da zonalarga ajratilgan salon (koordinatalari asl model bilan bir xil) eski salon o'rniga
  let salonSrc = null
  if (salon) {
    const old = findMeshes(scene, cfg.salon.replace)
    salonSrc = old[0]?.material ?? null // asl material (yorug'lik/sirt sozlamalari saqlanadi)
    old.forEach((o) => o.removeFromParent())
    scene.add(salon)
  }
  thinGlass(scene)
  scene.traverse((o) => o.isMesh && orig(o))

  const root = new THREE.Group()
  let chassis
  if (cfg.normalize) {
    scene.updateMatrixWorld(true)
    // true — aniq gabarit: burilgan node'larning qutisi kattalashib, mashina markazdan surilib ketmasin (Malibu)
    const box = new THREE.Box3().setFromObject(scene, true)
    const size = box.getSize(new THREE.Vector3())
    const c = box.getCenter(new THREE.Vector3())
    const holder = new THREE.Group()
    holder.scale.setScalar(cfg.normalize.length / Math.max(size.x, size.z))
    if (cfg.normalize.flip) holder.rotation.y = Math.PI
    scene.position.set(-c.x, -box.min.y, -c.z)
    holder.add(scene)
    root.add(holder)
    chassis = [{ o: holder, baseY: 0 }] // g'ildiraklar ajratilgach, qolgan hamma narsa — kuzov
  } else {
    root.add(scene)
    chassis = (cfg.chassis ?? [])
      .map((n) => scene.getObjectByName(n))
      .filter(Boolean)
      .map((o) => ({ o, baseY: orig(o).y }))
  }
  root.updateMatrixWorld(true)

  const wheels = cfg.wheels.split ? splitWheels(root, cfg.wheels) : namedWheels(root, scene, cfg)
  // Ochiladigan eshiklar: kuzovdan kesiladi, pasaytirilganda kuzov bilan birga tushadi
  let doors = null
  if (cfg.doors) {
    // kesilgan bo'lak nomi bo'yicha ham topilsin (masalan, oynalar ota-node nomi bilan tanlanadi)
    const specs = Object.values(cfg.parts).flatMap((p) => p.nodes ?? [])
    const nameOf = (o) => {
      for (let p = o; p; p = p.parent) if (nameMatches(p.name, specs)) return p.name
      return o.name
    }
    doors = buildHinges(root, nameOf)
    chassis.push({ o: doors.group, baseY: 0 })
  }
  const popup = cfg.popup ? buildPopup(root, findMeshes(root, cfg.popup), cfg.popup) : null
  if (popup) chassis.push({ o: popup.group, baseY: 0 })
  // tashqi yuzalar (bo'yoq, oyna, g'ildirak) aksda ko'rinadi — ular salon qutisiga sig'sa ham
  const outer = new Set([...findMeshes(root, cfg.parts.body), ...findMeshes(root, cfg.parts.glass)])
  for (const w of wheels) w.o.traverse((o) => outer.add(o))
  markInner(root, (o) => !outer.has(o) && !orig(o).material.transparent)
  return (scene.userData.prepared = { root, chassis, wheels, salon, salonSrc, doors, popup })
}

// O'qi markazda bo'lgan guruh: mesh nuqtalari root koordinatalarida (metr), o'zi teskari surilgan
function wheelGroup(root, key, center, list) {
  const group = new THREE.Group()
  group.name = `wheel_${key}`
  group.position.copy(center)
  group.rotation.order = 'ZYX' // camber dunyo Z o'qi atrofida qo'llanadi
  for (const p of list) {
    const m = new THREE.Mesh(p.geom, p.material)
    m.name = p.name
    m.position.copy(center).negate()
    m.userData.orig = { material: p.material, x: m.position.x, y: m.position.y, rotX: 0 }
    group.add(m)
  }
  root.add(group)
  return { o: group, left: key[1] === 'l', baseX: center.x, baseRotX: 0 }
}

function namedWheels(root, scene, { wheels: { nodes }, wheelKit }) {
  if (wheelKit)
    return Object.entries(nodes).map(([key, name]) => {
      const node = scene.getObjectByName(name)
      const list = []
      node.traverse((o) => o.isMesh && list.push({ geom: o.geometry.clone().applyMatrix4(o.matrixWorld), material: orig(o).material, name: o.name }))
      const tire = list.find((p) => nameMatches(p.material.name, wheelKit.mesh.tire)).geom
      tire.computeBoundingBox()
      node.removeFromParent()
      return wheelGroup(root, key, tire.boundingBox.getCenter(new THREE.Vector3()), list)
    })
  return Object.entries(nodes)
    .map(([key, name]) => [key, scene.getObjectByName(name)])
    .filter(([, o]) => o)
    .map(([key, o]) => {
      o.rotation.order = 'ZYX' // camber dunyo Z o'qi atrofida qo'llanadi
      return { o, left: key.endsWith('l'), baseX: orig(o).x, baseRotX: orig(o).rotX }
    })
}

// 4 ta g'ildirak bitta mesh'da bo'lsa: uchburchaklarni chorak bo'yicha (old/orqa × chap/o'ng)
// ajratib, har biri uchun markazi g'ildirak o'qida bo'lgan guruh yaratadi.
// split — material nomlari ro'yxati yoki findMeshes spetsifikatsiyasi ({ nodes, mats }): disk materiali
// salonda ham ishlatilgan modellarda (Malibu) g'ildirak qismlari node nomi bo'yicha tanlanadi.
function splitWheels(root, { split, hub }) {
  const targets = findMeshes(root, Array.isArray(split) ? { mats: split } : split)

  const keys = ['fl', 'fr', 'rl', 'rr']
  const quads = Object.fromEntries(keys.map((k) => [k, []]))
  const hubBox = Object.fromEntries(keys.map((k) => [k, new THREE.Box3()]))
  const v = new THREE.Vector3()

  for (const o of targets) {
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld) // root koordinatalariga (metr)
    const pos = g.attributes.position
    const idx = g.index?.array
    const n = idx ? idx.length : pos.count
    const buckets = Object.fromEntries(keys.map((k) => [k, []]))
    const isHub = orig(o).material.name === hub

    for (let t = 0; t < n; t += 3) {
      const a = idx ? idx[t] : t
      const b = idx ? idx[t + 1] : t + 1
      const c = idx ? idx[t + 2] : t + 2
      const x = pos.getX(a) + pos.getX(b) + pos.getX(c)
      const z = pos.getZ(a) + pos.getZ(b) + pos.getZ(c)
      const key = (z < 0 ? 'f' : 'r') + (x < 0 ? 'l' : 'r')
      buckets[key].push(a, b, c)
      if (isHub) for (const i of [a, b, c]) hubBox[key].expandByPoint(v.fromBufferAttribute(pos, i))
    }

    for (const k of keys) {
      if (!buckets[k].length) continue
      const sub = new THREE.BufferGeometry()
      for (const name in g.attributes) sub.setAttribute(name, g.attributes[name]) // atributlar umumiy
      sub.setIndex(buckets[k])
      quads[k].push({ geom: sub, material: o.material, name: o.name })
    }
    o.removeFromParent()
  }

  return keys.map((k) => {
    const center = hubBox[k].getCenter(new THREE.Vector3())
    return wheelGroup(root, k, center, quads[k].map((p) => ({ ...p, name: `${p.name}_${k}` })))
  })
}

/* ───────────── 2. Materiallar ───────────── */

const swaps = (meshes, on) => meshes.map((o) => ({ o, off: orig(o).material, on }))

const seeThrough = (m) => m.transparent || m.transmission > 0 || m.opacity < 1

// Salon zonalari. Ikki usul:
//  • layers — Blender'da ajratilgan atlas zonalari: shader uniform'lari (base/light qatlam) silliq o'zgaradi
//  • swaps  — alohida materialli modellar (Ferrari, Malibu): zona materiali almashtiriladi
//  layers[zona] = { layers: [{ u, light }], colors: [THREE.Color] } — zona rangi qo'llanadigan hamma joy
const FX = {
  dash: { surface: true, detail: 0.3, keepGlow: false, env: 1 },
  lower: { surface: true, detail: 0.25, keepGlow: false, env: 1 },
  console: { surface: true, detail: 0.15, keepGlow: false, env: 1 },
  steering: { surface: true, detail: 0.3, keepGlow: false, env: 1 },
  headliner: { surface: true, detail: 0.3, env: 1 },
  floor: { detail: 0.4, env: 1 },
}

// Tiniq salon (cfg.cabin): zonalarni bo'laklab, xira qismlar o'rnini CabinDetail'ga bo'shatadi
function prepareCabin(salon, doors) {
  const by = {}
  salon.traverse((o) => o.isMesh && o.userData.zone && (by[o.userData.zone] = o))
  // panelning pastki yarmi va konsol yonlari — alohida "lower" zonasi
  splitMesh(by.dash, 'lower', (b) => b.max.y < 1.2)
  const deck = (a, b, c) => {
    const y = (a.y + b.y + c.y) / 3
    const z = (a.z + b.z + c.z) / 3
    return y > 0.78 && y < 0.8 && z > -0.45 && z < -0.06 && Math.abs(a.x + b.x + c.x) / 3 < 0.097
  }
  splitMesh(by.console, 'lower', (b) => b.min.y < 0.7, deck)
  by.screens.visible = false
  by.steering.visible = false // o'rniga SteeringWheel.jsx
  by.seats.visible = false // o'rniga hajmli o'rindiqlar (Seats.jsx)
  doorUV(by.doors)
  salon.traverse((o) => o.isMesh && (FX[o.userData.zone]?.surface || o === by.doors) && boxUV(o))
  return doors?.carveSalon(by) ?? [] // eshik bilan ochiladigan qismlar
}

function createSalon({ salon, salonSrc, doors }, swapDefs, maxAniso, cabin) {
  const layers = {}
  const surfaces = {} // zona → sirt materiali almashadigan materiallar (setSurface)
  const add = (zone, layer, color) => {
    const l = (layers[zone] ??= { layers: [], colors: [] })
    if (layer) l.layers.push(layer)
    if (color) l.colors.push(color)
  }
  if (salon) {
    const moved = cabin ? prepareCabin(salon, doors) : []
    const mats = {}
    const meshes = [...moved]
    salon.traverse((o) => meshes.push(o))
    meshes.forEach((o) => {
      const zone = o.userData.zone
      if (!o.isMesh || !zone) return
      if (cabin && zone === 'doors') return void (o.material = cabin.door)
      if (cabin && zone === 'seats') return
      mats[zone] ??= makeZoneMaterial(salonSrc ?? o.material, o.userData, maxAniso, cabin ? { ...FX[zone], thread: cabin.stitch.color } : undefined)
      o.material = mats[zone]
    })
    for (const [zone, m] of Object.entries(mats)) add(zone, { u: m.userData.salon, light: false })
    // o'rindiq o'rtasi — o'rindiq materialining och qatlami
    if (mats.seats) add('inserts', { u: mats.seats.userData.salon, light: true })
    if (cabin) {
      add('doors', { u: cabin.u, light: false }, cabin.doorLeather.color)
      add('lower', { u: cabin.u, light: true }, cabin.doorPanel.color)
      add('piping', null, cabin.stitch.color)
      add('piping', null, cabin.piping.color)
      add('seats', null, cabin.seat.color)
      add('inserts', null, cabin.insert.color)
      Object.assign(surfaces, { seats: [cabin.seat], inserts: [cabin.insert], doors: [cabin.door, cabin.doorLeather], lower: [cabin.doorPanel] })
      for (const [zone, m] of Object.entries(mats)) if (m.userData.surface) (surfaces[zone] ??= []).push(m)
    }
  }
  const swapZones = {}
  for (const [zone, z] of Object.entries(swapDefs)) if (z.list.length) swapZones[zone] = z
  return { layers, swapZones, surfaces }
}

function createParts(prepared, cfg, maxAniso) {
  const { root } = prepared
  const P = cfg.parts

  const body = new THREE.MeshPhysicalMaterial({
    color: cfg.defaultPaint, metalness: 0.05, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.02,
  })
  const bodyMeshes = findMeshes(root, P.body)
  const src = bodyMeshes[0] && orig(bodyMeshes[0]).material
  if (src?.aoMap) body.aoMap = src.aoMap // panel oralig'idagi soyalar saqlanadi
  bodyMeshes.forEach((o) => (o.material = body))

  const glass = createGlass()
  findMeshes(root, P.glass).forEach((o) => (o.material = glass))

  // Modeldagi keraksiz qismlar (masalan, asl nomer — o'rniga o'zbek nomeri qo'yiladi)
  findMeshes(root, P.hide).forEach((o) => (o.visible = false))

  const rim = new THREE.MeshStandardMaterial({ color: '#c9ccd1', metalness: 1, roughness: 0.32 })
  const rimParts = swaps(findMeshes(root, P.rims), rim)

  // chiroq shishasi modelda ikki tomonlama bo'lsa, yoniq holatda ham shunday (Skyline farasi teskari qaragan)
  const sideOf = (spec) => (findMeshes(root, spec).some((o) => orig(o).material.side === THREE.DoubleSide) ? THREE.DoubleSide : THREE.FrontSide)
  const headOn = new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#f4f8ff', emissiveIntensity: 6, side: sideOf(P.headlights) })
  const tailOn = new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#ff1a1a', emissiveIntensity: cfg.tailGlow ?? 5, side: sideOf(P.taillights) }) // tailGlow: katta qizil shisha oqarib ketmasin
  const lamps = [...swaps(findMeshes(root, P.headlights), headOn), ...swaps(findMeshes(root, P.taillights), tailOn)]
  // tailPattern: chiroq ichidagi naqsh (tekstura) yonganda ham ko'rinib turadi (Spark)
  if (cfg.tailPattern) for (const l of lamps) if (l.on === tailOn && l.off.map) l.on = Object.assign(tailOn.clone(), { emissive: new THREE.Color('#ff5a50'), emissiveMap: l.off.map, normalMap: l.off.normalMap })

  // Alohida materialli salon zonalari: parts.zones { zona: spec } (Malibu) yoki eski usul —
  // seats ← parts.leather, trim ← parts.accent (Ferrari).
  // cfg.salonTint: zona materiali — asl materialning nusxasi (mato/charm teksturasi va relyefi saqlanadi,
  // rang ustidan bo'yaladi); aks holda tekis yangi material.
  const zoneSpecs = P.zones ?? { seats: P.leather, trim: P.accent }
  const plain = (z) =>
    new THREE.MeshStandardMaterial(z === 'trim' ? { roughness: 0.45, metalness: 0.1 } : { roughness: 0.62, metalness: 0 })
  const swapDefs = {}
  for (const [z, spec] of Object.entries(zoneSpecs)) {
    const meshes = findMeshes(root, spec)
    const mat = cfg.salonTint && meshes[0] ? orig(meshes[0]).material.clone() : plain(z)
    swapDefs[z] = { list: swaps(meshes, mat), mat }
  }
  const cabin = cfg.cabin ? createCabinMaterials(maxAniso) : null
  const salon = createSalon(prepared, swapDefs, maxAniso, cabin)

  // Salon: atrof yorug'ligini kamaytirish (asl va almashtiriladigan materiallar)
  for (const o of findMeshes(root, P.interior)) {
    o.material.envMapIntensity = INTERIOR_ENV
    orig(o).material.envMapIntensity = INTERIOR_ENV
  }
  for (const z of Object.values(swapDefs)) z.mat.envMapIntensity = INTERIOR_ENV

  // Soyalar: shaffof qismlar (oyna, fara qopqog'i) soya tashlamaydi — nur salonga o'tadi
  root.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = !seeThrough(o.material) && !seeThrough(orig(o).material)
    o.receiveShadow = !seeThrough(o.material)
  })

  const wheelKit = cfg.wheelKit ? createWheels(prepared.wheels, rim, cfg.wheelKit) : null

  const kit = createKitMaterials(body, maxAniso)
  const paint = createBodyPaint(body, bodyMeshes, cfg, kit.trims.carbon.map, maxAniso)

  return { body, paint, glass, rim, rimParts, wheelKit, lamps, headOn, cabin, ...salon, kit }
}

// 2×2 twill karbon to'qimasi (kodda chiziladi). Bitta tekstura — 16×16 tola, kit UV'lari metrda.
const CARBON_TILE = 0.05 // m — tekstura shuncha masofada takrorlanadi (tola eni ~3 mm)
function makeCarbonTexture(maxAniso) {
  const N = 16
  const C = 32
  const c = document.createElement('canvas')
  c.width = c.height = N * C
  const g = c.getContext('2d')
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const across = (i + j) % 4 < 2 // diagonal pog'onalar — twill
      const x = i * C
      const y = j * C
      const grad = across ? g.createLinearGradient(x, y, x, y + C) : g.createLinearGradient(x, y, x + C, y)
      grad.addColorStop(0, '#0c0d0f')
      grad.addColorStop(0.5, '#3a3d44')
      grad.addColorStop(1, '#0c0d0f')
      g.fillStyle = grad
      g.fillRect(x, y, C, C)
      g.strokeStyle = 'rgba(0,0,0,0.25)' // tolalar
      for (let k = 2; k < C; k += 3) {
        g.beginPath()
        if (across) g.moveTo(x, y + k), g.lineTo(x + C, y + k)
        else g.moveTo(x + k, y), g.lineTo(x + k, y + C)
        g.stroke()
      }
    }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.setScalar(1 / CARBON_TILE)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = maxAniso
  return t
}

// Bamper to'plami materiallari. trims — splitter qoplamasi (KIT_TRIMS), qolganlari — rol bo'yicha
// (byd-kits.glb'dagi material nomi: kit_trim, kit_black, kit_drl) va zavod qismlarini "restyle" qilish uchun.
function createKitMaterials(body, maxAniso) {
  const black = new THREE.MeshPhysicalMaterial({
    color: '#050506', metalness: 0.05, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.02,
  })
  return {
    trims: {
      carbon: new THREE.MeshPhysicalMaterial({
        map: makeCarbonTexture(maxAniso), metalness: 0.25, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.02,
      }),
      black,
      paint: new THREE.MeshPhysicalMaterial({ color: body.color }), // kuzov bo'yog'i (AO xaritasiz — UV boshqa)
    },
    black,
    smoked: new THREE.MeshStandardMaterial({ color: '#2e3238', metalness: 1, roughness: 0.2 }), // qoraytirilgan xrom
    // yuklangan detallar rollari (src/parts/slots.js → ROLES)
    plastic: new THREE.MeshStandardMaterial({ color: '#0c0d0e', metalness: 0, roughness: 0.7 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#f2f4f6', metalness: 1, roughness: 0.08 }),
    tail: new THREE.MeshStandardMaterial({ color: '#5a0a0c', roughness: 0.2, emissive: '#ff1a1a', emissiveIntensity: 0 }),
    // DRL: o'chiq — oqish LED qopqog'i, faralar yoqilsa — porlaydi (Bloom)
    drl: new THREE.MeshStandardMaterial({ color: '#c3cad3', roughness: 0.25, emissive: '#e8f2ff', emissiveIntensity: 0 }),
  }
}

// Qoplama (FINISHES) parametrlari — kuzovga ham, "kuzov rangida" bamper detallariga ham
function applyFinish(m, f) {
  m.metalness = f.metalness
  m.roughness = f.roughness
  m.clearcoat = f.clearcoat
  m.clearcoatRoughness = f.clearcoatRoughness
  m.sheen = f.sheen ?? 0
  m.sheenRoughness = f.sheenRoughness ?? 0.5
  m.sheenColor.set('#ffffff')
  m.iridescence = f.iridescence ?? 0
  m.iridescenceIOR = f.iridescenceIOR ?? 1.3
  const [tMin, tMax] = f.iridescenceThicknessRange ?? [100, 400]
  m.iridescenceThicknessMinimum = tMin
  m.iridescenceThicknessMaximum = tMax
}

// Bir model uchun bir marta (StrictMode useMemo'ni ikki marta chaqirsa ham)
const partsCache = new WeakMap()
function setupCar(scene, salon, cfg, maxAniso) {
  const prepared = prepareModel(scene, salon, cfg)
  if (!partsCache.has(scene)) partsCache.set(scene, createParts(prepared, cfg, maxAniso))
  return { ...prepared, ...partsCache.get(scene) }
}

function applySwap(list, mat, value) {
  if (value !== 'stock') mat.color.set(value)
  for (const s of list) s.o.material = value === 'stock' ? s.off : mat
}

/* ───────────── 3. Qo'shimcha effektlar ───────────── */

function makeGlowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.45, 'rgba(255,255,255,0.45)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

// lit: false — faqat yerdagi dog', chiroqsiz (poygada: har bir chiroq hamma shaderni og'irlashtiradi)
// dim — kunduzgi trassa: neon nuri deyarli bilinmaydi
function Underglow({ on, color, size, lit, dim }) {
  const mat = useRef()
  const light = useRef()
  const tex = useMemo(makeGlowTexture, [])
  const tmp = useMemo(() => new THREE.Color(), [])

  useFrame((_, dt) => {
    const o = damp(mat.current.opacity, on ? 1 : 0, 5, dt)
    tmp.set(color)
    mat.current.opacity = o
    mat.current.color.copy(tmp).multiplyScalar(dim ? 0.35 : 2.4)
    mat.current.visible = o > 0.003
    if (!light.current) return
    light.current.color.copy(tmp)
    light.current.intensity = o * 3
  })

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.006} renderOrder={3}>
        <planeGeometry args={size} />
        <meshBasicMaterial ref={mat} map={tex} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {lit && <pointLight ref={light} position={[0, 0.12, 0]} distance={4} decay={2} intensity={0} />}
    </group>
  )
}

// single — ikki fara o'rniga o'rtada bitta keng nur (poyga)
function HeadBeams({ on, pos, color, single }) {
  const [x, y, z] = pos
  const left = useRef()
  const right = useRef()
  const targets = useMemo(() => [new THREE.Object3D(), new THREE.Object3D()], [])

  useFrame((_, dt) => {
    for (const l of [left.current, right.current]) if (l) l.intensity = damp(l.intensity, on ? (single ? 90 : 60) : 0, 6, dt)
  })

  if (single)
    return (
      <group>
        <primitive object={targets[0]} position={[0, 0, z - 9]} />
        <spotLight ref={left} position={[0, y, z - 0.7]} target={targets[0]} angle={0.55} penumbra={0.9} distance={30} decay={1.4} intensity={0} color={color} />
      </group>
    )
  return (
    <group>
      <primitive object={targets[0]} position={[-x - 0.3, 0, z - 6]} />
      <primitive object={targets[1]} position={[x + 0.3, 0, z - 6]} />
      <spotLight ref={left} position={[-x, y, z]} target={targets[0]} angle={0.5} penumbra={0.7} distance={14} decay={1.5} intensity={0} color={color} />
      <spotLight ref={right} position={[x, y, z]} target={targets[1]} angle={0.5} penumbra={0.7} distance={14} decay={1.5} intensity={0} color={color} />
    </group>
  )
}

function CabinLight({ on, color, pos }) {
  const ref = useRef()
  const tmp = useMemo(() => new THREE.Color(), [])
  useFrame((_, dt) => {
    ref.current.color.lerp(tmp.set(color), 1 - Math.exp(-dt * 6))
    ref.current.intensity = damp(ref.current.intensity, on ? 0.45 : 0, 5, dt)
  })
  return <pointLight ref={ref} position={pos} distance={1.8} decay={2} intensity={0} />
}

function AoPlane({ url, size }) {
  const ao = useTexture(url)
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.004} renderOrder={2}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={ao} blending={THREE.MultiplyBlending} premultipliedAlpha transparent depthWrite={false} />
    </mesh>
  )
}

/* ───────────── 4. Old bamper to'plami ───────────── */

// byd-kits.glb: ildizida to'plam guruhlari (kit_lip, kit_gt), mesh'lar materiali — rol nomi
const kitCache = new WeakMap()
function prepareKit(kitScene, parts) {
  if (kitCache.has(kitScene)) return kitCache.get(kitScene)
  const trimMeshes = []
  kitScene.traverse((o) => {
    if (!o.isMesh) return
    const role = o.material.name
    if (role === 'kit_trim') trimMeshes.push(o)
    else o.material = role === 'kit_drl' ? parts.kit.drl : parts.kit.black
    o.castShadow = o.receiveShadow = true
  })
  const kit = { groups: kitScene.children, trimMeshes }
  kitCache.set(kitScene, kit)
  return kit
}

// Tanlangan to'plamni mashinaga qo'yadi: detallar asl glTF sahnasi ichiga (masshtab, burilish va
// pasaytirish o'zi qo'llanadi), zavod qismlari "restyle" qilinadi. Olib tashlanganda hammasi qaytadi.
function BumperKit({ cfg, kitId, scene, parts, onShown }) {
  const useStore = useCarStore()
  const { scene: kitScene } = useGLTF(cfg.kits.url + useStore((s) => s.inst ?? ''), DRACO)
  const kit = useMemo(() => prepareKit(kitScene, parts), [kitScene, parts])
  const trim = useStore((s) => s.build.kitTrim)

  useLayoutEffect(() => {
    const spec = cfg.kits.front[kitId]
    scene.add(kitScene)
    for (const g of kit.groups) g.visible = g.name === spec.node
    const restyled = []
    for (const r of spec.restyle ?? [])
      for (const o of findMeshes(scene, { nodes: r.nodes })) {
        restyled.push([o, o.material])
        o.material = parts.kit[r.mat]
      }
    onShown(kitId)
    return () => {
      scene.remove(kitScene)
      for (const [o, m] of restyled) o.material = m
      onShown(null)
    }
  }, [cfg, kitId, scene, kitScene, kit, parts, onShown])

  useLayoutEffect(() => {
    for (const o of kit.trimMeshes) o.material = parts.kit.trims[trim]
  }, [kit, trim, parts])

  return null
}

/* ───────────── 5. Mashina ───────────── */

const modelUrls = (cfg) => [cfg.url, cfg.salon?.url, cfg.steer?.url].filter(Boolean) // tartib muhim: Car birinchi ikkitasini oladi

// race — poyga uchun yengil holat: kam chiroq. Yurishni race/bake.js boshqaradi (raceBody belgili guruhlar)
export function Car({ cfg, race }) {
  const useStore = useCarStore()
  const inst = useStore((s) => s.inst ?? '')
  const [{ scene }, salonGltf] = useGLTF(modelUrls(cfg).map((u) => u + inst), DRACO) // parallel yuklanadi
  const salon = salonGltf?.scene ?? null
  const maxAniso = useThree((s) => s.gl.capabilities.getMaxAnisotropy())
  const parts = useMemo(() => setupCar(scene, salon, cfg, maxAniso), [scene, salon, cfg, maxAniso])

  const finish = useStore((s) => s.build.finish)
  const vinyl = useStore((s) => vinylOf(s.build))
  const vinylColor = useStore((s) => s.build.vinylColor)
  const number = useStore((s) => s.build.plateText.replace(/\D/g, ''))
  const lamp = useStore((s) => lampOf(s.build).color)
  const rimType = useStore((s) => s.build.rim)
  const neon = useStore((s) => s.build.neon)
  const neonColor = useStore((s) => s.build.neonColor)
  const drop = useStore((s) => s.build.drop)
  const lights = useStore(lightsOn)
  const warming = useStore((s) => s.warming)
  const salonColors = useStore((s) => s.build.salon)
  const salonMats = useStore((s) => s.build.salonMat)
  const ambient = useStore((s) => s.build.ambient)
  const ambientColor = useStore((s) => s.build.ambientColor)
  const rimModel = useStore((s) => wheelsOf(s.build, cfg).model)
  const tireD = useStore((s) => wheelsOf(s.build, cfg).tire)
  const kitId = useStore((s) => frontKit(s.build, cfg))
  const [kitShown, setKitShown] = useState(null) // soya to'plam yuklanib bo'lgach qayta hisoblanadi
  const [shown, setShown] = useState({}) // o'rnatilgan detallar { slot: id }
  const onShown = useCallback((slot, id) => setShown((p) => ({ ...p, [slot]: id })), [])
  // bamper nomer joyini yopsa — detal JSON'idagi cars.<id>.plate bilan ko'chiriladi
  const platesOf = useMemo(() => {
    const move = (slot) => PARTS.find((p) => p.id === shown[slot])?.cars[cfg.id]?.plate
    return cfg.plates && { front: { ...cfg.plates.front, ...move('front') }, rear: { ...cfg.plates.rear, ...move('rear') } }
  }, [cfg, shown])
  const plates = useRef()

  // Qoplama turi (darhol almashadi)
  useEffect(() => {
    applyFinish(parts.body, FINISHES[finish])
    applyFinish(parts.kit.trims.paint, FINISHES[finish])
  }, [finish, parts])

  useLayoutEffect(() => parts.paint.vinyl(vinyl, vinylColor, number), [vinyl, vinylColor, number, parts])

  useEffect(() => {
    parts.headOn.emissive.set(lamp)
    parts.kit.drl.emissive.set(lamp)
  }, [lamp, parts])

  useEffect(() => {
    const r = RIMS[rimType]
    parts.rim.metalness = r.metalness
    parts.rim.roughness = r.roughness
    const ours = cfg.rimsAlwaysCustom || rimType !== 'stock'
    for (const s of parts.rimParts) s.o.material = ours ? s.on : s.off
  }, [rimType, parts, cfg])

  // yuklangan disk (slot: rim) turganda zavod disklari yashiriladi
  useLayoutEffect(() => {
    if (parts.wheelKit) parts.wheelKit.setModel(shown.rim ? 'none' : rimModel)
    else for (const s of parts.rimParts) s.o.visible = !shown.rim
  }, [rimModel, shown.rim, parts])

  useEffect(() => {
    for (const l of parts.lamps) {
      l.o.material = lights ? l.on : l.off
      l.o.userData.lamp = l.on.uuid + l.off.uuid // race/bake.js: chirog'i bir xil bo'laklar alohida yig'iladi
    }
  }, [lights, parts])

  // Alohida materialli salon qismlari (Ferrari) — darhol almashadi
  useEffect(() => {
    for (const [zone, z] of Object.entries(parts.swapZones)) applySwap(z.list, z.mat, salonColors[zone] ?? 'stock')
  }, [salonColors, parts])

  // Salon materiali: charm, alkantara, mato... (darhol almashadi)
  useEffect(() => {
    for (const [zone, list] of Object.entries(parts.surfaces)) for (const m of list) setSurface(m, matOf(salonMats, zone))
  }, [salonMats, parts])

  // Rang va podveska — silliq o'tish bilan
  const s = useMemo(
    () => ({ paint: new THREE.Color(), rim: new THREE.Color(), glass: new THREE.Color(), tmp: new THREE.Color(), drop: 0, camber: 0, offset: 0, ...wheelsOf(DEFAULT_BUILD, cfg).stock }),
    [cfg],
  )
  useFrame((_, dt) => {
    const b = useStore.getState().build
    const k = 1 - Math.exp(-dt * 6)

    const open = useStore.getState().doors
    for (const d of parts.doors?.list ?? []) d.pivot.rotation[d.axis ?? 'y'] = damp(d.pivot.rotation[d.axis ?? 'y'], open[d.key] ? d.angle : 0, 3.2, dt)

    if (parts.popup) {
      const { rotation } = parts.popup.lid
      const up = lightsOn(useStore.getState()) ? cfg.popup.angle : 0
      rotation.x = race ? up : damp(rotation.x, up, 4, dt)
    }

    parts.body.color.lerp(s.paint.set(b.paint === 'stock' ? cfg.defaultPaint : b.paint), k)
    parts.kit.trims.paint.color.copy(parts.body.color)
    parts.paint.update(b, k)
    parts.rim.color.lerp(s.rim.set(b.rim === 'custom' ? b.rimColor : RIMS[b.rim].color), k)
    // DRL faralar bilan yonadi
    const drl = parts.kit.drl
    drl.emissiveIntensity = damp(drl.emissiveIntensity, lightsOn(useStore.getState()) ? 7 : 0, 6, dt)
    parts.kit.tail.emissiveIntensity = drl.emissiveIntensity * 0.7
    const v = Math.max(0.004, Math.pow(1 - b.tint, 2.2))
    parts.glass.color.lerp(s.glass.setRGB(v, v, v), k)

    // Salon zonalari (atlas shader): rang va "bo'yalganlik" darajasi silliq o'zgaradi
    for (const zone in parts.layers) {
      let value = b.salon[zone] ?? 'stock'
      // zavod rangi atlasdan emas, bo'yoq bilan beriladigan zonalar (tiniq salon)
      if (value === 'stock' && cfg.cabin?.includes(zone)) value = cfg.zoneStock[zone]
      for (const { u, light } of parts.layers[zone].layers) {
        const amt = light ? u.uLightAmt : u.uBaseAmt
        const col = light ? u.uLight : u.uBase
        if (value !== 'stock') {
          if (amt.value < 0.02) col.value.set(value) // zavod holatidan — to'g'ridan-to'g'ri yangi rangga
          else col.value.lerp(s.tmp.set(value), k)
        }
        amt.value = damp(amt.value, value === 'stock' ? 0 : 1, 6, dt)
      }
      if (value !== 'stock') for (const c of parts.layers[zone].colors) c.lerp(s.tmp.set(value), k)
    }

    s.drop = damp(s.drop, b.drop / 100, 5, dt)
    s.camber = damp(s.camber, b.camber, 5, dt)
    s.offset = damp(s.offset, b.offset / 100, 5, dt)

    // Disk va balon o'lchami; balon kattalashsa, kuzov ham radius farqicha ko'tariladi
    let lift = -s.drop
    if (parts.wheelKit) {
      const w = wheelsOf(b, cfg)
      s.inch = damp(s.inch, w.inch, 6, dt)
      s.tire = damp(s.tire, w.tire, 6, dt)
      const grow = s.tire / w.stock.tire
      parts.wheelKit.resize(s.inch, grow)
      lift += parts.wheelKit.R0 * (grow - 1)
    }

    for (const c of parts.chassis) c.o.position.y = c.baseY + lift
    plates.current.position.y = lift // nomerlar va salon detallari kuzov bilan birga tushadi
    for (const w of parts.wheels) {
      w.o.rotation.set(w.baseRotX, 0, degToRad(s.camber) * (w.left ? -1 : 1))
      w.o.position.x = w.baseX + Math.sign(w.baseX) * s.offset
    }
  })

  // Eshikka bosilsa — o'sha eshik ochiladi/yopiladi (sudrab aylantirish hisobga olinmaydi)
  const onClick = (e) => {
    if (e.delta > 4 || useStore.getState().screen !== 'tune') return
    e.stopPropagation()
    for (let o = e.object; o; o = o.parent) if (o.userData.door) return useStore.getState().toggleDoor(o.userData.door)
  }

  return (
    <group>
      <primitive object={parts.root} userData-raceBody={race} onClick={parts.doors ? onClick : undefined} />
      {race || warming ? null : cfg.ao ? (
        <AoPlane url={cfg.ao} size={cfg.aoSize} />
      ) : (
        // AO teksturasi yo'q modellar uchun — bir marta hisoblanadigan kontakt soya (mashina ko'ringandan keyin: yashirin mashina soya bermaydi)
        <ContactShadows key={`${drop}|${tireD}|${kitShown}|${Object.values(shown).join()}`} position={[0, 0.008, 0]} scale={[2.6, 5.6]} far={1.2} blur={2.2} opacity={0.85} resolution={512} frames={1} />
      )}
      <Underglow on={neon} color={neonColor} size={cfg.neonSize} lit={!race} dim={useStore((s) => s.daylight)} />
      <HeadBeams on={lights} pos={cfg.headlightPos} color={lamp} single={race} />
      {!race && <CabinLight on={ambient} color={ambientColor} pos={cfg.ambientPos} />}
      <group ref={plates} userData-raceBody={race}>
        <LicensePlates cfg={platesOf && { front: platesOf.front }} />
        <OnTail doors={parts.doors}>
          <LicensePlates cfg={platesOf && { rear: platesOf.rear }} />
        </OnTail>
        <CarParts cfg={cfg} parts={parts} findMeshes={findMeshes} onShown={onShown} />
        {parts.cabin && <CabinDetail m={parts.cabin} doors={parts.doors.list.filter((d) => d.key !== 'tail')} steer={cfg.steer} />}
        {cfg.audio && !race && <TrunkAudio />}
      </group>
      {kitId && (
        // to'plam yuklanguncha zavod bamperi ko'rinib turadi
        <Suspense fallback={null}>
          <BumperKit cfg={cfg} kitId={kitId} scene={scene} parts={parts} onShown={setKitShown} />
        </Suspense>
      )}
    </group>
  )
}

useGLTF.preload(modelUrls(CARS[0]), DRACO)
