import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, useProgress } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CARS, VIEWS } from '../data'
import { Car } from '../scene/Car'
import { texture } from '../scene/NightStreet'
import { CarStore, useActiveCar, useStore } from '../store'
import { INNER_LAYER, bakeCar } from './bake'
import { createEngines, raceSfx } from './engine'
import { live, onRace, tick, useRace } from './race'
import { LANE, RaceLights, SKY, Track } from './Track'

// ─────────────────────────────────────────────────────────────────────────────
//  Poyga sahnasi: yo'lak, ikki mashina, kamera, tutun va nitro alangasi. Scene.jsx dagi Canvas ichida,
//  garaj o'rniga qo'yiladi (screen === 'race'). Fizika — sim.js, holat — race.js.
// ─────────────────────────────────────────────────────────────────────────────

const { damp, lerp, clamp } = THREE.MathUtils
const _v = new THREE.Vector3()
const _o = new THREE.Object3D()
const _c = new THREE.Color()
const lengthOf = (car) => car.normalize?.length ?? 4.53
// mashina markazining z koordinatasi: old bamperi startda z = 0 da turadi
const zOf = (car, x) => lengthOf(car) / 2 + 0.25 - x

// Fizika birinchi navbatda hisoblanadi: qolgan hamma useFrame shu kadrdagi holatni o'qiydi
function Clock() {
  useFrame((_, dt) => tick(dt))
  return null
}

// baked[index] — Warmup yig'ib qo'ygan yengil mashina (bake.js)
function Racer({ index, car, x, baked, solid }) {
  const ref = useRef()
  const drive = live.view[index]
  useFrame(() => {
    ref.current.position.set(x, 0, zOf(car, drive.x))
    baked.current[index]?.update(drive)
  })
  useLayoutEffect(() => {
    ref.current.position.set(x, 0, zOf(car, drive.x))
    ref.current.updateMatrixWorld()
  }, [car, x, drive])
  return (
    <group ref={ref} name={`racer_${index}`}>
      <Car cfg={car} race />
      <Flames index={index} car={car} />
      {solid && <ContactShadows position={[0, 0.008, 0]} scale={[2.8, 5.8]} far={1.2} blur={2.2} opacity={0.9} resolution={512} frames={1} />}
    </group>
  )
}

// Startga tayyorlash. Ikkala model (detallari bilan) yuklanib bo'lgach: 1) mashinalar yengillashtiriladi (bake.js);
// 2) shaderlar yashirin holda, hammasi birdaniga yig'iladi — aks holda birinchi kadrda sahifa bir necha soniya qotadi;
// 3) mashinalar ko'rinadi va "Boshlash" ochiladi.
const SETTLE = 1.2 // s — rang, disk o'lchami va podveska silliq o'tib bo'lsin (Car.jsx)
function Warmup({ cars, baked, onSolid }) {
  const { gl, scene, camera } = useThree()
  const s = useRef({ step: 'load', t: 0 })
  useLayoutEffect(() => {
    const group = cars.current
    const list = baked.current
    group.visible = false
    s.current = { step: 'load', t: 0 }
    return () => {
      s.current.step = 'off'
      group.visible = true
      list.forEach((b) => b?.dispose())
      list.length = 0
      onSolid(false)
    }
  }, [cars, baked, onSolid])
  useFrame((_, dt) => {
    const st = s.current
    if (st.step !== 'load' || !scene.environment) return
    st.t = useProgress.getState().active ? 0 : st.t + Math.min(dt, 0.05)
    if (st.t < SETTLE) return
    st.step = 'compile'
    const group = cars.current
    for (const i of [0, 1]) baked.current[i] = bakeCar(group.getObjectByName(`racer_${i}`)) // massiv o'sha: tozalashda shu ro'yxat o'chiriladi
    // shader varianti chizish joyiga bog'liq: Effects ham oraliq buferga chizadi
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
    const was = gl.getRenderTarget()
    group.visible = true
    gl.setRenderTarget(target)
    const job = gl.compileAsync(scene, camera)
    gl.setRenderTarget(was)
    group.visible = false
    target.dispose()
    job.catch(() => {}).then(() => {
      if (s.current !== st || st.step !== 'compile') return
      st.step = 'done'
      group.visible = true
      onSolid(true)
      // birinchi haqiqiy kadr (teksturalar xotiraga chiqadi) poygaga tushmasin
      setTimeout(() => s.current === st && st.step === 'done' && useRace.getState().setReady(true), 350)
    })
  })
  return null
}

