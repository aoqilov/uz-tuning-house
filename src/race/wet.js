import * as THREE from 'three'
import { rng } from '../scene/NightStreet'
import { FROM, LAMPS, STEP } from './Track'
import { WET } from './sim'

// ─────────────────────────────────────────────────────────────────────────────
//  Yomg'irli kech: yorug'lik, yer balandligi va shaderlar uchun umumiy narsalar ("Bunyodkor" kartasi, Avenue.jsx).
//  Ko'cha chiroqlari haqiqiy "light" emas: bir xil formula ikki joyda ishlaydi — vertex rangiga yozishda (lit)
//  va shaderlarda (GLSL: tomchi, suv changi, nam yer yaltirashi).
// ─────────────────────────────────────────────────────────────────────────────

// Ekrandagi rang tuzatgich (NEUTRAL) to'q kulrangni qoraytirib, ko'kartirib yuboradi: bu — unga teskari hisob
export function pre(hex) {
  const c = new THREE.Color(hex)
  const m = Math.min(c.r, c.g, c.b)
  const add = m < 0.04 ? Math.sqrt(m / 6.25) - m : 0.04
  return `#${c.setRGB(c.r + add, c.g + add, c.b + add).getHexString()}`
}
export const SKY = pre('#252b39') // bulutlar tubi
export const FOG = pre('#353b4b') // uzoqdagi yomg'ir pardasi: shahar nuridan sal yorug'

/* ── Yer balandligi ── O'yinda yo'l tekis turadi. Cho'ponota ko'prigida (haqiqiysi 676 m, 6,2 m baland) atrofdagi yer
   pastga tushadi: haydovchiga ko'prikka ko'tarilgandek ko'rinadi. level(z) — yer yo'ldan necha metr pastda */
export const HIGH = 6.2
const UP = [-35, -230] // ko'tarilish boshi va oxiri
const DOWN = [-520, -716]
const ease = (k) => k * k * (3 - 2 * k)
const part = (z, [a, b]) => ease(Math.min(1, Math.max(0, (a - z) / (a - b))))
export const level = (z) => HIGH * (part(z, UP) - part(z, DOWN))
/** Geometriyani shu balandlikka tushiradi */
export function sink(geo) {
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - level(p.getZ(i)))
  return geo
}

/* ── Chiroqlar ── [x, balandlik, z siljishi, yerga bog'liqmi, rang]. O'rtada — ko'prikdagidek "qanotli" oq LED, chetlarda — mis ustunli iliq */
const COOL = [0.82, 0.95, 1.12]
const WARM = [1.35, 0.8, 0.4]
export const ROWS = [
  { x: -15.8, y: 10.7, dz: 0, ground: false, color: COOL, power: 1 },
  { x: -9.2, y: 10.7, dz: 0, ground: false, color: COOL, power: 1 },
  { x: 24.6, y: 7.6, dz: STEP / 2, ground: true, color: WARM, power: 0.8 },
  { x: -39.5, y: 7.6, dz: STEP / 2, ground: true, color: WARM, power: 0.8 },
]
export const lampsOf = ({ dz }) => LAMPS.map((z) => z + dz)
const SPREAD = 52
const AMB = [0.115, 0.142, 0.2] // bulutli kechki osmon
export const STADIUM = [181, 12, -204] // stadion nuri: binafsha
const VIOLET = [0.62, 0.3, 1.5]

const _c = new THREE.Color()
/** (x, y, z) dagi yorug'lik [r, g, b]; n — sirt normali (bo'lmasa hamma tomondan) */
export function lightAt(x, y, z, n, out = [0, 0, 0]) {
  out[0] = out[1] = out[2] = 0
  const put = (lx, ly, lz, color, k, spread) => {
    const [dx, dy, dz] = [lx - x, ly - y, lz - z]
    const d2 = dx * dx + dy * dy + dz * dz
    const face = n ? 0.3 + 0.7 * Math.max(0, (n[0] * dx + n[1] * dy + n[2] * dz) / Math.sqrt(d2 + 0.01)) : 0.8
    const v = (k * face) / (1 + d2 / spread) ** 1.6
    for (let j = 0; j < 3; j++) out[j] += color[j] * v
  }
  for (const r of ROWS) {
    const k = Math.round((FROM - 20 + r.dz - z) / STEP)
    for (let i = k - 1; i <= k + 1; i++) {
      const lz = FROM - 20 + r.dz - i * STEP
      put(r.x, r.ground ? r.y - level(lz) : r.y, lz, r.color, r.power, SPREAD)
    }
  }
  if (Math.hypot(x - STADIUM[0], z - STADIUM[2]) < 260) put(...STADIUM, VIOLET, 0.9, 9000)
  return out
}

