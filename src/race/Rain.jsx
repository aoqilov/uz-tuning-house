import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { CARS } from '../data'
import { useStore } from '../store'
import { lens } from '../scene/RainLens'
import { live, useRace } from './race'
import { WET } from './sim'
import { LIGHT_GLSL } from './wet'
import { STEP } from './Track'
import { laneX } from './tracks'

// ─────────────────────────────────────────────────────────────────────────────
//  Yomg'ir: tomchilar, yerdagi sachrash, balondan ko'tarilgan suv, chiroqlar shu'lasi va nam yo'ldagi aks.
//  Zarralar holatsiz: joyi har kadrda shaderda vaqtdan hisoblanadi, protsessorga yuk tushmaydi.
//  Yomg'ir mashina tezligiga bo'ysunadi: tomchining kameraga nisbatan yo'li chiziladi, shuning uchun
//  tursangiz tik, tezlikda esa deyarli yotiq uchadi.
// ─────────────────────────────────────────────────────────────────────────────

/** Yo'ldagi aksga tushmaydigan narsalar (tomchi, suv changi, yerning o'zi) shu qatlamda */
export const RAIN_LAYER = 5
const onLayer = (o) => o?.layers.set(RAIN_LAYER)

// Sifatga qarab: tomchilar soni, aks aniqligi (ekranga nisbatan)
const LEVEL = { past: { drops: 2200, splash: 160, mirror: 0 }, orta: { drops: 5200, splash: 420, mirror: 0.36 }, yuqori: { drops: 9500, splash: 800, mirror: 0.5 } }
const useLevel = () => LEVEL[useStore((s) => s.quality)] ?? LEVEL.orta

const lengthOf = (car) => car.normalize?.length ?? 4.53

/* ── Hamma shaderlar ko'radigan jonli qiymatlar ── */

export const wetState = {
  time: { value: 0 },
  cam: new THREE.Vector3(), // kamera tezligi, m/s
  wind: { value: 0 }, // sizning tezligingiz: kuzovdagi tomchilarni orqaga suradi
  cars: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, // x, z, chiroq, tormoz
  move: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, // tezlik, suv miqdori, shataksirash, ko'lmakdan otilgan suv
}
/** Mashinalar holatini shaderlarga uzatadi. RaceScene'dagi Clock va kameradan keyin turishi kerak */
export function RainClock({ players }) {
  const last = useMemo(() => new THREE.Vector3(NaN), [])
  useFrame(({ camera }, dt) => {
    const { phase, rivals } = useRace.getState()
    const ids = [useStore.getState().carId, ...rivals.map((r) => r.id)]
    const d = Math.min(dt, 0.1)
    wetState.time.value += d
    const onMap = phase === 'map'
    for (let i = 0; i < 4; i++) {
      const car = !onMap && live.racers[i] && CARS.find((c) => c.id === ids[i])
      const v = live.view[i]
      const [c, m] = [wetState.cars.value[i], wetState.move.value[i]]
      if (!car) {
        c.set(0, 0, 0, 0)
        m.set(0, 0, 0, 0)
        continue
      }
      const r = live.racers[i]
      c.set(laneX(i, players) + v.sway, lengthOf(car) / 2 + 0.25 - v.x, 1, r.finish !== null ? 2.6 : 1)
      const spray = THREE.MathUtils.smoothstep(v.v, 3, 34)
      const inPool = WET.puddles.some(([a, l]) => v.x > a && v.x < a + l + 3) // +3 — orqa g'ildirak ham chiqib ulgursin
      const wash = inPool ? Math.max(m.w, Math.min(1.2, v.v / 17)) : Math.max(0, m.w - d * 2.4)
      m.set(v.v, Math.min(1.7, spray + wash * 0.9), r.launched ? v.skid : 0, wash)
    }
    // kamera birdan sakrasa (karta, takror) — tomchilar cho'zilib ketmasin
    if (last.x === last.x && d > 0) {
      _v.copy(camera.position).sub(last).divideScalar(d)
      if (_v.length() > 130) _v.set(0, 0, 0)
      wetState.cam.lerp(_v, Math.min(1, d * 12))
    }
    last.copy(camera.position)
    const [me, run] = [live.view[0], phase === 'run' || phase === 'count']
    wetState.wind.value = onMap ? 0 : me.v
    const soft = (key, to, k) => (lens[key] = THREE.MathUtils.damp(lens[key], to, k, d))
    lens.x = wetState.time.value
    soft('y', run ? Math.min(1, Math.max(0, (me.v - 11) / 52)) : 0, 5)
    soft('z', onMap ? 0 : phase === 'setup' ? 0.35 : phase === 'result' ? 0.5 : 0.85, 2)
    soft('w', run ? me.nos : 0, 8)
  }, -1)
  return null
}
const _v = new THREE.Vector3()