/* ── Nitro alangasi va almashtirishdagi "paq" ── */

const flameTexture = () =>
  texture(64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, h, 0, 0)
    gr.addColorStop(0, 'rgba(255,255,255,1)')
    gr.addColorStop(0.35, 'rgba(255,255,255,0.45)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
  })
const BLUE = new THREE.Color(1.1, 2.4, 7)
const ORANGE = new THREE.Color(7, 2.6, 0.6)

function Flames({ index, car }) {
  const mesh = useRef()
  const pop = useRef(0)
  const tex = useMemo(flameTexture, [])
  const cones = useMemo(
    () => mergeGeometries([-0.52, 0.52].map((x) => new THREE.ConeGeometry(0.08, 1, 16, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2).translate(x, 0, 0))),
    [],
  )
  useEffect(() => () => (tex.dispose(), cones.dispose()), [tex, cones])
  useEffect(
    () =>
      onRace((name, q) => {
        const voice = (index ? live.rival : live.you)?.spec.voice
        if (voice?.cyl && ((index === 0 && name === 'shift' && q === 'zor') || (index === 1 && name === 'rivalShift'))) pop.current = 1
      }),
    [index],
  )
  useFrame((_, dt) => {
    const n = live.view[index].nos
    pop.current = Math.max(0, pop.current - dt * 7)
    const blue = n > pop.current * 0.5
    const k = blue ? n : pop.current * 0.5
    const flick = 0.75 + Math.random() * 0.5
    const m = mesh.current.material
    mesh.current.scale.z = Math.max(0.001, k * flick * 1.1)
    m.opacity = Math.min(1, k * 1.2)
    m.color.copy(blue ? BLUE : ORANGE)
  })
  const z = (car.plates?.rear.z ?? lengthOf(car) / 2) - 0.02
  return (
    <group position={[0, 0.33, z]}>
      <mesh ref={mesh} geometry={cones} renderOrder={4}>
        <meshBasicMaterial map={tex} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  )
}

/* ── Shina tutuni: bitta InstancedMesh, qo'shuvchi aralashtirish (so'ngani — qora, ya'ni ko'rinmaydi) ── */

const PUFFS = 90
const puffTexture = () =>
  texture(128, 128, (g, S) => {
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4
      const [x, y, R] = [S / 2 + Math.cos(a) * S * 0.16, S / 2 + Math.sin(a) * S * 0.16, S * (0.2 + (i % 4) * 0.035)]
      const gr = g.createRadialGradient(x, y, 0, x, y, R)
      gr.addColorStop(0, 'rgba(255,255,255,0.2)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = gr
      g.fillRect(0, 0, S, S)
    }
  })

