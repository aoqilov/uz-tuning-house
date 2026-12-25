import * as THREE from 'three'

// Avtomobil oynasi va chiroq qopqoqlari. three.js'ning "transmission" shishasi (sahnada bittasi bo'lsa ham) butun sahnani
// har kadrda yana bir marta chizdiradi, poldagi aksda ham. Bizda shisha yupqa va sindirmaydi: orqadagi manzara
// to'qlashadi (T ga ko'payadi), ustiga aks (S) tushadi, ya'ni S + orqasi × T. Bu oddiy aralashtirish bilan chiqadi.
// Formulalar three.js'ning transmission_fragment qismidagidek.
//   gray  — kulrang shisha: bitta chizish, T alpha orqali
//   tint  — rangli shishaning 1-chizishi: orqasini T ga ko'paytiradi (har rang alohida)
//   shine — 2-chizishi: aksni qo'shadi
const { CustomBlending, OneFactor, OneMinusSrcAlphaFactor, SrcColorFactor, ZeroFactor } = THREE
// Aksning eng yuqori yorqinligi: yon oyna ko'cha chirog'iga to'g'ri kelib qolganda butun oyna oq bo'lib porlamasin
const SHINE = 'min( outgoingLight, vec3( 0.9 ) )'
const KINDS = {
  gray: { src: OneFactor, dst: OneMinusSrcAlphaFactor, out: `vec4( ${SHINE}, 1.0 - ( through.r + through.g + through.b ) / 3.0 ) * diffuseColor.a` },
  tint: { src: ZeroFactor, dst: SrcColorFactor, out: 'vec4( mix( vec3( 1.0 ), through, diffuseColor.a ), 1.0 )' },
  shine: { src: OneFactor, dst: OneFactor, out: `vec4( ${SHINE} * diffuseColor.a, 0.0 )` },
}

function thin(m, kind) {
  const { src, dst, out } = KINDS[kind]
  if (!m.transparent) m.opacity = 1
  Object.assign(m, { transmission: 0, transparent: true, blending: CustomBlending, blendSrc: src, blendDst: dst })
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <transmission_fragment>',
        `vec3 through = ( 1.0 - EnvironmentBRDF( normal, geometryViewDir, material.specularColorBlended, material.specularF90, material.roughness ) ) * material.diffuseContribution;
        totalDiffuse = vec3( 0.0 );`,
      )
      .replace('#include <opaque_fragment>', `gl_FragColor = ${out};`)
  }
  m.customProgramCacheKey = () => `thin-${kind}`
  m.needsUpdate = true
  return m
}

/** Oynalar. color — tonirovka (1 — tiniq, 0 — qora) */
export const createGlass = () => thin(new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0.25, roughness: 0 }), 'gray')

/** Modeldagi tayyor "transmission" materiallar (chiroq qopqoqlari, tom oynasi) — joyida yengillashtiriladi */
export function thinGlass(root) {
  const shine = new Map() // rangli shisha → ikkinchi chizish materiali
  const found = []
  root.traverse((o) => o.isMesh && (o.material.transmission > 0 || shine.has(o.material)) && found.push(o))
  for (const o of found) {
    const m = o.material
    if (m.transmission > 0) {
      const { r, g, b } = m.color
      const gray = Math.max(r, g, b) - Math.min(r, g, b) < 0.02
      if (!gray) shine.set(m, thin(m.clone(), 'shine'))
      thin(m, gray ? 'gray' : 'tint')
    }
    if (!shine.has(m)) continue
    const top = new THREE.Mesh(o.geometry, shine.get(m)) // nomi o'sha: detal o'rnatilganda ikkalasi birga kesiladi
    top.name = o.name
    top.position.copy(o.position)
    top.quaternion.copy(o.quaternion)
    top.scale.copy(o.scale)
    o.parent.add(top)
  }
}