/* ── Nam yo'ldagi aks: sahna yo'l ostidan yana bir marta chiziladi (kichikroq o'lchamda) ── */

const NORMAL = new THREE.Vector3(0, 1, 0)
export function useReflection(uniforms) {
  const { mirror } = useLevel()
  const { gl, scene } = useThree()
  const s = useMemo(() => ({ cam: new THREE.PerspectiveCamera(), plane: new THREE.Plane(), clip: new THREE.Vector4(), q: new THREE.Vector4(), look: new THREE.Vector3(), rot: new THREE.Matrix4(), size: new THREE.Vector2() }), [])
  const target = useMemo(() => {
    if (!mirror) return null
    return new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
  }, [mirror])
  useEffect(() => () => target?.dispose(), [target])
  useLayoutEffect(() => {
    uniforms.uReflOn.value = target ? 1 : 0
    uniforms.tRefl.value = target?.texture ?? null
  }, [uniforms, target])
  useFrame(({ camera }) => {
    if (!target || camera.position.y < 0.02) return
    gl.getDrawingBufferSize(s.size).multiplyScalar(mirror).round()
    if (target.width !== s.size.x || target.height !== s.size.y) target.setSize(s.size.x, s.size.y)
    camera.updateMatrixWorld()
    const { cam, plane, clip, q, look, rot } = s
    const from = camera.position
    rot.extractRotation(camera.matrixWorld)
    look.set(0, 0, -1).applyMatrix4(rot).add(from)
    look.y *= -1
    cam.position.set(from.x, -from.y, from.z)
    cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(NORMAL)
    cam.lookAt(look)
    cam.updateMatrixWorld()
    cam.projectionMatrix.copy(camera.projectionMatrix)
    uniforms.uReflMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
    // yo'l ostidagi hech narsa aksga tushmasin: yaqin kesim tekisligi yo'lning o'zi (three.js Reflector dagi usul)
    plane.setFromNormalAndCoplanarPoint(NORMAL, _v.set(0, 0.012, 0)).applyMatrix4(cam.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const e = cam.projectionMatrix.elements
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    clip.multiplyScalar(2 / clip.dot(q))
    e[2] = clip.x
    e[6] = clip.y
    e[10] = clip.z + 1
    e[14] = clip.w
    const was = gl.getRenderTarget()
    const shadows = gl.shadowMap.autoUpdate
    gl.shadowMap.autoUpdate = false
    gl.setRenderTarget(target)
    gl.clear()
    gl.render(scene, cam)
    gl.setRenderTarget(was)
    gl.shadowMap.autoUpdate = shadows
  }, -1)
}

/* ── Zarralar uchun umumiy: tomonlari kameraga qaragan to'rtburchaklar ── */

const quads = (n, seed) => {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const a = new Float32Array(n * 4)
  let s = seed
  for (let i = 0; i < a.length; i++) a[i] = (s = (s * 16807) % 2147483647) / 2147483647
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(a, 4))
  g.instanceCount = n
  return g
}
const HEAD = /* glsl */ `
  precision highp float;
  attribute vec4 seed;
  uniform float uTime, uPix;
  uniform vec3 uCam;
  uniform vec4 uCars[4], uMove[4];
  varying vec2 vQ;
  varying vec3 vCol;
  varying float vA;
  ${LIGHT_GLSL}
  // chiroqlar, osmon va faralardan tushgan yorug'lik
  vec3 glowAt(vec3 p) {
    vec3 c = vec3(0.10, 0.125, 0.17) + lampLight(p, 26.0) * 1.25;
    for (int i = 0; i < 4; i++) {
      if (uCars[i].z <= 0.0) continue;
      float ahead = uCars[i].y - 2.2 - p.z, side = p.x - uCars[i].x;
      if (ahead > 0.0) { float w = 0.7 + ahead * 0.2; c += vec3(1.0, 0.97, 0.9) * exp(-(side * side) / (w * w) - pow((p.y - 0.6) / (0.5 + ahead * 0.075), 2.0)) * 1.5 / (1.0 + ahead * ahead / 90.0); }
      else { float b = -ahead - 4.4; if (b > -0.4) c += vec3(1.0, 0.03, 0.02) * uCars[i].w * 0.55 * exp(-side * side * 0.8 - pow((p.y - 0.8) * 0.9, 2.0)) / (1.0 + b * b * 0.7); }
    }
    return c;
  }
  // a dan b gacha cho'zilgan chiziq; w — eni, m (uzoqda kamida bir piksel)
  float streak(vec3 a, vec3 b, float w) {
    vec4 va = viewMatrix * vec4(a, 1.0), vb = viewMatrix * vec4(b, 1.0);
    float near = min(-va.z, -vb.z);
    if (near < 0.35) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return 0.0; }
    vec2 dir = vb.xy / -vb.z - va.xy / -va.z;
    dir = dir / max(length(dir), 1e-5);
    vec4 v = mix(va, vb, position.y + 0.5);
    float real = max(w, -v.z * uPix);
    v.xy += vec2(dir.y, -dir.x) * position.x * real;
    gl_Position = projectionMatrix * v;
    return min(1.0, w / real) * smoothstep(0.35, 1.4, near);
  }
`
const shared = () => ({ uTime: wetState.time, uCars: wetState.cars, uMove: wetState.move, uCam: { value: wetState.cam }, uPix: { value: 0.001 } })
// bir pikselning 1 m uzoqlikdagi o'lchami
const usePix = (mat) =>
  useFrame(({ camera, size }) => void (mat.uniforms.uPix.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / size.height))