function Smoke({ cars }) {
  const ref = useRef()
  const tex = useMemo(puffTexture, [])
  const pool = useMemo(() => Array.from({ length: PUFFS }, () => ({ life: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), size: 1, k: 0, spin: 0 })), [])
  const next = useRef(0)
  const debt = useRef([0, 0])
  useEffect(() => () => tex.dispose(), [tex])
  useFrame(({ camera }, dt) => {
    ;[live.you, live.rival].forEach((r, i) => {
      if (!r?.launched || r.finish !== null) return
      const { slip, x } = live.view[i]
      if (slip < 0.05 || r.v > 40) return
      debt.current[i] += dt * 46 * Math.min(1, slip * 1.6)
      for (; debt.current[i] > 1; debt.current[i]--) {
        const q = pool[next.current++ % PUFFS]
        const front = r.spec.drive === 'fwd' || (r.spec.drive === 'awd' && Math.random() < 0.5)
        q.life = 0
        q.k = 0.35 + slip * 0.65
        q.size = 0.5 + Math.random() * 0.4
        q.spin = Math.random() * 6
        q.p.set((i ? -LANE : LANE) + (Math.random() < 0.5 ? -0.82 : 0.82) + (Math.random() - 0.5) * 0.2, 0.18, zOf(cars[i], x) + (front ? -1.3 : 1.5))
        q.v.set((Math.random() - 0.5) * 0.9, 0.5 + Math.random() * 0.7, 1.6 + Math.random() * 2 - r.v * 0.25)
      }
    })
    pool.forEach((q, i) => {
      q.life = Math.min(1, q.life + dt * 0.62)
      q.p.addScaledVector(q.v, dt)
      q.v.multiplyScalar(1 - dt * 1.6)
      const s = q.life < 1 ? q.size * (0.7 + q.life * 3.4) : 0
      _o.position.copy(q.p)
      _o.position.y += s * 0.22
      _o.quaternion.copy(camera.quaternion)
      _o.rotateZ(q.spin + q.life)
      _o.scale.setScalar(s)
      _o.updateMatrix()
      ref.current.setMatrixAt(i, _o.matrix)
      ref.current.setColorAt(i, _c.setScalar(0.34 * q.k * (1 - q.life) ** 1.5))
    })
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.instanceColor.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, PUFFS]} frustumCulled={false} renderOrder={4}>
      <planeGeometry />
      <meshBasicMaterial map={tex} transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
    </instancedMesh>
  )
}

/* ── Tezlik chiziqlari: 160 km/soatdan keyin va nitroda ── */

