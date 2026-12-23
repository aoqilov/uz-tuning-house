import * as THREE from 'three'

// ─────────────────────────────────────────────────────────────
//  Salon materiallari (koja, alkantara, mato, karbon…). Teksturalar kodda yasaladi — fayl kerak emas.
//  Har biri: balandlik h (mm) → normal xarita; a — rang ko'paytuvchisi (1 = zona rangi), r — g'adir-budurlik
//  ko'paytuvchisi, s — tikuv ipi (0..1, "Kant va tikuv" rangida). Hammasi haqiqiy o'lchamda: tile — mm.
//  Nomi va narxi: src/data.js → SALON_MATS. Yangi material = shu yerga yozuv + SALON_MATS ga nom.
// ─────────────────────────────────────────────────────────────

const N = 512 // tekstura o'lchami, px
const { smoothstep, clamp, lerp } = THREE.MathUtils

const random = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)

// Takrorlanuvchi silliq shovqin: n×m katakli to'r, 0..1. (u, v) — 0..1
function noise(n, m, seed) {
  const r = random(seed)
  const g = Float32Array.from({ length: n * m }, r)
  return (u, v) => {
    const x = u * n
    const y = v * m
    const i = Math.floor(x)
    const j = Math.floor(y)
    const f = (t) => t * t * (3 - 2 * t)
    const at = (a, b) => g[(((b % m) + m) % m) * n + (((a % n) + n) % n)]
    return lerp(lerp(at(i, j), at(i + 1, j), f(x - i)), lerp(at(i, j + 1), at(i + 1, j + 1), f(x - i)), f(y - j))
  }
}

// Worley: eng yaqin ikki nuqtagacha masofa farqi (donacha chegarasida 0) va donacha raqami
function cells(n, m, seed, jitter = 1) {
  const r = random(seed)
  const p = Float32Array.from({ length: n * m * 2 }, () => 0.5 + (r() - 0.5) * jitter)
  const out = [0, 0]
  return (u, v) => {
    const x = u * n
    const y = v * m
    const i = Math.floor(x)
    const j = Math.floor(y)
    let f1 = 9
    let f2 = 9
    for (let b = j - 1; b <= j + 1; b++)
      for (let a = i - 1; a <= i + 1; a++) {
        const k = (((b % m) + m) % m) * n + (((a % n) + n) % n)
        const d = Math.hypot(a + p[2 * k] - x, b + p[2 * k + 1] - y)
        if (d < f1) {
          f2 = f1
          f1 = d
          out[1] = k
        } else if (d < f2) f2 = d
      }
    out[0] = f2 - f1
    return out
  }
}

// Charm: ikki kattalikdagi donachalar + mayda ajinlar
function hide(tile, grain, depth, seed) {
  const n = Math.round(tile / grain)
  const c = cells(n, n, seed)
  const big = cells(Math.round(n / 2.6), Math.round(n / 2.6), seed + 1)
  const warp = noise(9, 9, seed + 2)
  const tone = noise(6, 6, seed + 3)
  return (u, v) => {
    const w = (warp(u, v) - 0.5) * 0.03
    const g = Math.sqrt(Math.min(1, c(u + w, v - w)[0] * 2.4))
    const b = Math.min(1, big(u - w, v + w)[0] * 4)
    const h = g * (0.75 + 0.25 * b) + 0.25 * b
    return { h: h * depth, a: 0.9 + 0.1 * g + (tone(u, v) - 0.5) * 0.05, r: 1.12 - 0.16 * g, s: 0 }
  }
}

