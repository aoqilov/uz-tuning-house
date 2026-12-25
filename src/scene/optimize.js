import * as THREE from 'three'

// ─────────────────────────────────────────────────────────────────────────────
//  Chizishni yengillashtirish: garaj (Car.jsx, CabinDetail.jsx) va poyga (race/bake.js) uchun umumiy.
// ─────────────────────────────────────────────────────────────────────────────

/** Salon ichi shu qatlamda: asosiy kamera ko'radi (Scene.jsx), poldagi aks va kontakt soya esa chizmaydi. */
export const INNER_LAYER = 1

/** Mashina gabaritidan (metr) salon ichi qutisi */
export const cabinBox = ({ min, max }) =>
  new THREE.Box3(new THREE.Vector3(min.x + 0.24, 0.24, min.z + 0.7), new THREE.Vector3(max.x - 0.24, max.y - 0.06, max.z - 0.35))

/** Tashqaridan ko'rinmaydigan guruh (ref sifatida ham beriladi) */
export const toInner = (group) => void group?.traverse((o) => o.layers.set(INNER_LAYER))

/** Model qismlaridan salon ichida to'liq turganlarini (ok bo'lsa) INNER_LAYER ga o'tkazadi. root — mashina koordinatalarida. */
export function markInner(root, ok) {
  const box = cabinBox(new THREE.Box3().setFromObject(root))
  const b = new THREE.Box3()
  root.traverse((o) => {
    if (!o.isMesh || !ok(o)) return
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    if (box.containsBox(b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld))) o.layers.set(INNER_LAYER)
  })
}

const v = new THREE.Vector3()
const SPACE = { position: 'point', normal: 'dir', tangent: 'dir' }

// list: [{ mesh, matrix }] — bir xil materialli bo'laklar
export function mergeMeshes(list) {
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

/**
 * Qimirlamaydigan mayda qismlar guruhini material bo'yicha bir nechta mesh'ga yig'adi; asllari yashiriladi.
 * Materiallar o'sha-o'sha, ya'ni rang va sirt almashishi ishlayveradi. Qaytaradi: bekor qilish funksiyasi.
 */
export function mergeStatic(group) {
  group.updateWorldMatrix(true, true)
  const inv = group.matrixWorld.clone().invert()
  const sets = new Map()
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.visible) return
    const key = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder].join('|')
    if (!sets.has(key)) sets.set(key, [])
    sets.get(key).push({ mesh: o, matrix: inv.clone().multiply(o.matrixWorld) })
  })
  const undo = []
  for (const list of sets.values()) {
    if (list.length < 2) continue
    const { mesh } = list[0]
    const m = new THREE.Mesh(mergeMeshes(list), mesh.material)
    m.castShadow = mesh.castShadow
    m.receiveShadow = mesh.receiveShadow
    m.renderOrder = mesh.renderOrder
    for (const { mesh: o } of list) o.visible = false
    group.add(m)
    undo.push(() => {
      m.removeFromParent()
      m.geometry.dispose()
      for (const { mesh: o } of list) o.visible = true
    })
  }
  return () => undo.forEach((f) => f())
}
