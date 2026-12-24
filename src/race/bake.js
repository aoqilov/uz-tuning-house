import * as THREE from 'three'

// ─────────────────────────────────────────────────────────────────────────────
//  Poyga uchun mashinani yengillashtirish. Garajda mashina yuzlab bo'lakdan iborat (har birini alohida ochish, bo'yash
//  mumkin). Poygada u o'zgarmaydi: kuzov va har bir g'ildirak material bo'yicha bitta-bittadan mesh'ga yig'iladi.
//  Materiallar o'sha-o'sha (nusxa emas) — rang, vinil, karbon garajdagidek chiqadi.
// ─────────────────────────────────────────────────────────────────────────────

export const INNER_LAYER = 1 // salon ichi: asosiy kamera ko'radi, yo'ldagi aks (reflektor) esa chizmaydi

const v = new THREE.Vector3()
const SPACE = { position: 'point', normal: 'dir', tangent: 'dir' }

// list: [{ mesh, matrix }] — bir xil materialli bo'laklar
function mergeMeshes(list) {
  const names = new Map() // atribut → o'lchami
  for (const { mesh } of list) for (const [k, a] of Object.entries(mesh.geometry.attributes)) names.set(k, Math.max(names.get(k) ?? 0, a.itemSize))
  // faqat ishlatilgan nuqtalar olinadi: ko'p bo'laklar bitta katta nuqtalar ro'yxatini bo'lishadi
  let verts = 0
  let count = 0
  const maps = list.map(({ mesh }) => {
    const g = mesh.geometry
    const n = g.index ? g.index.count : g.attributes.position.count
    const map = new Int32Array(g.attributes.position.count).fill(-1)
    for (let i = 0; i < n; i++) {
      const j = g.index ? g.index.getX(i) : i
      if (map[j] < 0) map[j] = verts++
    }
    count += n
    return map
  })
  const out = new THREE.BufferGeometry()
  for (const [name, size] of names) {
    const arr = new Float32Array(verts * size)
    if (name === 'color') arr.fill(1)
    list.forEach(({ mesh, matrix }, k) => {
      const a = mesh.geometry.attributes[name]
      if (!a) return
      const map = maps[k]
      const nm = SPACE[name] === 'dir' && new THREE.Matrix3().getNormalMatrix(matrix)
      for (let i = 0; i < map.length; i++) {
        const j = map[i]
        if (j < 0) continue
        if (SPACE[name]) {
          v.fromBufferAttribute(a, i)
          if (nm) v.applyMatrix3(nm).normalize()
          else v.applyMatrix4(matrix)
          v.toArray(arr, j * size)
          if (size === 4) arr[j * 4 + 3] = a.itemSize === 4 ? a.getW(i) : 1
        } else for (let c = 0; c < a.itemSize; c++) arr[j * size + c] = a.getComponent(i, c)
      }
    })
    out.setAttribute(name, new THREE.BufferAttribute(arr, size))
  }
  const index = new Uint32Array(count)
  let at = 0
  list.forEach(({ mesh, matrix }, k) => {
    const g = mesh.geometry
    const n = g.index ? g.index.count : g.attributes.position.count
    const flip = matrix.determinant() < 0 // ko'zgu nusxa: uchburchak yo'nalishi teskari
    for (let t = 0; t < n; t += 3)
      for (const c of flip ? [0, 2, 1] : [0, 1, 2]) index[at++] = maps[k][g.index ? g.index.getX(t + c) : t + c]
  })
  out.setIndex(new THREE.BufferAttribute(index, 1))
  return out
}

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
    const key = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, inner].join('|')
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
    out.add(m)
  }
  return out
}

/** holder — <Car> turgan guruh. Ichidagi asl qismlar yashiriladi, o'rniga yig'ilgani qo'yiladi. */
export function bakeCar(holder) {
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

  const size = new THREE.Box3()
  for (const r of roots) size.union(new THREE.Box3().setFromObject(r))
  size.applyMatrix4(inv)
  const inside = new THREE.Box3(new THREE.Vector3(size.min.x + 0.24, 0.24, size.min.z + 0.7), new THREE.Vector3(size.max.x - 0.24, size.max.y - 0.06, size.max.z - 0.35))

  const body = new THREE.Group()
  for (const r of roots) for (const m of [...bakeGroup(r, inv, (o) => isWheel.has(o), inside).children]) body.add(m)
  const rolling = wheels.map((w) => {
    const g = bakeGroup(w, w.matrixWorld.clone().invert(), () => false, null)
    g.rotation.order = w.rotation.order
    return { from: w, to: g, front: w.position.z < 0 }
  })
  const group = new THREE.Group()
  group.name = 'race_car'
  group.add(body, ...rolling.map((r) => r.to))
  for (const r of roots) r.visible = false
  holder.add(group)

  return {
    group,
    // drive: { spinF, spinR, pitch }
    update(drive) {
      body.rotation.x = drive.pitch
      for (const { from, to, front } of rolling) {
        to.position.copy(from.position)
        to.rotation.set(front ? drive.spinF : drive.spinR, 0, from.rotation.z)
      }
    },
    dispose() {
      group.removeFromParent()
      group.traverse((o) => o.isMesh && o.geometry.dispose())
      for (const r of roots) r.visible = true
    },
  }
}