// rough — asosiy g'adir-budurlik, fuzz — tukli sirtning chetdagi yorug'ligi (alkantara, mato), scale — relyef kuchi
const DEFS = {
  leather: { tile: 48, rough: 0.56, make: (t) => hide(t, 2.0, 0.27, 11) },
  nappa: { tile: 40, rough: 0.43, make: (t) => hide(t, 0.95, 0.05, 23) },
  perf: {
    tile: 48, rough: 0.48,
    make: (t) => {
      const base = hide(t, 1.0, 0.06, 37)
      return (u, v) => {
        const p = base(u, v)
        const row = v * 10 // 4.8 mm qator, 6 mm qadam — shaxmat tartibida
        const x = (((u * 8 + (Math.floor(row) % 2) * 0.5) % 1) - 0.5) * 6
        const y = ((row % 1) - 0.5) * 4.8
        const d = Math.hypot(x, y)
        const hole = 1 - smoothstep(d, 0.62, 0.86)
        const rim = smoothstep(d, 0.6, 1.5) // teshik atrofida charm ichkariga botgan
        return { h: p.h * (1 - hole) - 0.35 * hole + 0.1 * rim, a: p.a * lerp(1, 0.1, hole) * lerp(0.9, 1, rim), r: lerp(p.r, 1.8, hole), s: 0 }
      }
    },
  },
  quilt: {
    tile: 52, rough: 0.45, view: 82, // view — tugmadagi namunada ko'rinadigan kenglik, mm
    make: (t) => {
      const base = hide(t, 1.0, 0.05, 41)
      return (u, v) => {
        const p = base(u, v)
        const line = (q) => (((q % 1) + 1.5) % 1) - 0.5 // eng yaqin chokkacha, romb birligida
        const k = t / Math.SQRT2
        const d1 = line(u + v) * k
        const d2 = line(u - v) * k
        const d = Math.min(Math.abs(d1), Math.abs(d2))
        const along = (Math.abs(d1) < Math.abs(d2) ? u - v : u + v) * 12 // tikuv qadami ~3 mm
        const f = Math.abs(((along % 1) + 1) % 1 - 0.5)
        const s = (1 - smoothstep(d, 0.35, 0.6)) * (1 - smoothstep(f, 0.32, 0.4))
        const puff = 1 - Math.exp(-d / 3.2)
        return { h: p.h + 2.1 * puff + 0.35 * s, a: p.a * lerp(0.62, 1, 1 - Math.exp(-d / 1.6)), r: p.r, s }
      }
    },
  },
  alcantara: {
    tile: 40, rough: 0.95, fuzz: 0.9,
    make: () => {
      const f1 = noise(190, 110, 53)
      const f2 = noise(110, 190, 54)
      const f3 = noise(60, 60, 55)
      const nap = noise(7, 5, 56) // tukning yotishi — och/to'q dog'lar
      return (u, v) => {
        const f = (f1(u, v) + f2(u, v) + f3(u, v)) / 3
        return { h: f * 0.2, a: 0.8 + 0.3 * f + (nap(u, v) - 0.5) * 0.08, r: 1, s: 0 }
      }
    },
  },
  croc: {
    tile: 88, rough: 0.34,
    make: (t) => {
      const base = hide(t, 1.1, 0.02, 61)
      const c = cells(6, 9, 62, 0.42)
      const tone = Array.from({ length: 54 }, random(63))
      return (u, v) => {
        const p = base(u, v)
        const [e, id] = c(u, v)
        const q = smoothstep(e, 0.02, 0.2)
        return { h: p.h + 1.0 * Math.sqrt(q) + 0.35 * Math.min(1, e), a: (0.42 + 0.58 * q) * (0.92 + 0.14 * tone[id]), r: 1.5 - 0.5 * q, s: 0 }
      }
    },
  },
  fabric: {
    tile: 60, rough: 0.92, fuzz: 0.3,
    make: () => {
      const n = 32 // iplar soni: ~1.9 mm
      const r = random(71)
      const warp = Array.from({ length: n * n }, () => 0.8 + 0.34 * r())
      const fib = noise(256, 256, 72)
      return (u, v) => {
        const x = u * n
        const y = v * n
        const i = Math.floor(x) % n
        const j = Math.floor(y) % n
        const over = (i + j) % 2 === 0
        const across = (over ? x : y) % 1 // ip ko'ndalangi va bo'yi
        const along = (over ? y : x) % 1
        const h = Math.sqrt(Math.max(0, 1 - (2 * across - 1) ** 2)) * (0.45 + 0.55 * Math.sin(Math.PI * along))
        const f = fib(u, v)
        return { h: 0.45 * h + 0.06 * f, a: (0.5 + 0.5 * h) * warp[j * n + i] * (0.88 + 0.24 * f), r: 1, s: 0 }
      }
    },
  },
  carbon: {
    tile: 48, rough: 0.3,
    make: () => {
      const n = 16 // 3 mm tola tutami, 2×2 twill
      const fib = noise(128, 8, 81)
      return (u, v) => {
        const x = u * n
        const y = v * n
        const over = (Math.floor(x) + Math.floor(y)) % 4 < 2
        const across = (over ? x : y) % 1
        const h = Math.sqrt(Math.max(0, 1 - (2 * across - 1) ** 2))
        const f = over ? fib(u, v) : fib(v, u)
        return { h: 0.14 * h, a: (over ? 1.25 : 0.62) * (0.65 + 0.35 * h) * (0.85 + 0.3 * f), r: over ? 0.95 : 1.25, s: 0 }
      }
    },
  },
}

