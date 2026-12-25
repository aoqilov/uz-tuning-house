import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, useProgress } from '@react-three/drei'
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { CARS, MOODS, VIEWS, viewOf, viewsFor } from '../data'
import { useActiveCar, useStore } from '../store'
import { QUALITY, gpuName } from '../system'
import { Car } from './Car'
import { MallPodium } from './CityMall'
import { Garage, TurntableRing } from './Garage'
import { street, StreetPodium, StreetYaw } from './NightStreet'
import { INNER_LAYER } from './optimize'
import { RainLens } from './RainLens'

// Drag poyga — faqat kirilganda yuklanadi
const RaceScene = lazy(() => import('../race/RaceScene').then((m) => ({ default: m.RaceScene })))

const TAU = Math.PI * 2
const MIN_DIST = 2.2
const MAX_DIST = 14
const _off = new THREE.Vector3()

function Turntable({ children }) {
  const ref = useRef()
  useFrame((_, dt) => {
    const g = ref.current
    if (useStore.getState().autoRotate) {
      g.rotation.y += dt * 0.22
    } else {
      // eng yaqin "to'g'ri" burchakka qaytadi, kamera burchaklari to'g'ri ishlashi uchun
      g.rotation.y = THREE.MathUtils.damp(g.rotation.y, Math.round(g.rotation.y / TAU) * TAU, 4, dt)
    }
  })
  return <group ref={ref}>{children}</group>
}

// Kamera hozir salon ichidami (ko'rinishning `close` belgisi)
function useInside() {
  const car = useActiveCar()
  const view = useStore((s) => s.view)
  return !!viewOf(viewsFor(car), view).close
}

// Asosiy, soya tashlovchi yorug'lik. Dunyoga bog'langan (mashina aylansa, soyalar ham o'zgaradi);
// "Tungi ko'cha"da esa ko'chaga: u kamera bilan burilganda nur ham buriladi.
// Oynalar soya tashlamagani uchun salonga deraza va lyukdan nur "dog'lari" tushadi.
function KeyLight({ size }) {
  const ref = useRef()
  const { sun, street: turns } = MOODS[useStore((s) => s.mood)]
  const local = useMemo(() => new THREE.Vector3(...sun.pos), []) // eslint-disable-line react-hooks/exhaustive-deps
  const inside = useInside()
  const target = useMemo(() => new THREE.Color(), [])

  useFrame((_, dt) => {
    const l = ref.current
    l.intensity = THREE.MathUtils.damp(l.intensity, sun.i * (inside ? 2.2 : 1), 3, dt)
    l.color.lerp(target.set(sun.color), 1 - Math.exp(-dt * 3))
    local.lerp(_v.set(...sun.pos), 1 - Math.exp(-dt * 3))
    l.position.copy(local)
    if (turns) l.position.applyAxisAngle(UP, street.yaw)
    l.shadow.radius = sun.radius ?? 4
    l.shadow.intensity = sun.shadow ?? 1
  })

  return (
    <directionalLight
      ref={ref}
      position={sun.pos}
      intensity={0}
      castShadow
      shadow-mapSize={[size, size]}
      shadow-bias={-0.0003}
      shadow-normalBias={0.025}
      shadow-radius={4}
    >
      <orthographicCamera attach="shadow-camera" args={[-3.4, 3.4, 3.4, -3.4, 0.5, 25]} />
    </directionalLight>
  )
}
const _v = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

// Ko'chani kamera ortidan buradi. CameraRig'dan keyin, KeyLight'dan oldin turishi kerak
function StreetTurn() {
  const on = !!MOODS[useStore((s) => s.mood)].street
  return <StreetYaw on={on} inside={useInside()} />
}

// Salon ichiga kirilganda yumshoq shift chirog'i — detallar qorong'ida qolmasin
function DomeLight() {
  const ref = useRef()
  const inside = useInside()
  useFrame((_, dt) => {
    ref.current.intensity = THREE.MathUtils.damp(ref.current.intensity, inside ? 0.6 : 0, 3, dt)
  })
  return <pointLight ref={ref} position={[0, 1.5, 0.05]} color="#fff4e6" distance={3.2} decay={1.6} intensity={0} />
}

