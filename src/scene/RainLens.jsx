import { useEffect, useMemo } from 'react'
import { Effect, EffectAttribute } from 'postprocessing'
import { Uniform, Vector4 } from 'three'

// Yomg'irli poyga kamerasi (Scene.jsx → Effects): linzadagi tomchilar va tezlikda ekran chetining cho'zilishi.
// Qiymatlarni har kadrda race/Rain.jsx → RainClock yozadi

/** x — vaqt, y — tezlik hissi 0..1, z — tomchilar miqdori 0..1, w — nitro 0..1 */
export const lens = new Vector4()

const FRAG = /* glsl */ `
  uniform vec4 uLens;
  vec3 lensHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
  // linzaga tushib, sekin quriydigan tomchi: xy — manzara siljishi, z — soyasi
  vec3 lensDrop(vec2 p, float cell, float seed) {
    vec2 g = p / cell, id = floor(g);
    vec3 h = lensHash(id + seed);
    float beat = uLens.x * (0.13 + 0.17 * h.x) + h.y * 9.0, k = fract(beat);
    vec3 q = lensHash(id * 1.31 + floor(beat) * 3.7 + seed);
    float r = (0.07 + 0.2 * q.x * q.y) * step(0.76, q.z) * smoothstep(0.0, 0.025, k) * (1.0 - smoothstep(0.45, 1.0, k));
    if (r < 0.012) return vec3(0.0);
    vec2 d = fract(g) - 0.5 - (h.yz - 0.5) * 0.5;
    d.y *= 0.86;
    float l = length(d) / r;
    return l < 1.0 ? vec3(-d / r * l * 0.085, smoothstep(1.0, 0.8, l)) : vec3(0.0);
  }
  // tezlikda shamol tomchini chetga suradi
  vec3 lensRun(vec2 p, float speed) {
    float r = length(p), a = atan(p.y, p.x) * 9.0;
    float along = log(max(r, 0.05)) * 1.5 - uLens.x * (0.35 + speed * 1.7);
    vec2 g = vec2(a, along), id = floor(g);
    vec3 h = lensHash(id + 71.0);
    vec2 d = (fract(g) - 0.5 - (h.xy - 0.5) * 0.4) / vec2(0.05 + 0.06 * h.x, 0.2 + 0.2 * h.y);
    float l = length(d);
    float on = step(0.72, h.z) * smoothstep(0.24, 0.6, r) * speed;
    return l < 1.0 ? vec3(-d.x * vec2(-p.y, p.x) / r * 0.02 * on, on * (1.0 - l) * 0.6) : vec3(0.0);
  }
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec2 p = (uv - vec2(0.5, 0.54)) * vec2(aspect, 1.0);
    vec3 drop = vec3(0.0);
    if (uLens.z > 0.01) {
      drop = (lensDrop(p, 0.17, 5.0) + lensDrop(p + 0.31, 0.075, 23.0)) * vec3(vec2(uLens.z), uLens.z);
      drop *= 0.3 + 0.7 * smoothstep(0.12, 0.5, length(p)); // o'rtada, mashina ustida kamroq
      drop += lensRun(p, uLens.y) * uLens.z;
    }
    vec2 at = uv + drop.xy;
    float r = length(p * vec2(0.72, 1.0));
    float pull = (uLens.y * 0.052 + uLens.w * 0.03) * smoothstep(0.2, 0.75, r);
    vec4 c;
    if (pull > 0.0008) {
      vec2 dir = (vec2(0.5, 0.54) - uv) * pull;
      float j = lensHash(gl_FragCoord.xy).x;
      c = vec4(0.0);
      for (int i = 0; i < 9; i++) c += texture2D(inputBuffer, at + dir * ((float(i) + j) / 9.0) * 2.0);
      c /= 9.0;
    } else c = texture2D(inputBuffer, at);
    // tomchi tepasi to'qroq, pasti yorug'roq: ichida manzara teskari ko'rinadi
    c.rgb *= 1.0 - drop.z * 0.16;
    outputColor = c;
  }
`
class RainLensEffect extends Effect {
  constructor() {
    super('RainLens', FRAG, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['uLens', new Uniform(lens)]]) })
  }
}
export function RainLens() {
  const effect = useMemo(() => new RainLensEffect(), [])
  useEffect(() => () => effect.dispose(), [effect])
  return <primitive object={effect} dispose={null} />
}