export const SURFACES = Object.keys(DEFS)

const built = new Map()
function build(id) {
  if (built.has(id)) return built.get(id)
  const { tile, make } = DEFS[id]
  const f = make(tile)
  const H = new Float32Array(N * N)
  const pat = new Uint8Array(N * N * 4)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const k = y * N + x
      const p = f((x + 0.5) / N, (y + 0.5) / N)
      H[k] = p.h
      pat[k * 4] = clamp(p.a * 127.5, 0, 255) // 0.5 = o'zgarmaydi
      pat[k * 4 + 1] = clamp(p.r * 127.5, 0, 255)
      pat[k * 4 + 2] = clamp(p.s * 255, 0, 255)
      pat[k * 4 + 3] = 255
    }
  const nrm = new Uint8Array(N * N * 4)
  const at = (x, y) => H[((y + N) % N) * N + ((x + N) % N)]
  const s = N / tile / 2 // mm balandlik → haqiqiy qiyalik
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * s
      const dy = (at(x, y + 1) - at(x, y - 1)) * s
      const l = Math.hypot(dx, dy, 1)
      const k = (y * N + x) * 4
      nrm[k] = (-dx / l) * 127.5 + 127.5
      nrm[k + 1] = (-dy / l) * 127.5 + 127.5
      nrm[k + 2] = 127.5 / l + 127.5
      nrm[k + 3] = 255
    }
  const out = { pat, nrm, tex: {} }
  built.set(id, out)
  return out
}

function texture(data, aniso, repeat, channel) {
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = aniso
  t.repeat.setScalar(repeat)
  t.channel = channel
  t.needsUpdate = true
  return t
}

const BASE = 'leather'

/**
 * Materialga sirt qatlamini ulaydi. UV metrda bo'lishi kerak (channel — qaysi UV: 0 yoki 1).
 * gate — GLSL ifoda: sirt qayerda qo'llanadi (masalan, eshikning faqat charm qismida).
 * thread — tikuv rangi (umumiy THREE.Color). Shaderning qolgan o'zgarishlaridan KEYIN chaqiriladi.
 */
export function surfaceLayer(mat, { channel = 0, gate = '1.0', thread, aniso = 8 } = {}) {
  const u = { uPat: { value: null }, uFuzz: { value: 0 }, uThread: { value: thread ?? new THREE.Color('#888') } }
  mat.userData.surface = { u, channel, aniso, id: null }
  const prev = mat.onBeforeCompile
  const prevKey = mat.customProgramCacheKey()
  mat.onBeforeCompile = (shader, gl) => {
    prev?.call(mat, shader, gl)
    Object.assign(shader.uniforms, u)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uPat; uniform float uFuzz; uniform vec3 uThread;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float patW = ${gate};
        vec3 pat = texture2D(uPat, vNormalMapUv).rgb;
        diffuseColor.rgb *= mix(1.0, pat.r * 1.64, patW); // 2 · 0.82: haqiqiy oq charm ham nurning ~70% ini qaytaradi
        diffuseColor.rgb = mix(diffuseColor.rgb, uThread, pat.b * patW);`)
      .replace('#include <metalnessmap_fragment>', `roughnessFactor = clamp(roughnessFactor * mix(1.0, pat.g * 2.0, patW), 0.05, 1.0);
        #include <metalnessmap_fragment>`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * patW;'))
      .replace('#include <opaque_fragment>', `{
          float rim = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
          outgoingLight += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * uFuzz * patW * rim * rim * rim;
        }
        #include <opaque_fragment>`)
  }
  mat.customProgramCacheKey = () => `${prevKey}|surface-v1|${gate}`
  setSurface(mat, BASE)
  return mat
}