// Ekran fazosidagi soya (ambient occlusion): burchaklar, choklar, o'rindiq oralig'i qorayadi
function Effects({ race }) {
  const inside = useInside()
  const quality = useStore((s) => s.quality)
  const daylight = useStore((s) => s.daylight)
  const wet = useStore((s) => s.wet) && quality !== 'past'
  const { ao, msaa } = QUALITY[quality]
  // poygada AO kerak emas (hammasi harakatda) — kadr tezligi muhimroq.
  // key shart: bitta composer ichida AO olib tashlansa, u eski kadrda qotib qoladi
  if (race)
    return (
      <EffectComposer key={`race-${quality}-${wet}`} multisampling={msaa}>
        {wet && <RainLens />}
        <Bloom mipmapBlur luminanceThreshold={1} intensity={0.7} />
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        <Vignette offset={0.25} darkness={daylight ? 0.3 : 0.62} />
      </EffectComposer>
    )
  return (
    <EffectComposer key={`garage-${quality}`} multisampling={msaa}>
      {ao && (
        <N8AO
          quality="medium"
          halfRes={!inside}
          depthAwareUpsampling
          aoRadius={inside ? 0.28 : 0.9}
          distanceFalloff={inside ? 0.4 : 1}
          intensity={inside ? 2.4 : 2.2}
        />
      )}
      <Bloom mipmapBlur luminanceThreshold={1} intensity={0.75} />
      {/* NEUTRAL (Khronos PBR) — bo'yoq ranglarini buzmaydi, konfiguratorlar uchun eng to'g'ri */}
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <Vignette offset={0.25} darkness={inside ? 0.6 : 0.7} />
    </EffectComposer>
  )
}

// Kategoriya tanlanganda kamera silliq uchib boradi; foydalanuvchi sichqoncha bilan
// aylantira boshlasa — animatsiya to'xtaydi
function CameraRig() {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls)
  const portrait = useThree((s) => s.size.width < s.size.height)
  const car = useActiveCar()
  const view = useStore((s) => s.view)
  const nonce = useStore((s) => s.viewNonce)
  // yopiq xona (uy garaji, Underground zali): kamera devor ichida qoladi, ko'rish burchagi biroz kengroq
  const mood = MOODS[useStore((s) => s.mood)]
  const room = mood.room ?? mood.hall ?? mood.street
  const anim = useRef(false)
  const to = useMemo(() => ({ pos: new THREE.Vector3(), target: new THREE.Vector3(), fov: 36 }), [])
  const views = useMemo(() => viewsFor(car), [car])

  useEffect(() => {
    const v = viewOf(views, view)
    to.target.set(...v.target)
    // Telefonda (tik ekran) kengroq ko'rish burchagi va uzoqroq kamera
    _off.set(...v.pos).sub(to.target).multiplyScalar(portrait && !v.close ? 1.35 : 1)
    if (room && !v.close) _off.clampLength(0, room.maxDist)
    to.pos.copy(to.target).add(_off)
    to.fov = (v.fov ? (portrait ? v.fov + 15 : v.fov) : portrait ? 50 : 36) + (room && !v.close ? room.fov : 0)
    anim.current = true
  }, [view, views, nonce, portrait, to, room])

  useEffect(() => {
    if (!controls) return
    controls.target.set(...VIEWS.intro.target)
    const stop = () => (anim.current = false)
    controls.addEventListener('start', stop)
    return () => controls.removeEventListener('start', stop)
  }, [controls])

  useFrame((_, dt) => {
    if (Math.abs(camera.fov - to.fov) > 0.01) {
      camera.fov = THREE.MathUtils.damp(camera.fov, to.fov, 3, dt)
      camera.updateProjectionMatrix()
    }
    if (!controls) return
    const close = viewOf(views, view).close // salon ichi: kamera yaqin kela oladi
    // salon ichida shiftga ham qarash mumkin (tashqarida — kamera poldan pastga tushmaydi);
    // uchish paytida cheklov yumshoq — shiftdan chiqib ketayotganda kamera sakramaydi
    controls.maxPolarAngle = close || anim.current ? Math.PI - 0.05 : Math.PI / 2 - 0.03
    const maxDist = room ? room.maxDist : MAX_DIST
    if (!anim.current) {
      controls.minDistance = close ? 0.05 : MIN_DIST
      controls.maxDistance = maxDist
      return
    }
    const k = 1 - Math.exp(-dt * 2.8)
    camera.position.lerp(to.pos, k)
    controls.target.lerp(to.target, k)
    // animatsiya paytida cheklov kamerani "sakratmasligi" uchun (muhit almashganda ham — xonaga silliq kiradi)
    const d = camera.position.distanceTo(controls.target)
    controls.minDistance = Math.min(MIN_DIST, d)
    controls.maxDistance = Math.max(maxDist, d)
    controls.update()
    if (camera.position.distanceTo(to.pos) < 0.005 && controls.target.distanceTo(to.target) < 0.005) anim.current = false
  })
  return null
}

