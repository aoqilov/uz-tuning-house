import * as THREE from 'three'
import { INNER_LAYER, cabinBox, mergeMeshes } from '../scene/optimize'
import { POPUP } from '../scene/popup'
import { wetPaint } from './drops'
import { RAIN_LAYER } from './Rain'

// ─────────────────────────────────────────────────────────────────────────────
//  Poyga uchun mashinani yengillashtirish. Garajda mashina yuzlab bo'lakdan iborat (har birini alohida ochish, bo'yash
//  mumkin). Poygada u o'zgarmaydi: kuzov va har bir g'ildirak material bo'yicha bitta-bittadan mesh'ga yig'iladi.
//  Materiallar o'sha-o'sha (nusxa emas) — rang, vinil, karbon garajdagidek chiqadi. Faqat yomg'irda kuzov va oyna
//  materiallaridan tomchili nusxa olinadi (drops.js).
// ─────────────────────────────────────────────────────────────────────────────

const shown = (o, top) => {
  for (let p = o; p && p !== top; p = p.parent) if (!p.visible) return false
  return true
}

function bakeGroup(source, toLocal, skip, inside) {
  const sets = new Map()
  source.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || !o.material.visible || !shown(o, source.parent) || skip(o)) return
    const g = o.geometry
    if (!g.attributes.position || (g.index && !g.index.count)) return
    if (!g.boundingBox) g.computeBoundingBox()
    const matrix = toLocal.clone().multiply(o.matrixWorld)
    const inner = inside ? inside.containsBox(g.boundingBox.clone().applyMatrix4(matrix)) : false
    const key = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, inner, o.userData.lamp].join('|')
    if (!sets.has(key)) sets.set(key, { mesh: o, inner, list: [] })
    sets.get(key).list.push({ mesh: o, matrix })
  })
  const out = new THREE.Group()
  for (const { mesh, inner, list } of sets.values()) {
    const m = new THREE.Mesh(mergeMeshes(list), mesh.material)
    m.name = mesh.material.name
    m.castShadow = mesh.castShadow && !inner
    m.receiveShadow = mesh.receiveShadow
    m.renderOrder = mesh.renderOrder
    if (inner) m.layers.set(INNER_LAYER)
    if (mesh.userData.lamp) m.userData.lampOf = mesh // chiroq yonsa-o'chsa, materiali asl qismdan olinadi (update)
    out.add(m)
  }
  return out
}

/** holder — <Car> turgan guruh. Ichidagi asl qismlar yashiriladi, o'rniga yig'ilgani qo'yiladi. wet — yomg'ir tomchilari bilan. */
export function bakeCar(holder, wet) {
  holder.updateWorldMatrix(true, true)
  const inv = holder.matrixWorld.clone().invert()
  const wheels = []
  const roots = [] // yashiriladigan asl guruhlar (Car.jsx: raceBody belgisi)
  holder.traverse((o) => {
    if (/^wheel_[fr][lr]$/.test(o.name)) wheels.push(o)
    if (o.userData.raceBody) roots.push(o)
  })
  const isWheel = new Set()
  for (const w of wheels) w.traverse((o) => isWheel.add(o))
  // yashirin faralar (RX-7) alohida yig'iladi: chiroq yonsa-o'chsa, buriladi
  const lid = holder.getObjectByName(POPUP)
  const isLid = new Set()
  lid?.traverse((o) => isLid.add(o))

  const size = new THREE.Box3()
  for (const r of roots) size.union(new THREE.Box3().setFromObject(r))
  size.applyMatrix4(inv)
  const inside = cabinBox(size)

  const body = new THREE.Group()
  for (const r of roots) for (const m of [...bakeGroup(r, inv, (o) => isWheel.has(o) || isLid.has(o), inside).children]) body.add(m)
  const rolling = wheels.map((w) => {
    const g = bakeGroup(w, w.matrixWorld.clone().invert(), () => false, null)
    g.rotation.order = w.rotation.order
    return { from: w, to: g, front: w.position.z < 0 }
  })
  const lidTo = lid ? bakeGroup(lid, lid.matrixWorld.clone().invert(), () => false, null) : null
  const shells = [...body.children, ...(lidTo?.children ?? [])]
  if (lidTo) body.add(lidTo)
  const lamps = shells.filter((m) => m.userData.lampOf)
  const soaked = new Map()
  if (wet)
    for (const m of shells) {
      if (!m.material.isMeshPhysicalMaterial || m.userData.lampOf || m.layers.mask === 1 << INNER_LAYER) continue
      if (!soaked.has(m.material)) soaked.set(m.material, wetPaint(m.material))
      m.material = soaked.get(m.material)
    }
  const group = new THREE.Group()
  group.name = 'race_car'
  group.add(body, ...rolling.map((r) => r.to))
  if (wet)
    // mayda qismlar (bolt, tirqish, belgi) nam yo'ldagi aksga chizilmaydi: bilinmaydi, lekin kadr ancha tezlashadi
    group.traverse((o) => {
      if (!o.isMesh || o.userData.lampOf || o.layers.mask !== 1) return
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
      if (o.geometry.boundingSphere.radius < 0.3) o.layers.set(RAIN_LAYER)
    })
  for (const r of roots) r.visible = false
  holder.add(group)

  return {
    group,
    // drive: { spinF, spinR, pitch }
    update(drive) {
      body.rotation.x = drive.pitch
      for (const m of lamps) m.material = m.userData.lampOf.material
      if (lidTo) {
        lidTo.position.copy(lid.position).add(lid.parent.position)
        lidTo.rotation.x = lid.rotation.x
      }
      for (const { from, to, front } of rolling) {
        to.position.copy(from.position)
        to.rotation.set(front ? drive.spinF : drive.spinR, 0, from.rotation.z)
      }
    },
    dispose() {
      group.removeFromParent()
      soaked.forEach((m) => m.dispose())
      group.traverse((o) => o.isMesh && o.geometry.dispose())
      for (const r of roots) r.visible = true
    },
  }
}
