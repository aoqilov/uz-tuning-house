import { Component, Suspense, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { useCarStore } from '../store'
import { activeParts } from '../parts'
import { boxUV } from './cabin'

// ─────────────────────────────────────────────────────────────────────────────
//  Qo'shimcha detallar (src/parts/list/<id>.json). Koordinatalar — mashinaniki:
//  metr, oldi −Z, chap −X, yer y=0. Disk (slot: rim) — g'ildirak markazidan, tashqarisi +X.
// ─────────────────────────────────────────────────────────────────────────────

const DRACO = '/draco/'
const rad = THREE.MathUtils.degToRad

const roleMaterial = (role, parts, trim) =>
  ({ trim: parts.kit.trims[trim], rim: parts.rim, glass: parts.glass })[role] ?? parts.kit.trims[role] ?? parts.kit[role]

// GLB nusxasi: joylashuv (fit), ko'zgu nusxa va rollar bo'yicha materiallar
function buildPart(scene, part, parts, place) {
  const { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, mirror } = place.fit ?? {}
  const root = new THREE.Group()
  root.name = `part_${part.id}`
  const inner = new THREE.Group()
  inner.position.set(...pos)
  inner.rotation.set(...rot.map(rad))
  inner.scale.setScalar(scale)
  inner.add(scene.clone(true))
  root.add(inner)
  root.updateMatrixWorld(true)

  const roles = part.materials ?? {}
  const trimMeshes = []
  root.traverse((o) => {
    if (!o.isMesh) return
    const role = roles[o.material.name] ?? roles['*'] ?? 'original'
    o.castShadow = o.receiveShadow = true
    if (!o.geometry.attributes.normal) (o.geometry = o.geometry.clone()).computeVertexNormals()
    if (role === 'original') return
    if (role === 'trim' || role === 'carbon') {
      o.geometry = o.geometry.clone()
      boxUV(o, 'uv') // karbon to'qimasi metrda — yuklangan modelning UV'si har xil bo'ladi
    }
    const both = o.material.side === THREE.DoubleSide
    const mats = role === 'trim' ? Object.values(parts.kit.trims) : [roleMaterial(role, parts)]
    if (both) for (const m of mats) if (m.side !== THREE.DoubleSide) (m.side = THREE.DoubleSide), (m.needsUpdate = true)
    if (role === 'trim') (o.userData.trim = true), trimMeshes.push(o)
    else o.material = mats[0]
  })
  if (mirror) {
    const twin = new THREE.Group()
    twin.scale.x = -1
    twin.add(inner.clone(true))
    twin.traverse((o) => o.isMesh && o.userData.trim && trimMeshes.push(o))
    root.add(twin)
  }
  return { root, trimMeshes }
}

// Zavod qismini vaqtincha olib tashlash. box: [[min], [max]] — faqat shu quti ichidagi uchburchaklar
function hideStock(parts, specs, findMeshes) {
  const undo = []
  const wheels = new Set()
  for (const w of parts.wheels) w.o.traverse((o) => wheels.add(o))
  // quti zavod holatida o'lchangan: kuzov tushirilmagan, eshiklar yopiq
  const saved = [
    ...parts.chassis.map((c) => [c.o.position, 'y', c.o.position.y, c.baseY]),
    ...(parts.doors?.list ?? []).map((d) => [d.pivot.rotation, d.axis ?? 'y', d.pivot.rotation[d.axis ?? 'y'], 0]),
  ]
  for (const [o, k, , rest] of saved) o[k] = rest
  parts.root.updateMatrixWorld(true)
  const toCar = parts.root.matrixWorld.clone().invert() // poygada mashina markazda turmaydi, quti esa mashina koordinatalarida
  const v = new THREE.Vector3()
  for (const spec of specs) {
    const box = spec.box && new THREE.Box3(new THREE.Vector3(...spec.box[0]), new THREE.Vector3(...spec.box[1]))
    for (const o of findMeshes(parts.root, spec)) {
      if (wheels.has(o)) continue
      if (!box) {
        const was = o.visible
        o.visible = false
        undo.push(() => (o.visible = was))
        continue
      }
      const g = o.geometry
      const pos = g.attributes.position
      const idx = g.index?.array
      const n = idx ? idx.length : pos.count
      const keep = []
      const c = new THREE.Vector3()
      for (let t = 0; t < n; t += 3) {
        const tri = idx ? [idx[t], idx[t + 1], idx[t + 2]] : [t, t + 1, t + 2]
        c.set(0, 0, 0)
        for (const i of tri) c.add(v.fromBufferAttribute(pos, i))
        if (!box.containsPoint(c.divideScalar(3).applyMatrix4(o.matrixWorld).applyMatrix4(toCar))) keep.push(...tri)
      }
      if (keep.length === n) continue
      const cut = new THREE.BufferGeometry()
      for (const name in g.attributes) cut.setAttribute(name, g.attributes[name])
      cut.setIndex(keep)
      o.geometry = cut
      undo.push(() => ((o.geometry = g), cut.dispose()))
    }
  }
  for (const [o, k, now] of saved) o[k] = now
  return () => undo.reverse().forEach((f) => f())
}

function BodyPart({ part, place, parts, findMeshes, onShown }) {
  const useStore = useCarStore()
  const { scene } = useGLTF(part.url, DRACO)
  const built = useMemo(() => buildPart(scene, part, parts, place), [scene, part, parts, place])
  const trim = useStore((s) => s.build.partTrim[part.slot])

  useLayoutEffect(() => {
    for (const o of built.trimMeshes) o.material = parts.kit.trims[trim] ?? parts.kit.trims.carbon
  }, [built, trim, parts])

  useLayoutEffect(() => {
    const undo = place.hide?.length ? hideStock(parts, place.hide, findMeshes) : null
    // restyle: zavod qismini boshqa materialga o'tkazish (masalan, xrom → qora)
    const restyled = []
    for (const r of place.restyle ?? [])
      for (const o of findMeshes(parts.root, r)) {
        restyled.push([o, o.material])
        o.material = parts.kit[r.mat]
      }
    onShown(part.slot, part.id)
    return () => {
      for (const [o, m] of restyled.reverse()) o.material = m
      undo?.()
      onShown(part.slot, null)
    }
  }, [part, place, parts, findMeshes, onShown])

  return <primitive object={built.root} />
}

function RimPart({ part, place, parts, onShown }) {
  const { scene } = useGLTF(part.url, DRACO)
  const sets = useMemo(
    () =>
      parts.wheels.map((w) => {
        const { root } = buildPart(scene, part, parts, place)
        root.scale.x = w.left ? -1 : 1
        return { w, root }
      }),
    [scene, part, parts, place],
  )
  useLayoutEffect(() => {
    for (const { w, root } of sets) w.o.add(root)
    onShown('rim', part.id)
    return () => {
      for (const { w, root } of sets) w.o.remove(root)
      onShown('rim', null)
    }
  }, [sets, part, onShown])
  // disk o'lchami (R17–R22) o'zgarsa — radial masshtab
  useFrame(() => {
    const k = parts.wheelKit?.k ?? 1
    for (const { root } of sets) root.scale.y = root.scale.z = k
  })
  return null
}

// Orqa eshikka mahkamlangan narsalar (davlat raqami, spoyler) eshik ochilganda u bilan ko'tariladi
export function OnTail({ doors, children }) {
  const tail = doors?.list.find((d) => d.key === 'tail')
  const ref = useRef()
  useFrame(() => tail && ref.current.rotation.copy(tail.pivot.rotation))
  if (!tail) return children
  const p = tail.pivot.position.toArray()
  return <group ref={ref} position={p}><group position={p.map((n) => -n)}>{children}</group></group>
}

// Bitta buzuq fayl butun saytni to'xtatmasin: zavod qismi joyida qoladi
class Guard extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(e) {
    console.error(`Detal yuklanmadi: ${this.props.id} — ${e.message}`)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function CarParts({ cfg, parts, findMeshes, onShown }) {
  const useStore = useCarStore()
  const build = useStore((s) => s.build)
  return activeParts(build, cfg).map((part) => {
    const Part = part.slot === 'rim' ? RimPart : BodyPart
    return (
      <Guard key={part.id} id={part.id}>
        <Suspense fallback={null}>
          {part.slot === 'spoiler' ? (
            <OnTail doors={parts.doors}><Part part={part} place={part.cars[cfg.id]} parts={parts} findMeshes={findMeshes} onShown={onShown} /></OnTail>
          ) : (
            <Part part={part} place={part.cars[cfg.id]} parts={parts} findMeshes={findMeshes} onShown={onShown} />
          )}
        </Suspense>
      </Guard>
    )
  })
}