// Mashina ko'rinishidan oldin shaderlari yashirin holda, hammasi birdaniga (parallel) yig'iladi. Aks holda brauzer ularni
// birinchi kadrda bittalab yig'adi va sahifa bir necha soniya qotadi. Birinchi ochilishda butun sahna kutadi: garaj
// shaderlari ham mashina chiroqlari soniga bog'liq — alohida yig'ilsa, ikki marta yig'ilar edi.
let opened = false
function Curtain() {
  const scene = useThree((s) => s.scene)
  useLayoutEffect(() => {
    if (!opened) scene.visible = false
    return () => void (scene.visible = true)
  }, [scene])
  return null
}
function Warmup({ car }) {
  const { gl, scene, camera } = useThree()
  const state = useRef(null)
  useLayoutEffect(() => {
    const hidden = opened ? car.current : scene
    const st = (state.current = { step: 'load', quiet: 0, hidden })
    hidden.visible = false
    useStore.setState({ warming: true })
    return () => {
      st.step = 'off'
      hidden.visible = true
      useStore.setState({ warming: false })
    }
  }, [car, scene])
  useFrame(() => {
    const st = state.current
    if (st.step !== 'load' || !scene.environment) return
    st.quiet = useProgress.getState().active ? 0 : st.quiet + 1 // havoladagi detallar ham yuklanib bo'lsin
    if (st.quiet < 3) return
    st.step = 'compile'
    // shader varianti chizish joyiga bog'liq: Effects ham oraliq buferga chizadi
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
    const was = gl.getRenderTarget()
    st.hidden.visible = true
    gl.setRenderTarget(target)
    const job = gl.compileAsync(scene, camera)
    gl.setRenderTarget(was)
    st.hidden.visible = false
    target.dispose()
    job.catch(() => {}).then(() => {
      if (st.step !== 'compile') return
      st.step = 'done'
      st.hidden.visible = opened = true
      useStore.setState({ warming: false })
    })
  })
  return null
}

export function Scene() {
  const car = useActiveCar()
  // tanlash ekranida 3D modeli yo'q mashina turganda podium bo'sh qoladi
  const mood = MOODS[useStore((s) => s.mood)]
  const empty = useStore((s) => s.screen === 'select' && !CARS[s.carIndex].url)
  const race = useStore((s) => s.screen === 'race')
  const holder = useRef()
  const { dpr, shadow } = QUALITY[useStore((s) => s.quality)]
  return (
    <Canvas
      dpr={dpr}
      shadows="percentage"
      gl={{ preserveDrawingBuffer: true, antialias: false }}
      // __three — faqat ishlab chiqishda: brauzer konsolidan o'lchash va suratga olish uchun
      onCreated={(s) => {
        s.camera.layers.enable(INNER_LAYER)
        s.raycaster.layers.enable(INNER_LAYER)
        useStore.getState().setGpu(gpuName(s.gl.getContext()))
        if (import.meta.env.DEV) window.__three = s
      }}
      camera={{ position: VIEWS.intro.pos, fov: 36, near: 0.05, far: 120 }}
    >
      {race ? (
        <Suspense fallback={null}>
          <RaceScene />
        </Suspense>
      ) : (
        <>
          <Curtain />
          <Suspense fallback={null}>
            <Garage />
            <Turntable>
              {/* mashina almashganda garaj ko'rinib turadi, faqat mashina yuklanadi */}
              <Suspense fallback={null}>
                <group visible={!empty}>
                  <group ref={holder}>
                    <Car key={car.id} cfg={car} />
                  </group>
                  <Warmup key={`${car.id}-warm`} car={holder} />
                </group>
              </Suspense>
              <TurntableRing />
              {mood.mall ? <MallPodium /> : mood.street && <StreetPodium />}
            </Turntable>
          </Suspense>

          <OrbitControls
            makeDefault
            enablePan={false}
            enableDamping
            minDistance={MIN_DIST}
            maxDistance={MAX_DIST}
            maxPolarAngle={Math.PI / 2 - 0.03}
          />
          <CameraRig />
          <StreetTurn />

          <KeyLight key={shadow} size={shadow} />
          <DomeLight />
        </>
      )}
      <Effects race={race} />
    </Canvas>
  )
}