const STREAKS = 46
function Streaks() {
  const ref = useRef()
  const list = useMemo(
    () =>
      Array.from({ length: STREAKS }, (_, i) => {
        const a = i * 2.399
        const r = 3 + ((i * 7) % 11) * 0.36
        return { x: Math.cos(a) * r * 1.5, y: Math.abs(Math.sin(a)) * r * 0.75 + 0.25, z: -((i * 37) % 60), l: 1.6 + ((i * 3) % 5) * 0.5 }
      }),
    [],
  )
  const k = useRef(0)
  useFrame(({ camera }, dt) => {
    const { v, nos } = live.view[0]
    const on = useRace.getState().phase === 'run' ? clamp((v - 42) / 40, 0, 0.7) + nos * 0.45 : 0
    k.current = damp(k.current, on, 5, dt)
    ref.current.visible = k.current > 0.01
    list.forEach((s, i) => {
      s.z += v * dt * 1.15
      if (s.z > -7) s.z -= 60 // kameraga juda yaqinlari qo'pol "tayoq" bo'lib ko'rinadi
      _o.position.set(camera.position.x + s.x, s.y, camera.position.z + s.z)
      _o.rotation.set(0, 0, 0)
      _o.scale.set(0.012, 0.012, s.l * (1 + v / 40))
      _o.updateMatrix()
      ref.current.setMatrixAt(i, _o.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.material.color.setRGB(0.34, 0.42, 0.56).multiplyScalar(k.current)
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, STREAKS]} frustumCulled={false} renderOrder={5}>
      <boxGeometry />
      <meshBasicMaterial transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
    </instancedMesh>
  )
}

/* ── Yorug'lik: soya faqat mashinalar atrofida, ular bilan birga yuradi ── */

function RaceSun({ car }) {
  const ref = useRef()
  const target = useMemo(() => new THREE.Object3D(), [])
  useFrame(() => {
    const z = zOf(car, live.view[0].x)
    target.position.set(0, 0, z)
    target.updateMatrixWorld()
    ref.current.position.set(-3.2, 11, z + 4)
  })
  return (
    <>
      <primitive object={target} />
      <directionalLight ref={ref} target={target} color="#dfe6ff" intensity={2.1} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={3}>
        <orthographicCamera attach="shadow-camera" args={[-7, 7, 7, -7, 0.5, 26]} />
      </directionalLight>
    </>
  )
}

/* ── Kamera ── 0 — orqadan, 1 — kapot ustidan, 2 — yondan. C tugmasi bilan almashadi ── */

// Kapotning orqa cheti [y, z]: panel quti (box) yoki kontur (outline, balandliksiz) bilan berilgan bo'lishi mumkin
function hoodEnd({ panels, vinylY }) {
  const { box, outline } = panels?.hood ?? {}
  if (box) return [box[1][1], box[1][2]]
  return [(vinylY?.[1] ?? 1) + 0.08, outline ? Math.max(...outline.map((p) => p[1])) - 0.35 : -1.1] // oyna tagidagi qora yo'l kadrga tushmasin
}

function RaceCamera({ car }) {
  const camera = useThree((s) => s.camera)
  const s = useMemo(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 45, back: 6, blend: 1, phase: null, orbit: 0, shake: 0, from: new THREE.Vector3(), lookFrom: new THREE.Vector3() }), [])

  useLayoutEffect(() => {
    const was = { near: camera.near, far: camera.far, fov: camera.fov }
    camera.near = 0.25
    camera.far = 1400
    camera.layers.enable(INNER_LAYER)
    camera.updateProjectionMatrix()
    return () => {
      camera.layers.disable(INNER_LAYER)
      Object.assign(camera, was)
      camera.up.set(0, 1, 0)
      camera.position.set(...VIEWS.intro.pos)
      camera.updateProjectionMatrix()
    }
  }, [camera])

  useFrame(({ clock }, dt) => {
    const { phase, camera: mode } = useRace.getState()
    const me = live.view[0]
    const x = LANE
    const z = zOf(car, me.x)
    const L = lengthOf(car)
    const t = clock.elapsedTime
    // bosqich almashsa — eski joydan yangisiga silliq o'tadi (yurayotgan mashinaga nisbatan)
    const key = phase === 'count' || phase === 'run' ? `drive${mode}` : phase
    if (s.phase !== key) {
      if (s.phase !== null) {
        s.from.copy(s.pos)
        s.lookFrom.copy(s.look)
        s.blend = 0
      }
      s.phase = key
      s.orbit = 0
    }
    let fov = 45
    const pos = _v
    const look = s.look
    const done = live.you?.finish != null
    if (phase === 'setup') {
      const a = Math.sin(t * 0.16) * 0.34
      pos.set(0.6 + Math.sin(a) * 8.6, 1.35 + Math.sin(t * 0.11) * 0.2, -Math.cos(a) * 8.2)
      look.set(1.5, 0.75, L / 2) // chapda panel: mashinalar o'ngroqda
    } else if (phase === 'result') {
      s.orbit += dt * 0.22
      const a = 2.5 + s.orbit
      pos.set(x + Math.sin(a) * 6.6, 1.5, z + Math.cos(a) * 6.6)
      // panel chapda — mashina ekranning o'ng yarmida turadi
      look.set(x - Math.cos(a) * 1.7, 0.75, z + Math.sin(a) * 1.7)
      fov = 44
    } else {
      s.back = damp(s.back, 6.3 + clamp(me.a * 0.09, -0.5, 0.75) + me.nos * 0.7, 3.2, dt)
      if (mode === 1) {
        const [hy, hz] = hoodEnd(car)
        pos.set(x, hy + 0.24, z + hz - 0.15)
        look.set(x - 0.25, hy + 0.05, z - 14)
        fov = 58 + clamp(me.v / 80, 0, 1) * 18 + me.nos * 6
      } else if (mode === 2) {
        pos.set(x + 4.0, 1.1, z - 3.4)
        look.set(-0.5, 0.75, z + 0.4)
        fov = 56 + me.nos * 5
      } else {
        pos.set(x - 1.15, 1.95, z + s.back)
        look.set(x - 1.45, 0.95, z - 7)
        fov = 47 + clamp(me.v / 80, 0, 1) * 21 + me.nos * 7
      }
      if (done) fov -= 6
      // tezlikda va nitroda yengil titrash
      const k = clamp((me.v - 25) / 60, 0, 1) * 0.011 + me.nos * 0.012 + me.slip * 0.01
      s.shake = damp(s.shake, k, 6, dt)
      pos.x += Math.sin(t * 47) * s.shake
      pos.y += Math.sin(t * 61 + 1) * s.shake
    }
    s.pos.copy(pos)
    if (s.blend < 1) {
      s.blend = Math.min(1, s.blend + dt * (phase === 'count' ? 0.75 : 1.1))
      const e = s.blend * s.blend * (3 - 2 * s.blend)
      camera.position.lerpVectors(s.from, pos, e)
      camera.lookAt(_v.lerpVectors(s.lookFrom, look, e))
      s.pos.copy(camera.position)
    } else {
      camera.position.copy(pos)
      camera.lookAt(look)
    }
    s.fov = damp(s.fov, fov, 4, dt)
    // tor oynada ikkala mashina ham sig'sin
    const f = camera.aspect < 1.3 ? s.fov * lerp(1, 1.35, clamp((1.3 - camera.aspect) / 0.7, 0, 1)) : s.fov
    if (Math.abs(camera.fov - f) > 0.005) {
      camera.fov = f
      camera.updateProjectionMatrix()
    }
  })
  return null
}

