import * as THREE from 'three'
import { PANELS, panelsOf } from '../data'

// ─────────────────────────────────────────────────────────────────────────────
//  Qismlarni alohida bo'yash (kapot, tom, ko'zgu…) va vinillar — kuzov bo'yog'i shader'iga qo'shimcha.
//  Har nuqtada: mashinadagi joyi (metr, zavod holatida) va panel raqami. Panel — modeldagi alohida bo'lak
//  (chegarasi car.panels.<id>.box ichida); BYD kapoti kuzov bilan yaxlit — u ustdan chizilgan kontur bilan ajratiladi.
//  Vinil — kanvasda chizilgan niqob: ustdan (x, z) va yondan (z, y) tushiriladi, eshik ochilsa u bilan ketadi.
// ─────────────────────────────────────────────────────────────────────────────

const IDS = Object.keys(PANELS)
const TOP = { x: 1.15, z: 2.6 } // ustki niqob qamrovi: ±x, ±z
const SIDE_H = 1.8 // yon niqob: y 0 … 1.8
const SW = 2048
const SH = 700

// Bog'langan bo'laklar: har bir uchburchak nuqtasi qaysi bo'lakda, bo'laklar qutisi
function islands(geo, matrix) {
  const pos = geo.attributes.position
  const v = new THREE.Vector3()
  const pts = new Float32Array(pos.count * 3)
  const seen = new Map()
  const par = new Int32Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(matrix).toArray(pts, i * 3)
    const k = `${Math.round(v.x * 5000)},${Math.round(v.y * 5000)},${Math.round(v.z * 5000)}`
    if (!seen.has(k)) seen.set(k, i)
    par[i] = seen.get(k)
  }
  const find = (a) => {
    while (par[a] !== a) a = par[a] = par[par[a]]
    return a
  }
  const n = geo.index ? geo.index.count : pos.count
  const ix = (i) => (geo.index ? geo.index.getX(i) : i)
  for (let t = 0; t < n; t += 3) for (const k of [1, 2]) par[find(ix(t + k))] = find(ix(t))
  const boxes = new Map()
  for (let i = 0; i < pos.count; i++) {
    const r = find(i)
    if (!boxes.has(r)) boxes.set(r, new THREE.Box3())
    boxes.get(r).expandByPoint(v.fromArray(pts, i * 3))
  }
  return { pts, find, boxes }
}

function addAttributes(mesh, specs) {
  const g = mesh.geometry.clone()
  const { pts, find, boxes } = islands(g, mesh.matrixWorld)
  const inner = /interior|door_jamb/i.test(mesh.name) // eshik qalinligi, ichki tomonlar — vinil tushmaydi
  const panel = new Map()
  for (const [r, b] of boxes) {
    const at = specs.findIndex((s) => s.box?.containsBox(b) || (s.twin && s.twin.containsBox(b)))
    panel.set(r, at < 0 ? 0 : specs[at].n)
  }
  const normal = g.attributes.normal
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld)
  const v = new THREE.Vector3()
  const info = new Float32Array(pts.length)
  for (let i = 0; i < pts.length / 3; i++) {
    v.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize()
    info.set([panel.get(find(i)), Math.abs(v.x), inner ? 0 : 1], i * 3)
  }
  g.setAttribute('aCar', new THREE.BufferAttribute(pts, 3))
  g.setAttribute('aPaint', new THREE.BufferAttribute(info, 3))
  mesh.geometry = g
}

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
function maskTexture(c, aniso) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.NoColorSpace
  t.flipY = false
  t.anisotropy = aniso
  return t
}

/* ── Vinil naqshlari. Qizil kanal — asosiy rang, ko'k — ikkinchi (oq yoki qora). ── */
const A = '#ff0000'
const B = '#0000ff'

