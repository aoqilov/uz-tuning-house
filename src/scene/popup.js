import * as THREE from 'three'

// ─────────────────────────────────────────────────────────────────────────────
//  Yashirin faralar (RX-7): chiroq yonganda ko'tariladi. Mashinada — popup: { mats, pivot: [y, z], angle } (data.js):
//  mats — birga buriladigan qismlar materiali, pivot — burilish o'qi (metr, zavod holatida), angle — ko'tarilish burchagi (radian).
// ─────────────────────────────────────────────────────────────────────────────

export const POPUP = 'popup_lid' // race/bake.js shu nom bilan topadi

/** Ko'tariladigan qismlarni bitta o'qli guruhga yig'adi. Qaytaradi: { group — kuzov bilan birga ko'chadi, lid — buriladi } */
export function buildPopup(root, meshes, { pivot: [y, z] }) {
  const group = new THREE.Group()
  const lid = new THREE.Group()
  lid.name = POPUP
  lid.position.set(0, y, z)
  group.add(lid)
  root.add(group)
  group.updateMatrixWorld(true)
  for (const m of meshes) lid.attach(m)
  return { group, lid }
}
