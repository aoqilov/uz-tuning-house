import * as THREE from 'three'
import { surfaceLayer } from './surfaces'

// Salon atrof (environment) yorug'ligi — kamroq bo'lsa, deraza/lyukdan tushgan nur va soyalar ko'rinadi
export const INTERIOR_ENV = 0.7

// Zonaga qarab ekran/tugma/chiroq piksellarining o'zidan nur chiqarishi
// (o'rindiqdagi rangli choklar porlamasligi uchun ularda 0)
const GLOW = { screens: 1.6, console: 1.0, dash: 0.9, steering: 0.9, misc: 0.6, trim: 0.6, doors: 0.5 }

const { smoothstep } = THREE.MathUtils

/**
 * Bitta tekstura atlasidagi salon zonasi uchun material (Blender'da ajratilgan qism).
 * Piksellar uch qatlamga bo'linadi (tools/blender/split_byd_interior.py dagi masks() bilan bir xil):
 *  • base  — to'q/o'rta piksellar (charm, plastik, mato)     → uBase rangi
 *  • light — och va rangsiz piksellar (o'rindiq o'rtasi, kumush) → uLight rangi
 *  • glow  — to'yingan rangli piksellar (ekran, tugmalar)      → bo'yalmaydi, nur chiqaradi
 * Bo'yalganda rang teksturaning nisbiy yorqinligiga ko'paytiriladi (lum / ref) — choklar, burmalar,
 * teshikchalar saqlanadi. ref — Blender hisoblagan o'rtacha yorqinlik (glTF extras → userData).
 *
 * fx (tiniq salon, cfg.cabin): surface — charm/mato qatlami (surfaces.js) uv1 (metr) bo'yicha; detail — atlas soyalarining
 * ulushi (xira atlas dog'lari ko'rinmasin); keepGlow: false — atlasdagi rangli piksellar ham bo'yaladi; thread — tikuv rangi.
 */
export function makeZoneMaterial(src, { zone, refBase = 0.05, refLight = 0.3 }, maxAniso, fx = {}) {
  const m = src.clone()
  if (m.map) {
    m.map = m.map.clone() // anizotropiya — yon burchakdan qaralganda tiniqroq
    m.map.anisotropy = maxAniso
    m.map.needsUpdate = true
  }
  m.envMapIntensity = fx.env ?? INTERIOR_ENV

  const u = {
    uBase: { value: new THREE.Color() },
    uBaseAmt: { value: 0 },
    uBaseRef: { value: Math.max(refBase, 1e-4) },
    // tekstura deyarli qora bo'lsa (shift: ref≈0.0003) — undagi shovqin kuchaymasin, tekis rang
    uBaseDetail: { value: (fx.detail ?? 0.85) * smoothstep(refBase, 0.003, 0.03) },
    uLight: { value: new THREE.Color() },
    uLightAmt: { value: 0 },
    uLightRef: { value: Math.max(refLight, 1e-3) },
    uGlow: { value: fx.keepGlow === false ? 0 : (GLOW[zone] ?? 0) },
    uKeepGlow: { value: fx.keepGlow === false ? 0 : 1 },
    uSplit: { value: fx.surface ? 0 : 1 }, // charm qoplangan zonada och piksellar ham zona rangida (atlas dog'lari qolmaydi)
  }
  m.userData.salon = u

  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u)
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uBase; uniform float uBaseAmt; uniform float uBaseRef; uniform float uBaseDetail;
        uniform vec3 uLight; uniform float uLightAmt; uniform float uLightRef;
        uniform float uGlow; uniform float uKeepGlow; uniform float uSplit;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 atlasColor = diffuseColor.rgb;
        float aLum = dot(atlasColor, vec3(0.2126, 0.7152, 0.0722));
        float aSat = max(max(atlasColor.r, atlasColor.g), atlasColor.b) - min(min(atlasColor.r, atlasColor.g), atlasColor.b);
        float glowM = smoothstep(0.15, 0.35, aSat) * smoothstep(0.03, 0.12, aLum) * uKeepGlow;
        float lightM = smoothstep(0.05, 0.18, aLum) * (1.0 - smoothstep(0.04, 0.12, aSat)) * uSplit;
        diffuseColor.a = 1.0;
        {
          // og'irliklar birga hisoblanadi: qatlamlar chegarasida asl rang "sizib" chiqmaydi
          float wB = uBaseAmt * (1.0 - lightM) * (1.0 - glowM);
          float wL = uLightAmt * lightM * (1.0 - glowM);
          float dB = clamp(mix(1.0, aLum / uBaseRef, uBaseDetail), 0.25, 2.2);
          float dL = clamp(aLum / uLightRef, 0.35, 1.6);
          diffuseColor.rgb = diffuseColor.rgb * (1.0 - wB - wL) + uBase * dB * wB + uLight * dL * wL;
        }
        `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += atlasColor * glowM * uGlow;`,
      )
  }
  m.customProgramCacheKey = () => 'salon-zone-v6'
  if (fx.surface) {
    m.metalness = 0 // charm va mato — metall emas
    m.metalnessMap = m.roughnessMap = null
    surfaceLayer(m, { channel: 1, thread: fx.thread, aniso: maxAniso })
  }
  return m
}