// Yon ko'rinish chizmachisi: X(u) — 0 oldi … 1 orqasi, Y(t) — 0 ostona … 1 oyna osti; m — metr → piksel
function sideDraw(g, car, flip, fn) {
  const [lo, hi] = car.vinylY
  const m = SW / (TOP.z * 2)
  g.save()
  if (flip) g.translate(SW, 0), g.scale(-1, 1)
  const L = car.normalize?.length ?? 4.53
  const X = (u) => SW / 2 + (u - 0.5) * L * m
  const Y = (t) => SH * (1 - (lo + (hi - lo) * t) / SIDE_H)
  fn({ g, X, Y, m, flip })
  g.restore()
}
const poly = (g, fill, pts) => {
  g.fillStyle = fill
  g.beginPath()
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.closePath()
  g.fill()
}

const SIDE = {
  side: ({ g, X, Y }) => {
    poly(g, A, [[X(0.27), Y(0.1)], [X(0.71), Y(0.1)], [X(0.71), Y(0.25)], [X(0.31), Y(0.25)]])
    poly(g, A, [[X(0.325), Y(0.29)], [X(0.71), Y(0.29)], [X(0.71), Y(0.315)], [X(0.332), Y(0.315)]])
  },
  checker: ({ g, X, Y }) => {
    const s = (Y(0) - Y(1)) / 11
    for (let i = 0; i < 46; i++)
      for (let j = 0; j < 11; j++) {
        const k = i / 45 // orqaga qarab kataklar to'ladi
        const f = Math.min(1, Math.max(0, k * 1.9 - 0.25 - Math.abs(j - 4.5) * 0.045))
        if ((i + j) % 2 || f < 0.08) continue
        const c = s * f
        g.fillStyle = A
        g.fillRect(X(0.3) + i * s + (s - c) / 2, Y(1) + j * s + (s - c) / 2, c, c)
      }
  },
  // Xonatlas: cho'ziq bodom va tig'lar ustun-ustun; chetlari iplar bo'yicha surilgan (abr)
  atlas: ({ g, X, Y }) => {
    const y0 = Y(1.12)
    const h = Y(-0.12) - y0
    const w = h * 0.36
    const row = 3
    const jit = (n) => (((Math.sin(n * 127.1) * 43758.5453) % 1) + 1) % 1 // takrorlanadigan "tasodif"
    const from = X(0.4)
    const bar = (cx, hw, y, seed) => {
      if (hw < 1.5) return
      const d = (jit(seed) - 0.5) * w * 0.1
      const x0 = Math.max(cx - hw + d, from + (y - y0) * 0.35 + jit(Math.floor(y / row) * 3.7) * w * 0.9)
      if (cx + hw + d > x0) g.fillRect(x0, y, cx + hw + d - x0, row + 0.6)
    }
    for (let y = y0; y < y0 + h; y += row) {
      const n = Math.floor((y - y0) / row)
      const t = (y - y0) / h
      for (let i = 0; i < 26; i++) {
        const cx = from + i * w
        const p = (((t * 1.5 + (i % 2) * 0.5) % 1) + 1) % 1 // ustundagi bodomning ichidagi o'rni
        const lens = Math.sin(p * Math.PI) ** 0.8
        const s = Math.floor(n / 2) + i * 57
        g.fillStyle = A
        bar(cx, w * 0.43 * lens, y, s)
        g.fillStyle = B
        bar(cx, w * 0.27 * Math.max(0, lens - 0.28) * 1.35, y, s + 0.3)
        g.fillStyle = A
        bar(cx, w * 0.12 * Math.max(0, lens - 0.55) * 2.1, y, s + 0.6)
        // bodomlar orasidagi ingichka tig'
        g.fillStyle = B
        bar(cx + w / 2, w * 0.05 * (0.4 + 0.6 * Math.abs(Math.cos(p * Math.PI * 2))), y, s + 0.8)
      }
    }
  },
  flame: ({ g, X, Y }) => {
    const tongues = (k, fill) => {
      g.fillStyle = fill
      g.beginPath()
      g.moveTo(X(-0.02), Y(1.1))
      const tips = [[0.42, 0.93], [0.56, 0.7], [0.47, 0.47], [0.62, 0.27], [0.4, 0.06]]
      let y = 1.1
      tips.forEach(([u, t]) => {
        const e = 0.17 + (u - 0.17) * k
        const next = t - 0.1
        g.bezierCurveTo(X(0.12), Y(y), X(0.24), Y(t + 0.15), X(e), Y(t))
        g.bezierCurveTo(X(0.3 * k + 0.04), Y(t + 0.015), X(0.2), Y(t + 0.03), X(0.17 * k), Y(next))
        y = next
      })
      g.lineTo(X(-0.02), Y(-0.1))
      g.closePath()
      g.fill()
    }
    tongues(1, A)
    tongues(0.5, B)
  },
  racing: ({ g, X, Y, flip }, number) => {
    const r = (Y(0) - Y(1)) * 0.36
    const [x, y] = [X(0.445), Y(0.56)]
    g.fillStyle = B
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill()
    g.strokeStyle = A
    g.lineWidth = r * 0.09
    g.beginPath(); g.arc(x, y, r * 0.88, 0, 7); g.stroke()
    g.save()
    g.translate(x, y)
    if (flip) g.scale(-1, 1) // o'ng tomonda ham raqam to'g'ri o'qiladi
    g.fillStyle = A
    g.font = `italic 700 ${r * (number.length > 2 ? 0.92 : 1.25)}px "Barlow Condensed", Arial, sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(number, -r * 0.04, r * 0.06)
    g.restore()
  },
}
// Ustidan: x bo'yicha tasmalar [boshi, oxiri] metr (− chap)
const STRIPES = {
  racing: [[-0.27, -0.06], [0.06, 0.27]],
  center: [[-0.27, -0.06], [0.06, 0.27]],
  offset: [[-0.52, -0.24], [-0.21, -0.185]],
}

function drawVinyl(ctx, id, car, number) {
  const { top, side } = ctx
  const t = top.getContext('2d')
  t.globalCompositeOperation = 'source-over'
  t.fillStyle = '#000'
  t.fillRect(0, 0, top.width, top.height)
  const px = (x) => ((x / TOP.x + 1) / 2) * top.width
  t.fillStyle = A
  for (const [a, b] of STRIPES[id] ?? []) t.fillRect(px(a), 0, px(b) - px(a), top.height)
  if (car.panels?.hood?.outline) {
    // kapot konturi — yashil kanal
    const half = car.panels.hood.outline
    const pts = [...half, ...half.map(([x, z]) => [-x, z]).reverse()]
    t.globalCompositeOperation = 'lighter'
    poly(t, '#00ff00', pts.map(([x, z]) => [px(x), ((z / TOP.z + 1) / 2) * top.height]))
  }
  const s = side.getContext('2d')
  s.fillStyle = '#000'
  s.fillRect(0, 0, SW, SH * 2)
  if (SIDE[id]) {
    // chap tomon yuqorida, o'ng tomon pastda (o'ngda z teskari o'qiladi — naqsh oynadagidek)
    for (const [k, flip] of [[0, false], [1, true]]) {
      s.save()
      s.beginPath()
      s.rect(0, k * SH, SW, SH)
      s.clip()
      s.translate(0, k * SH)
      sideDraw(s, car, flip, (q) => SIDE[id](q, number))
      s.restore()
    }
  }
}

/** body — kuzov materiali, meshes — undagi mesh'lar (zavod holatida). Qaytaradi: { set, colors } */
export function createBodyPaint(body, meshes, cfg, carbonMap, aniso) {
  const list = panelsOf(cfg)
  const box = ([a, b]) => new THREE.Box3(new THREE.Vector3(...a), new THREE.Vector3(...b))
  const specs = list.filter((id) => cfg.panels[id].box).map((id) => {
    const [a, b] = cfg.panels[id].box
    return { n: IDS.indexOf(id) + 1, box: box([a, b]), twin: a[0] > 0 && box([[-b[0], a[1], a[2]], [-a[0], b[1], b[2]]]) }
  })
  for (const m of meshes) addAttributes(m, specs)

  const top = canvas(1024, 2048)
  const side = canvas(SW, SH * 2)
  const tex = { top: maskTexture(top, aniso), side: maskTexture(side, aniso) }
  const u = {
    uPanel: { value: IDS.map(() => new THREE.Color()) },
    uCarbon: { value: IDS.map(() => 0) },
    uCarbonMap: { value: carbonMap },
    uTop: { value: tex.top },
    uSide: { value: tex.side },
    uVinyl: { value: new THREE.Color('#ffffff') },
    uVinyl2: { value: new THREE.Color('#ffffff') },
    uHood: { value: cfg.panels?.hood?.outline ? 1 : 0 },
  }
  body.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = `attribute vec3 aCar;\nattribute vec3 aPaint;\nvarying vec3 vCar;\nvarying vec3 vPaint;\n${sh.vertexShader}`.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n  vCar = aCar;\n  vPaint = aPaint;')
    sh.fragmentShader = `
      varying vec3 vCar;
      varying vec3 vPaint;
      uniform vec3 uPanel[${IDS.length}];
      uniform float uCarbon[${IDS.length}];
      uniform sampler2D uCarbonMap, uTop, uSide;
      uniform vec3 uVinyl, uVinyl2;
      uniform float uHood;
      ${sh.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 topMask = texture2D(uTop, vec2(vCar.x / ${TOP.x.toFixed(2)}, vCar.z / ${TOP.z.toFixed(2)}) * 0.5 + 0.5).rgb;
        float hood = uHood * vPaint.z * topMask.g;
        int id = int(vPaint.x + 0.5);
        if (id > 0) diffuseColor.rgb = mix(uPanel[id - 1], texture2D(uCarbonMap, vCar.xz).rgb, uCarbon[id - 1]);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(uPanel[0], texture2D(uCarbonMap, vCar.xz).rgb, uCarbon[0]), hood);
        float across = (vCar.z / ${TOP.z.toFixed(2)}) * 0.5 + 0.5;
        float v = (1.0 - vCar.y / ${SIDE_H.toFixed(1)}) * 0.5;
        vec3 sideMask = texture2D(uSide, vCar.x < 0.0 ? vec2(across, v) : vec2(1.0 - across, v + 0.5)).rgb;
        float isSide = smoothstep(0.55, 0.62, vPaint.y) * step(0.55, abs(vCar.x));
        vec2 mask = mix(vec2(topMask.r, 0.0), sideMask.rb, isSide) * vPaint.z * (id == ${IDS.indexOf('mirrors') + 1} ? 0.0 : 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, uVinyl2, mask.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, uVinyl, mask.x);
      }`)
  }
  body.needsUpdate = true

  const c = new THREE.Color()
  let last = ''
  return {
    // har kadrda: panel ranglari silliq o'tadi ('stock' — kuzov rangi, 'carbon' — karbon plyonka)
    update(b, k) {
      IDS.forEach((id, i) => {
        const v = list.includes(id) ? b.panels[id] : 'stock'
        const p = u.uPanel.value[i]
        if (v === 'stock' || v === 'carbon') p.lerp(body.color, v === 'stock' && p.equals(body.color) ? 1 : Math.min(1, k * 1.6))
        else p.lerp(c.set(v), k)
        u.uCarbon.value[i] += ((v === 'carbon' ? 1 : 0) - u.uCarbon.value[i]) * k
      })
    },
    reset() {
      for (const p of u.uPanel.value) p.copy(body.color)
    },
    vinyl(id, color, number) {
      u.uVinyl.value.set(color)
      // ikkinchi rang: och rangga — qora, to'qqa — oq
      const l = u.uVinyl.value.r * 0.21 + u.uVinyl.value.g * 0.72 + u.uVinyl.value.b * 0.07
      u.uVinyl2.value.set(id === 'flame' ? '#ffb000' : l > 0.4 ? '#0b0b0d' : '#f4f4f2')
      const key = `${id}|${number}`
      if (key === last) return
      last = key
      drawVinyl({ top, side }, id, cfg, number)
      tex.top.needsUpdate = tex.side.needsUpdate = true
    },
  }
}
