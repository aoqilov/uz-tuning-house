import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { seatGeometries } from './seatGeometry'

// BYD o'rindiqlari (geometriya — seatGeometry.js, sirt materiallari — surfaces.js)

const _o = new THREE.Object3D()
const thread = new THREE.CapsuleGeometry(0.00065, 0.0038, 2, 5)

function Threads({ items, m }) {
  const ref = useRef()
  useLayoutEffect(() => {
    items.forEach(([p, t], i) => {
      _o.position.copy(p)
      _o.quaternion.setFromUnitVectors(_o.up, t)
      _o.updateMatrix()
      ref.current.setMatrixAt(i, _o.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  }, [items])
  return <instancedMesh ref={ref} args={[thread, m, items.length]} frustumCulled={false} />
}

const boxes = new Map()
function Box({ s, p, m, r = 0.004, ...rest }) {
  const k = [...s, r].join()
  if (!boxes.has(k)) boxes.set(k, new RoundedBoxGeometry(...s, 3, r))
  return <mesh geometry={boxes.get(k)} position={p} material={m} castShadow receiveShadow {...rest} />
}
const post = new THREE.CylinderGeometry(0.0055, 0.0055, 0.09, 16)

// Old o'rindiq yonidagi plastik qoplama va tugmalar, ostidagi asos, kamar qulfi. side: −1 chap, 1 o'ng (tashqi tomon)
function FrontTrim({ side, m }) {
  return (
    <group>
      <Box s={[0.44, 0.12, 0.44]} p={[0, 0.655, -0.2]} m={m.matte} r={0.02} />
      <Box s={[0.34, 0.22, 0.34]} p={[0, 0.5, -0.2]} m={m.matte} r={0.02} />
      {[-0.19, 0.19].map((x) => <Box key={x} s={[0.035, 0.24, 0.5]} p={[x, 0.485, -0.2]} m={m.hub} r={0.008} />)}
      <Box s={[0.026, 0.066, 0.4]} p={[side * 0.264, 0.738, -0.19]} m={m.hub} r={0.012} />
      <Box s={[0.008, 0.013, 0.085]} p={[side * 0.279, 0.75, -0.25]} m={m.metal} r={0.0035} />
      <Box s={[0.008, 0.05, 0.014]} p={[side * 0.279, 0.752, -0.17]} m={m.metal} r={0.0035} rotation-x={-0.25} />
      <group position={[-side * 0.288, 0.835, 0.03]} rotation-x={0.25}>
        <Box s={[0.018, 0.12, 0.03]} p={[0, -0.03, 0]} m={m.matte} r={0.006} />
        <Box s={[0.022, 0.05, 0.038]} p={[0, 0.03, 0]} m={m.hub} r={0.005} />
        <Box s={[0.012, 0.004, 0.024]} p={[0, 0.055, 0]} m={m.belt} r={0.0015} />
      </group>
    </group>
  )
}

export function Seats({ m }) {
  const sets = useMemo(seatGeometries, [])
  return sets.map((s, i) =>
    s.x.map((x) => (
      <group key={`${i}${x}`} position-x={x}>
        {s.main.map((g) => <mesh key={g.uuid} geometry={g} material={m.seat} castShadow receiveShadow />)}
        {s.insert.map((g) => <mesh key={g.uuid} geometry={g} material={m.insert} castShadow receiveShadow />)}
        {s.pipe.map((g) => <mesh key={g.uuid} geometry={g} material={m.piping} receiveShadow />)}
        <Threads items={s.threads} m={m.stitch} />
        {i === 0 ? (
          <FrontTrim side={Math.sign(x)} m={m} />
        ) : (
          [-0.05, 0.05].map((k) => <mesh key={k} geometry={post} material={m.metal} position={[k, 1.32, 1.184]} castShadow />)
        )}
      </group>
    )),
  )
}