/** Vertex rangi = rang × (osmon + chiroqlar) + o'z nuri. gain — chiroqqa sezgirligi, amb — osmonga, own — o'zi porlaydi */
export function lit(geo, color, { amb = 1, gain = 3.6, own = 0 } = {}) {
  const [p, n] = [geo.attributes.position, geo.attributes.normal]
  const out = new Float32Array(p.count * 3)
  const l = [0, 0, 0]
  const nn = [0, 0, 0]
  _c.set(color)
  const rgb = [_c.r, _c.g, _c.b]
  for (let i = 0; i < p.count; i++) {
    nn[0] = n.getX(i)
    nn[1] = n.getY(i)
    nn[2] = n.getZ(i)
    if (gain) lightAt(p.getX(i), p.getY(i), p.getZ(i), nn, l)
    const sky = amb * (0.62 + 0.38 * nn[1])
    for (let j = 0; j < 3; j++) out[i * 3 + j] = rgb[j] * (AMB[j] * sky + l[j] * gain + own)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3))
  return geo
}

/* ── Suv yuzasi teksturasi: rg — qiyalik (to'lqincha), b — balandlik, a — yirik dog'lar. Chetlari ulanadi ── */
export function waterTexture(N = 256) {
  const r = rng(404)
  const field = (cells) => {
    const g = Array.from({ length: cells * cells }, () => r())
    return (u, v) => {
      const [x, y] = [u * cells, v * cells]
      const [i, j] = [Math.floor(x), Math.floor(y)]
      const [fx, fy] = [ease(x - i), ease(y - j)]
      const at = (a, b) => g[((b + cells) % cells) * cells + ((a + cells) % cells)]
      return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
    }
  }
  const [a, b, c, d, e, f] = [8, 16, 32, 64, 4, 9].map(field)
  const h = new Float32Array(N * N)
  const data = new Uint8Array(N * N * 4)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = 0.36 * a(x / N, y / N) + 0.3 * b(x / N, y / N) + 0.2 * c(x / N, y / N) + 0.14 * d(x / N, y / N)
  const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)]
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4
      data[i] = Math.min(255, Math.max(0, 127.5 + (at(x + 1, y) - at(x - 1, y)) * 900))
      data[i + 1] = Math.min(255, Math.max(0, 127.5 + (at(x, y + 1) - at(x, y - 1)) * 900))
      data[i + 2] = at(x, y) * 255
      data[i + 3] = (0.62 * e(x / N, y / N) + 0.38 * f(x / N, y / N)) * 255
    }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

/* ── GLSL ── */