export function setSurface(mat, id) {
  const s = mat.userData.surface
  if (!s || s.id === id) return
  const def = DEFS[id] ?? DEFS[BASE]
  const b = build(DEFS[id] ? id : BASE)
  b.tex[s.channel] ??= { nrm: texture(b.nrm, s.aniso, 1000 / def.tile, s.channel), pat: texture(b.pat, s.aniso, 1000 / def.tile, s.channel) }
  mat.normalMap = b.tex[s.channel].nrm
  mat.normalScale.set(1, 1)
  mat.roughness = def.rough
  s.u.uPat.value = b.tex[s.channel].pat
  s.u.uFuzz.value = def.fuzz ?? 0
  s.id = id
}

// Paneldagi tugma uchun namuna: yumaloq yostiqcha ustidagi material, yorug'lik chap-yuqoridan
const thumbs = new Map()
export function surfaceThumb(id, hex, thread) {
  const key = [id, hex, thread].join()
  if (thumbs.has(key)) return thumbs.get(key)
  const { pat, nrm } = build(id)
  const def = DEFS[id]
  const S = 96
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  const img = g.createImageData(S, S)
  const base = new THREE.Color(hex)
  const thr = new THREE.Color(thread)
  const col = new THREE.Color()
  const mm = def.view ?? Math.max(26, def.tile * 0.62) // namunada shuncha mm ko'rinadi
  const step = ((mm / def.tile) * N) / S
  const L = new THREE.Vector3(-0.5, -0.6, 0.65).normalize()
  const Hv = L.clone().add(new THREE.Vector3(0, 0, 1)).normalize()
  const n = new THREE.Vector3()
  const R = Math.max(1, Math.round(step))
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let a = 0, r = 0, s = 0
      n.set(0, 0, 0)
      for (let j = 0; j < R; j++)
        for (let i = 0; i < R; i++) {
          const k = ((Math.floor(y * step) + j) % N) * N * 4 + ((Math.floor(x * step) + i) % N) * 4
          a += pat[k]; r += pat[k + 1]; s += pat[k + 2]
          n.x += nrm[k] - 127.5; n.y += nrm[k + 1] - 127.5; n.z += nrm[k + 2] - 127.5
        }
      const q = R * R * 127.5
      n.multiplyScalar(1 / q)
      n.x += (x / S - 0.5) * 0.7
      n.y += (y / S - 0.5) * 0.7
      n.normalize()
      const rough = clamp((def.rough * r) / q, 0.05, 1)
      const spec = Math.max(0, n.dot(Hv)) ** (2 / rough ** 4) * 0.12 / rough ** 2
      const lit = 0.3 + 0.95 * Math.max(0, n.dot(L)) + (def.fuzz ?? 0) * (1 - n.z) * 0.6
      col.copy(base).lerp(new THREE.Color(1, 1, 1), 0.03).multiplyScalar(a / q).lerp(thr, s / q / 2).multiplyScalar(lit)
      col.r += spec; col.g += spec; col.b += spec
      col.convertLinearToSRGB()
      const o = (y * S + x) * 4
      img.data[o] = col.r * 255; img.data[o + 1] = col.g * 255; img.data[o + 2] = col.b * 255; img.data[o + 3] = 255
    }
  g.putImageData(img, 0, 0)
  const url = c.toDataURL()
  if (thumbs.size > 200) thumbs.clear()
  thumbs.set(key, url)
  return url
}