/* ── Tovush ── */

function RaceAudio() {
  const engines = useMemo(createEngines, [])
  useEffect(() => {
    const off = onRace((name, data) => {
      if (name === 'beep' || name === 'go') raceSfx(name)
      else if (name === 'shift') raceSfx(data === 'zor' ? 'perfect' : 'shift')
      else if (name === 'result') raceSfx(data ? 'win' : 'lose')
    })
    return () => {
      off()
      engines.stop()
    }
  }, [engines])
  useFrame(() => {
    const { phase } = useRace.getState()
    const gap = Math.abs(live.view[0].x - live.view[1].x)
    ;[live.you, live.rival].forEach((r, i) => {
      if (!r) return
      const gas = r.finish !== null ? 0.1 : i ? (r.launched ? 1 : r.rpm > r.spec.idle * 1.5 ? 0.6 : 0.1) : live.input.gas ? 1 : 0.08
      const load = r.cut > 0 ? 0.05 : gas
      const base = phase === 'setup' ? 0.12 : phase === 'result' ? 0.18 : 0.42
      engines.update(i, r.spec.voice, { rpm: r.rpm, redline: r.spec.redline, load, v: r.v, slip: r.slip, nos: r.nosOn, limiter: r.limiter }, i ? (base * 0.6) / (1 + (gap / 14) ** 2) : base)
    })
  })
  return null
}

export function RaceScene() {
  const car = useActiveCar()
  const rivalStore = useRace((s) => s.rival)
  const rivalId = useRace((s) => s.rivalId)
  // raqibda ochiladigan eshik va tiniq salon kerak emas: ancha tez yuklanadi va yengil chiziladi
  const rivalCar = useMemo(() => {
    const c = CARS.find((x) => x.id === rivalId)
    return c && { ...c, doors: undefined, cabin: undefined, steer: undefined, audio: undefined }
  }, [rivalId])
  // har yangi raqib (yoki uning yangi tuningi) — noldan
  const rivalKey = rivalStore && `${rivalId}|${rivalStore.getState().build.plateText}`
  const scene = useThree((s) => s.scene)
  const cars = useRef()
  const baked = useRef([])
  const [solid, setSolid] = useState(false)

  useLayoutEffect(() => {
    const was = useStore.getState().lights
    useStore.setState({ lights: true })
    return () => {
      useStore.setState({ lights: was })
      scene.environmentRotation.set(0, 0, 0)
    }
  }, [scene])

  return (
    <>
      <color attach="background" args={[SKY]} />
      <fog attach="fog" args={['#1b2038', 60, 620]} />
      <Clock />
      <RaceLights />
      <Track />
      <RaceSun car={car} />
      {rivalStore && (
        <Suspense fallback={null}>
          <group ref={cars}>
            <Racer index={0} car={car} x={LANE} baked={baked} solid={solid} />
            <CarStore.Provider value={rivalStore}>
              <Racer key={rivalKey} index={1} car={rivalCar} x={-LANE} baked={baked} solid={solid} />
            </CarStore.Provider>
          </group>
          <Smoke cars={[car, rivalCar]} />
          <Warmup key={rivalKey} cars={cars} baked={baked} onSolid={setSolid} />
        </Suspense>
      )}
      <Streaks />
      <RaceCamera car={car} />
      <RaceAudio />
    </>
  )
}
