import { wetState } from './Rain'

// ─────────────────────────────────────────────────────────────────────────────
//  Kuzov va oynadagi yomg'ir tomchilari. Tekstura ishlatilmaydi: tomchi va oqimchalar sirt normalini o'zgartiradi,
//  chiroqlar ularda yaltiraydi. Tik joyda suv pastga oqadi, tezlikda shamol uni orqaga suradi.
// ─────────────────────────────────────────────────────────────────────────────

const HEAD = /* glsl */ `
  varying vec3 vBeadP;
  varying vec3 vBeadN;
  uniform float uBeadTime;
  uniform float uBeadWind;
  uniform mat3 normalMatrix;
  vec3 beadHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
  // turgan tomchilar: katakda bittadan, chetiga qarab qiyaligi ortadi
  vec2 beads(vec2 q, float cell, float seed) {
    vec2 g = q / cell, id = floor(g);
    vec3 h = beadHash(id + seed);
    float r = (0.13 + 0.24 * h.z) * step(0.3, fract(h.x * 7.3 + h.y * 3.1));
    vec2 d = fract(g) - 0.5 - (h.xy - 0.5) * 0.5;
    float k = length(d) / max(r, 0.001);
    float seen = 1.0 - smoothstep(0.22, 0.6, (fwidth(q.x) + fwidth(q.y)) / cell); // uzoqdan jimirlamasin
    return k < 1.0 ? d / r * seen : vec2(0.0);
  }
  // oqimcha: f yo'nalishida sirpanadi, orqasida ingichka iz qoladi
  vec2 runs(vec2 q, vec2 f, float speed, float cell, float seed) {
    vec2 s = vec2(-f.y, f.x);
    float a = dot(q, s) + sin(dot(q, f) * 23.0 + seed) * 0.004, b = dot(q, f);
    float id = floor(a / cell);
    vec3 h = beadHash(vec2(id, seed));
    float len = 0.35 + 0.5 * h.x;
    float t = (b - uBeadTime * speed * (0.4 + h.y)) / len + h.z * 7.0;
    float k = fract(t); // 1 — boshi
    float on = step(0.45, beadHash(vec2(id, floor(t) + seed)).x);
    float w = mix(0.08, 0.3, pow(k, 6.0)) * smoothstep(0.0, 0.35, k) * on;
    float d = fract(a / cell) - 0.5 - (h.x - 0.5) * 0.4;
    float seen = 1.0 - smoothstep(0.25, 0.7, (fwidth(q.x) + fwidth(q.y)) / cell);
    return abs(d) < w ? s * d / w * seen : vec2(0.0);
  }
  vec3 beadTilt() {
    vec3 n = abs(vBeadN);
    float blow = min(uBeadWind / 16.0, 3.0);
    vec2 d;
    if (n.y > n.x && n.y > n.z) { // kapot, tom, oynaning yotiq qismi
      d = beads(vBeadP.xz, 0.026, 3.0) + beads(vBeadP.xz + 0.013, 0.014, 17.0) * 0.7 + runs(vBeadP.xz, vec2(0.0, 1.0), 0.05 + uBeadWind * 0.035, 0.05, 5.0) * min(1.0, blow);
      return vec3(d.x, 0.0, d.y);
    }
    if (n.x > n.z) { // yon tomon
      vec2 f = normalize(vec2(blow, -1.0));
      d = beads(vBeadP.zy, 0.026, 7.0) + beads(vBeadP.zy + 0.013, 0.014, 29.0) * 0.7 + runs(vBeadP.zy, f, 0.12 + uBeadWind * 0.03, 0.045, 11.0);
      return vec3(0.0, d.y, d.x);
    }
    d = beads(vBeadP.xy, 0.026, 13.0) + beads(vBeadP.xy + 0.013, 0.014, 41.0) * 0.7 + runs(vBeadP.xy, vec2(0.0, -1.0), 0.12, 0.045, 19.0);
    return vec3(d, 0.0);
  }
`

/** Materialning nam nusxasi. Asl material (garajdagi) o'zgarmaydi */
export function wetPaint(source) {
  const saved = source.userData // ichida katta teksturalar bor: nusxalanmasin
  source.userData = {}
  const m = source.clone()
  source.userData = saved
  const key = source.customProgramCacheKey()
  m.onBeforeCompile = (shader, gl) => {
    source.onBeforeCompile(shader, gl)
    shader.uniforms.uBeadTime = wetState.time
    shader.uniforms.uBeadWind = wetState.wind
    shader.vertexShader = `varying vec3 vBeadP;\nvarying vec3 vBeadN;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBeadP = position;\n  vBeadN = normal;')
    shader.fragmentShader = `${HEAD}\n${shader.fragmentShader}`.replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
      vec3 beadT = normalMatrix * beadTilt() * 0.62;
      normal = normalize(normal + beadT);
      #ifdef USE_CLEARCOAT
        clearcoatNormal = normalize(clearcoatNormal + beadT);
      #endif`)
  }
  m.customProgramCacheKey = () => `${key}|nam-v1`
  return m
}