const f = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`)
const v3 = (a) => `vec3(${a.map(f).join(',')})`

/** Hamma shaderlar uchun: yer balandligi, chiroq qatorlari, nuqtadagi yorug'lik */
export const LIGHT_GLSL = /* glsl */ `
  float ease3(float k) { k = clamp(k, 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
  float level(float z) {
    return ${f(HIGH)} * (ease3((${f(UP[0])} - z) / ${f(UP[0] - UP[1])}) - ease3((${f(DOWN[0])} - z) / ${f(DOWN[0] - DOWN[1])}));
  }
  float lampZ(float z, float dz) { // eng yaqin ustun
    float a = ${f(FROM - 20)} + dz;
    return a - floor((a - z) / ${f(STEP)} + 0.5) * ${f(STEP)};
  }
  void lampOf(int i, float z, out vec3 pos, out vec3 color) {
${ROWS.map((r, i) => `    ${i ? 'else ' : ''}if (i == ${i}) { float lz = lampZ(z, ${f(r.dz)}); pos = vec3(${f(r.x)}, ${f(r.y)}${r.ground ? ' - level(lz)' : ''}, lz); color = ${v3(r.color.map((c) => +(c * r.power).toFixed(3)))}; }`).join('\n')}
  }
  vec3 lampLight(vec3 p, float spread) {
    vec3 sum = vec3(0.0), pos, color;
    for (int i = 0; i < ${ROWS.length}; i++) {
      lampOf(i, p.z, pos, color);
      vec3 d = pos - p;
      float k = 1.0 + dot(d, d) / spread;
      sum += color / (k * sqrt(k));
    }
    return sum;
  }
  float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 hash3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
`

const fogV = '#include <fog_pars_vertex>'
const VERT = /* glsl */ `
  varying vec3 vP;
  varying vec3 vTint;
  varying vec2 vMap;
  varying float vWet;
  #ifndef PLANAR
    attribute float aWet;
  #endif
  attribute vec3 color;
  ${fogV}
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vP = w.xyz;
    vTint = color;
    vMap = uv;
    #ifdef PLANAR
      vWet = 1.0;
    #else
      vWet = aWet;
    #endif
    vec4 mvPosition = viewMatrix * w;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

// Nam yer. PLANAR — asosiy yo'l: osmon, bino va chiroqlar haqiqiy aksi (tRefl); qolganida chiroqlar yaltirashi formula bilan
const FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vP;
  varying vec3 vTint;
  varying vec2 vMap;
  varying float vWet;
  uniform sampler2D tWater;
  uniform sampler2D tRefl;
  uniform sampler2D tMap;
  uniform mat4 uReflMatrix;
  uniform float uReflOn;
  uniform float uTime;
  uniform vec4 uCars[4]; // x, z, chiroq, tormoz chirog'i
  #include <fog_pars_fragment>
  ${LIGHT_GLSL}

  // tomchi tushgan joydagi halqalar: qiyalik
  vec2 rings(vec2 p, float cell, float t, float seed) {
    vec2 id = floor(p / cell);
    vec3 h = hash3(id + seed);
    float beat = t * (0.9 + 0.5 * h.z) + h.x * 7.0;
    vec3 g = hash3(id * 1.7 + floor(beat) + seed);
    vec2 d = (fract(p / cell) - 0.5 - (g.xy - 0.5) * 0.5) * cell;
    float r = length(d), age = fract(beat), front = age * cell * 0.5;
    float w = exp(-pow((r - front) * 38.0, 2.0)) * (1.0 - age) * (1.0 - age);
    return d / max(r, 0.001) * w * sin((r - front) * 150.0);
  }
  // nam sirtda chiroq yaltirashi: qiya qaralganda uzun tik yo'lak bo'lib cho'ziladi
  vec3 lampShine(vec3 V, vec2 n, float m) {
    vec3 N = normalize(vec3(-n.x, 1.0, -n.y));
    vec3 R = reflect(-V, N);
    vec3 sum = vec3(0.0), pos, color;
    float m2 = m * m;
    for (int i = 0; i < ${ROWS.length}; i++) {
      lampOf(i, vP.z + R.z / max(R.y, 0.03) * 9.0, pos, color);
      for (int k = -1; k < 1; k++) {
        vec3 L = pos + vec3(0.0, 0.0, (vP.z + R.z / max(R.y, 0.03) * 9.0 > pos.z ? 1.0 : -1.0) * float(-k) * ${f(STEP)}) - vP;
        float d2 = dot(L, L);
        vec3 H = normalize(L / sqrt(d2) + V);
        vec2 s = H.xz / max(H.y, 0.05) + n;
        sum += color * exp(-dot(s, s) / m2) / (m2 * (14.0 + d2));
      }
    }
    return sum;
  }

  void main() {
    vec3 V = cameraPosition - vP;
    float dist = length(V);
    V /= dist;
    vec4 a = texture2D(tWater, vP.xz * 0.083 + vec2(uTime * 0.011, 0.0));
    vec4 b = texture2D(tWater, vP.xz * 0.31 - vec2(0.0, uTime * 0.023));
    float broad = texture2D(tWater, vP.xz * vec2(0.021, 0.0125)).a;

    // ko'lmaklar: tasodifiy sayoz dog'lar va poygadagi katta ko'lmaklar (sim.js → WET.puddles)
    float pool = smoothstep(0.55, 0.66, broad + (a.b - 0.5) * 0.22);
    #ifdef PLANAR
      float deep = 0.0;
${WET.puddles.map(([x, l]) => `      deep = max(deep, smoothstep(0.0, 1.0, 1.0 - abs(vP.z + ${f(x + l / 2)}) / ${f(l / 2 + 1)} + (a.b - 0.45) * 0.9) * smoothstep(0.02, 0.2, 1.0 - abs(vP.z + ${f(x + l / 2)}) / ${f(l / 2 + 2.2)}));`).join('\n')}
      pool = max(pool, deep * smoothstep(12.4, 11.0, abs(vP.x)));
    #endif
    float wet = vWet;
    pool *= wet;

    vec2 n = (a.rg - 0.5) * 0.05 + (b.rg - 0.5) * 0.06;
    float close = 1.0 - smoothstep(9.0, 34.0, dist);
    if (close > 0.0) n += (rings(vP.xz, 0.42, uTime, 3.0) + rings(vP.xz + 0.19, 0.31, uTime * 1.2, 11.0)) * close * mix(0.12, 0.3, pool);
    float cosV = max(V.y, 0.012);
    float fres = 0.02 + 0.98 * pow(1.0 - cosV, 5.0);

    #ifdef PLANAR
      vec3 base = texture2D(tMap, vMap).rgb;
    #else
      vec3 base = vec3(0.82 + 0.36 * b.b);
    #endif
    base = mix(base, base * base, 0.55 * wet); // nam asfalt to'qroq, chiziqlar oqligicha qoladi
    vec3 col = base * vTint * mix(1.0, 0.38, pool);

    // faralar yoritgan joy va orqa chiroqlar qizili
    for (int i = 0; i < 4; i++) {
      float ahead = uCars[i].y - vP.z, side = vP.x - uCars[i].x;
      if (uCars[i].z > 0.0 && ahead > 1.0 && ahead < 60.0) {
        float w = 1.0 + ahead * 0.15;
        float beam = smoothstep(2.0, 7.0, ahead) * exp(-side * side / (w * w)) / (1.0 + ahead * ahead / 190.0);
        col += base * vec3(1.0, 0.97, 0.9) * beam * uCars[i].z * (0.24 + 0.5 * b.b) * mix(1.0, 0.45, pool);
      }
      if (uCars[i].w > 0.0 && ahead < -1.5 && ahead > -14.0) {
        float back = -ahead - 2.2;
        col += vec3(0.5, 0.012, 0.01) * uCars[i].w * exp(-side * side * 0.9) / (1.0 + back * back * 0.5) * (0.05 + 0.1 * b.b);
      }
    }

    #ifdef PLANAR
      if (uReflOn > 0.5) {
        vec4 q = uReflMatrix * vec4(vP, 1.0);
        vec2 uvR = q.xy / q.w + n * vec2(0.55, 0.85) * mix(0.55, 0.3, pool);
        float lod = mix(2.4, 0.3, pool), tall = mix(0.036, 0.003, pool);
        vec3 refl = vec3(0.0);
        float sum = 0.0;
        float jit = hash1(gl_FragCoord.xy) - 0.5;
        for (int i = -4; i <= 4; i++) {
          float o = (float(i) + jit) * 0.25, w = exp(-o * o * 1.6);
          vec2 at = uvR + vec2(0.0, o * tall * 3.4);
          refl += min(textureLod(tRefl, clamp(at, 0.002, 0.998), lod).rgb, vec3(14.0)) * w;
          sum += w;
        }
        col += refl / sum * min(1.0, fres * mix(1.35, 1.1, pool) + 0.012);
      } else
    #endif
    {
      float m = mix(0.17, 0.05, pool);
      col += lampShine(V, n * 0.5, m) * fres * wet * mix(4.2, 1.6, pool);
      col += vec3(0.1, 0.125, 0.18) * fres * wet * 0.9; // osmon aksi
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

export const wetUniforms = (water) => ({
  ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
  tWater: { value: water }, tRefl: { value: null }, uReflMatrix: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uTime: { value: 0 },
  uCars: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
})
/** shared — hamma nam yer materiallari bitta uniform to'plamini ishlatadi; map bo'lsa — asosiy yo'l (haqiqiy aks) */
export const wetMaterial = (shared, map) =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...shared, tMap: { value: map ?? null } }, defines: map ? { PLANAR: 1 } : {}, fog: true })