/* ── Tomchilar ── kamera atrofidagi quti ichida aylanib turadi */

const BOX = [30, 13, 46]
const rainMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { ...shared(), uAhead: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      ${HEAD}
      uniform vec3 uAhead;
      const vec3 BOX = vec3(${BOX.map((v) => v.toFixed(1)).join(',')});
      void main() {
        vec3 fall = vec3(1.3 + seed.w * 0.7, -(7.4 + 2.6 * seed.w), 0.6);
        vec3 center = cameraPosition + uAhead;
        vec3 p = mod(seed.xyz * BOX + fall * uTime - center, BOX) - 0.5 * BOX + center;
        vec3 rel = fall - uCam;
        float open = 1.0 / 46.0; // "zatvor" vaqti: tomchi shu vaqtda bosib o'tgan yo'l
        float thin = streak(p, p - rel * open, 0.0046);
        vec3 d = abs(p - center) / (0.5 * BOX);
        vA = thin * (1.0 - smoothstep(0.8, 1.0, max(d.x, d.z))) * (0.35 + 0.65 * seed.w);
        if (p.y < -level(p.z) || (p.y < 0.0 && p.x > -25.6 && p.x < 12.4)) vA = 0.0;
        vCol = glowAt(p);
        vQ = position.xy * 2.0;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying vec3 vCol; varying float vA;
      void main() {
        float a = vA * (1.0 - vQ.x * vQ.x) * (1.0 - 0.75 * vQ.y * vQ.y);
        gl_FragColor = vec4(vCol * a * 1.9, 0.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  })

export function Rainfall() {
  const { drops } = useLevel()
  const mat = useMemo(rainMaterial, [])
  const geo = useMemo(() => quads(drops, 91), [drops])
  useEffect(() => () => mat.dispose(), [mat])
  useEffect(() => () => geo.dispose(), [geo])
  usePix(mat)
  useFrame(({ camera }) => {
    // quti kamera qaragan tomonga suriladi: ko'rinmaydigan tomchilar kam bo'ladi
    camera.getWorldDirection(mat.uniforms.uAhead.value).multiplyScalar(17)
    mat.uniforms.uAhead.value.y = 3
  })
  return <mesh ref={onLayer} geometry={geo} material={mat} frustumCulled={false} renderOrder={6} />
}

/* ── Yerga urilgan tomchi: kichik "toj" ── */

const splashMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { ...shared(), uAhead: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      ${HEAD}
      uniform vec3 uAhead;
      varying vec2 vAge;
      void main() {
        const vec2 B = vec2(22.0, 26.0);
        float beat = uTime * (4.2 + seed.w * 1.6) + seed.x * 9.0;
        vec3 h = hash3(vec2(floor(beat), seed.y * 731.0) + seed.zw * 57.0);
        float age = fract(beat);
        vec2 c = cameraPosition.xz + uAhead.xz;
        vec2 q = mod(h.xy * B - c, B) - 0.5 * B + c;
        bool deck = q.x > -25.4 && q.x < 12.2;
        vec3 p = vec3(q.x, deck ? 0.0 : -level(q.y), q.y);
        vec4 v = viewMatrix * vec4(p, 1.0);
        float size = 0.07 + 0.1 * h.z;
        float far = -v.z;
        size = max(size, far * uPix * 3.0);
        v.xy += vec2(position.x * 1.7, position.y + 0.4) * size;
        vAge = vec2(age, h.x * 6.0);
        gl_Position = far < 0.6 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v;
        vA = (1.0 - age * age) * (1.0 - smoothstep(8.0, 21.0, far));
        vCol = glowAt(p + vec3(0.0, 0.1, 0.0));
        vQ = vec2(position.x * 2.0, position.y + 0.5);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ, vAge; varying vec3 vCol; varying float vA;
      void main() {
        vec2 q = vec2(vQ.x, vQ.y);
        float s = 0.0, t = vAge.x;
        for (int i = 0; i < 6; i++) {
          float a = float(i) * 1.05 + vAge.y, r = 0.55 + 0.45 * fract(sin(a * 91.7) * 437.5);
          vec2 d = q - vec2(cos(a) * r * (0.12 + t * 0.8), 4.0 * t * (1.0 - t) * (0.45 + 0.4 * sin(a * 3.0 + 1.0)) * r + 0.1);
          s += exp(-dot(d, d) * 190.0);
        }
        float foot = exp(-dot(q - vec2(0.0, 0.08), (q - vec2(0.0, 0.08)) * vec2(1.0, 9.0)) * 9.0) * (1.0 - t);
        gl_FragColor = vec4(vCol * vA * (s * 1.3 + foot * 0.5), 0.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  })
export function Splashes() {
  const { splash } = useLevel()
  const mat = useMemo(splashMaterial, [])
  const geo = useMemo(() => quads(splash, 517), [splash])
  useEffect(() => () => mat.dispose(), [mat])
  useEffect(() => () => geo.dispose(), [geo])
  usePix(mat)
  useFrame(({ camera }) => void camera.getWorldDirection(mat.uniforms.uAhead.value).setY(0).multiplyScalar(11))
  return <mesh ref={onLayer} geometry={geo} material={mat} frustumCulled={false} renderOrder={3} />
}

/* ── Balondan ko'tarilgan suv ── har mashinaga: suv changi, uchqun tomchilar va ko'lmakdan yonga otilgan "parda" ── */

const [MIST, BEADS, SHEET] = [120, 110, 64]
const PER_CAR = MIST + BEADS + SHEET
const sprayMaterial = (water) =>
  new THREE.ShaderMaterial({
    uniforms: { ...shared(), tWater: { value: water } },
    vertexShader: /* glsl */ `
      ${HEAD}
      attribute vec2 kind; // mashina raqami, tur: 0 — chang, 1 — tomchi, 2 — parda
      varying float vSoft, vHigh; // vHigh — nuqtaning yo'ldan balandligi: suv changi asfaltga tekis kesilib kirmasin
      varying vec2 vN;
      float highOf(vec3 p, vec2 o) { return p.y + viewMatrix[1][0] * o.x + viewMatrix[1][1] * o.y; }
      // havo ushlab qoladi: suv avval mashina bilan birga uchadi, keyin ortda qoladi
      float behind(float v, float t, float drag) { return v * 0.24 * t + v * 0.76 * (t - (1.0 - exp(-drag * t)) / drag); }
      void main() {
        int i = int(kind.x + 0.5);
        vec4 car = uCars[0], mv = uMove[0];
        if (i == 1) { car = uCars[1]; mv = uMove[1]; } else if (i == 2) { car = uCars[2]; mv = uMove[2]; } else if (i == 3) { car = uCars[3]; mv = uMove[3]; }
        float v = mv.x, skid = mv.z, pool = mv.w;
        float amount = kind.y > 1.5 ? pool : min(1.7, mv.y + skid * 0.75);
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vA = 0.0; vCol = vec3(0.0); vQ = position.xy * 2.0; vSoft = 1.0; vHigh = 1.0; vN = seed.xy;
        if (car.z <= 0.0 || amount < 0.02) return;
        float life = kind.y > 1.5 ? 0.5 : kind.y > 0.5 ? 0.42 : mix(1.0, 0.5, smoothstep(12.0, 60.0, v));
        float beat = uTime / life + seed.x * 5.0 + seed.w;
        float t = fract(beat) * life, k = fract(beat);
        vec3 h = hash3(vec2(floor(beat), seed.y * 419.0) + seed.zw * 31.0);
        float side = seed.z < 0.5 ? -1.0 : 1.0;
        float front = seed.w < 0.3 ? 1.0 : 0.0; // old g'ildirakdan ham
        float z0 = car.y + mix(1.5, -1.25, front);
        float push = skid * 9.0; // shataksiragan balon suvni orqaga otadi
        float pow1 = min(v / 30.0, 1.5) + skid * 0.7;
        vN = h.xy;
        if (kind.y < 0.5) {
          vec3 p = vec3(car.x + side * (0.8 + front * 0.14) + (h.x - 0.5 + side * front * 0.4) * (0.24 + t * 2.4), 0.16 + t * (0.45 + h.y * 1.55) * pow1, z0 + behind(v, t, 2.6) + push * t * (0.5 + h.z * 0.5));
          float size = 0.3 + t * (1.5 + v * 0.045);
          vec4 q = viewMatrix * vec4(p, 1.0);
          float a = h.z * 6.28, c = cos(a), s = sin(a);
          vec2 o = mat2(c, s, -s, c) * position.xy * size;
          q.xy += o;
          vHigh = highOf(p, o);
          gl_Position = projectionMatrix * q;
          vA = amount * smoothstep(0.0, 0.07, t) * pow(1.0 - k, 1.3) * 0.4 * smoothstep(0.7, 3.0, -q.z);
          vCol = glowAt(p) * 1.35;
        } else if (kind.y < 1.5) {
          vec3 vel = vec3((h.x - 0.5) * 2.4 + side * front * 1.8, (1.2 + h.y * 3.2) * pow1, 0.0);
          vec3 p = vec3(car.x + side * 0.82, 0.12, z0) + vec3(vel.x * t, vel.y * t - 4.9 * t * t, behind(v, t, 1.5) + push * t);
          if (p.y < 0.0) return;
          vec3 world = vec3(vel.x, vel.y - 9.8 * t, push - v * 0.76 * exp(-1.5 * t));
          float thin = streak(p, p - (world - uCam) * 0.016, 0.006 + h.z * 0.007);
          vA = thin * amount * (1.0 - k) * 3.2;
          vCol = glowAt(p);
          vSoft = 0.0;
        } else {
          vec3 vel = vec3(side * (2.6 + h.x * 6.5), (1.4 + h.y * 3.8), 0.0);
          vec3 p = vec3(car.x + side * 0.9, 0.08, z0 - front * 0.2) + vec3(vel.x * (t - t * t * 0.7), vel.y * t - 4.9 * t * t, behind(v, t, 2.0));
          p.y = max(p.y, 0.05);
          vec4 q = viewMatrix * vec4(p, 1.0);
          float size = 0.25 + t * 2.9;
          float a = h.z * 6.28, c = cos(a), s = sin(a);
          vec2 o = mat2(c, s, -s, c) * position.xy * size;
          q.xy += o;
          vHigh = highOf(p, o);
          gl_Position = projectionMatrix * q;
          vA = min(1.0, pool) * smoothstep(0.0, 0.04, t) * (1.0 - k) * 0.78 * smoothstep(0.5, 2.0, -q.z);
          vCol = glowAt(p) * 1.9 + 0.05;
        }
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tWater;
      varying vec2 vQ, vN; varying vec3 vCol; varying float vA, vSoft, vHigh;
      void main() {
        float a = vA;
        if (vSoft > 0.5) {
          float r = length(vQ);
          float n = texture2D(tWater, vQ * 0.16 + vN).b;
          a *= smoothstep(1.0, 0.1, r + (n - 0.5) * 1.5);
          a *= (0.55 + n * 0.9) * smoothstep(0.0, 0.38, vHigh);
        } else a *= (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y);
        gl_FragColor = vec4(vCol * a, a * vSoft);
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  })
export function Spray({ water }) {
  const mat = useMemo(() => sprayMaterial(water), [water])
  const geo = useMemo(() => {
    const g = quads(PER_CAR * 4, 2027)
    const kind = new Float32Array(PER_CAR * 8)
    for (let c = 0; c < 4; c++) for (let i = 0; i < PER_CAR; i++) kind.set([c, i < MIST ? 0 : i < MIST + BEADS ? 1 : 2], (c * PER_CAR + i) * 2)
    g.setAttribute('kind', new THREE.InstancedBufferAttribute(kind, 2))
    return g
  }, [])
  useEffect(() => () => (mat.dispose(), geo.dispose()), [mat, geo])
  usePix(mat)
  return <mesh ref={onLayer} geometry={geo} material={mat} frustumCulled={false} renderOrder={5} />
}

/* ── Chiroq atrofidagi shu'la: yomg'irda nur tomchilarga sochiladi ── items: [{ pos, size, color }]; move(i, pos) — har kadrda joyini yangilaydi ── */

export function Halos({ items, move }) {
  const geo = useMemo(() => {
    const g = quads(items.length, 7)
    g.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((h) => [...h.pos, h.size])), 4))
    g.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((h) => h.color)), 3))
    return g
  }, [items])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
          attribute vec4 spot; attribute vec3 tint;
          varying vec2 vQ; varying vec3 vC;
          void main() {
            vec4 v = viewMatrix * vec4(spot.xyz, 1.0);
            float d = -v.z;
            v.xy += position.xy * 2.0 * spot.w * (1.0 + d * 0.006);
            v.z += 0.4;
            gl_Position = projectionMatrix * v;
            vQ = position.xy * 2.0;
            vC = tint * smoothstep(1.0, 7.0, d) * exp(-d * 0.0032);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vQ; varying vec3 vC;
          void main() {
            float r = length(vQ), a = max(0.0, 1.0 - r);
            gl_FragColor = vec4(vC * (a * a * 0.22 + pow(a, 9.0) * 0.9), 0.0);
          }`,
        transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    [],
  )
  useEffect(() => () => geo.dispose(), [geo])
  useEffect(() => () => mat.dispose(), [mat])
  useFrame(() => {
    if (!move) return
    const a = geo.attributes.spot
    for (let i = 0; i < items.length; i++) {
      move(i, _v)
      a.setXYZ(i, _v.x, _v.y, _v.z)
    }
    a.needsUpdate = true
  })
  return <mesh ref={onLayer} geometry={geo} material={mat} frustumCulled={false} renderOrder={4} />
}

/* ── Mashinadagi aks ── bulutli osmon yumshoq, chiroqlar qatori yo'l bilan birga oqadi (Track.jsx → RaceLights dagidek) ── */

const ARC = Math.PI / 9
export function RainLights() {
  useFrame(({ scene }) => {
    scene.environmentRotation.set(((live.view[0].x / STEP) % 1) * ARC, 0, 0)
  })
  return (
    <Environment resolution={256}>
      <color attach="background" args={['#121826']} />
      {[-3, -2, -1, 0, 1, 2, 3, 4].map((i) =>
        [-1, 1].map((s) => {
          const a = (i - 0.5) * ARC
          return <Lightformer key={`${i}${s}`} intensity={s < 0 ? 13 : 8} color={s < 0 ? '#dbe9ff' : '#ffb566'} position={[s * (s < 0 ? 3.1 : 5.4), Math.cos(a) * 7, -Math.sin(a) * 7]} scale={[1.3, 0.5, 1]} onUpdate={(o) => o.lookAt(0, 0, 0)} />
        }),
      )}
      <Lightformer intensity={0.85} color="#8197c4" rotation-x={Math.PI / 2} position={[0, 14, 0]} scale={[60, 60, 1]} />
      <Lightformer intensity={0.9} color="#7f63ff" position={[14, 2.4, -3]} rotation-y={-Math.PI / 2} scale={[36, 3, 1]} />
      <Lightformer intensity={0.6} color="#ffb070" position={[-14, 1.4, 0]} rotation-y={Math.PI / 2} scale={[60, 1.8, 1]} />
      {/* nam yo'l: pastdan ham yorug'lik qaytadi */}
      <Lightformer intensity={0.28} color="#93a9d6" rotation-x={-Math.PI / 2} position={[0, -9, 0]} scale={[30, 60, 1]} />
    </Environment>
  )
}

/** Kamera yomg'ir qatlamini ko'rishi uchun */
export function useRainLayer() {
  const camera = useThree((s) => s.camera)
  useLayoutEffect(() => {
    camera.layers.enable(RAIN_LAYER)
    return () => camera.layers.disable(RAIN_LAYER)
  }, [camera])
}
