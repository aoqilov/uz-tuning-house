import * as THREE from 'three'
import { surfaceLayer } from './surfaces'

// ─────────────────────────────────────────────────────────────────────────────
//  BYD salonining tiniq detallari uchun materiallar va chizmalar (CabinDetail.jsx ishlatadi).
//  Modeldagi salon bitta 512 px rasm bilan qoplangan: ekran, tugma, deflektorlar xira edi.
//  Bu yerda hammasi kodda chiziladi — tashqi rasm yoki tekstura fayli yo'q.
//  Koordinatalar: metr, mashina oldi −Z, chap −X (o'lchamlar modeldan nur bilan o'lchangan).
// ─────────────────────────────────────────────────────────────────────────────

const FONT = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

const circle = (g, x, y, r) => {
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
}
const text = (g, s, x, y, size, color, weight = 500, align = 'center') => {
  g.font = `${weight} ${size}px ${FONT}`
  g.textAlign = align
  g.textBaseline = 'middle'
  g.fillStyle = color
  g.fillText(s, x, y)
}

function sky(g, w, h) {
  const gr = g.createLinearGradient(0, 0, 0, h)
  gr.addColorStop(0, '#e6eff3')
  gr.addColorStop(0.55, '#cfe3ec')
  gr.addColorStop(1, '#8fc0d6')
  g.fillStyle = gr
  g.fillRect(0, 0, w, h)
  // uzoqdagi tog'lar
  for (const [y, a, amp, f] of [[0.66, 0.25, 0.05, 5], [0.76, 0.3, 0.045, 8], [0.86, 0.4, 0.03, 11]]) {
    g.fillStyle = `rgba(74,140,172,${a})`
    g.beginPath()
    g.moveTo(0, h)
    for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (y + amp * Math.sin((x / w) * f + y * 40) + amp * 0.4 * Math.sin((x / w) * f * 2.7)))
    g.lineTo(w, h)
    g.fill()
  }
}

// Markaziy ekran
const screenTexture = () =>
  canvasTex(1632, 960, (g, w, h) => {
    sky(g, w, h)
    const now = new Date()
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    text(g, 'DRAGSPEED42', 40, 34, 26, '#29414d', 600, 'left')
    text(g, '24°C    5G', w - 40, 34, 26, '#29414d', 500, 'right')
    text(g, time, w / 2, 128, 84, '#1d313b', 300)
    const dials = [['Navigatsiya', "Yo'l ochiq", '#2d8fbe'], ['Musiqa', 'Ijro etilmoqda', '#3fae49'], ['Radio', '101.0 FM', '#1f3f8f']]
    dials.forEach(([name, sub, col], i) => {
      const x = w * (0.2 + i * 0.3)
      const y = 430
      g.fillStyle = 'rgba(255,255,255,0.5)'
      circle(g, x, y, 178)
      g.fill()
      g.strokeStyle = 'rgba(255,255,255,0.95)'
      g.lineWidth = 5
      g.stroke()
      g.fillStyle = col
      circle(g, x, y, 84)
      g.fill()
      g.fillStyle = '#fff'
      g.beginPath()
      if (i === 0) [[0, -46], [36, 40], [0, 20], [-36, 40]].forEach(([a, b]) => g.lineTo(x + a, y + b))
      else if (i === 1) [[-22, -36], [40, 0], [-22, 36]].forEach(([a, b]) => g.lineTo(x + a, y + b))
      else {
        g.rect(x - 26, y - 34, 18, 68)
        g.rect(x + 8, y - 34, 18, 68)
      }
      g.fill()
      text(g, name, x, y - 124, 30, '#1d313b', 600)
      text(g, sub, x, y + 126, 26, '#3d5662')
    })
    // pastki panel: iqlim va yorliqlar
    g.fillStyle = 'rgba(18,38,48,0.72)'
    g.beginPath()
    g.roundRect(60, h - 150, w - 120, 112, 36)
    g.fill()
    text(g, '22.0°', 190, h - 94, 52, '#fff', 400)
    text(g, '22.0°', w - 190, h - 94, 52, '#fff', 400)
    g.strokeStyle = '#fff'
    g.lineWidth = 6
    for (let i = 0; i < 6; i++) {
      const x = w / 2 + (i - 2.5) * 150
      const y = h - 94
      g.beginPath()
      if (i === 0) g.roundRect(x - 24, y - 24, 48, 48, 10)
      else if (i === 1) { g.moveTo(x - 28, y); g.lineTo(x, y - 26); g.lineTo(x + 28, y); g.moveTo(x - 18, y - 4); g.lineTo(x - 18, y + 26); g.lineTo(x + 18, y + 26); g.lineTo(x + 18, y - 4) }
      else if (i === 2) g.arc(x, y, 26, 0, 7)
      else if (i === 3) for (const a of [0, 1, 2]) { const c = Math.cos(a * 1.047) * 28; const s = Math.sin(a * 1.047) * 28; g.moveTo(x - c, y - s); g.lineTo(x + c, y + s) }
      else if (i === 4) { g.moveTo(x - 30, y + 10); g.lineTo(x - 18, y - 16); g.lineTo(x + 18, y - 16); g.lineTo(x + 30, y + 10); g.closePath() }
      else for (const d of [-16, 0, 16]) { g.moveTo(x - 26, y + d); g.lineTo(x + 26, y + d) }
      g.stroke()
    }
  })

// Asboblar paneli
const clusterTexture = () =>
  canvasTex(1536, 512, (g, w, h) => {
    sky(g, w, h)
    const dial = (x, v, unit, k, col) => {
      g.lineCap = 'round'
      g.lineWidth = 22
      g.strokeStyle = 'rgba(30,60,76,0.22)'
      g.beginPath()
      g.arc(x, h * 0.54, 160, Math.PI * 0.8, Math.PI * 2.2)
      g.stroke()
      g.strokeStyle = col
      g.beginPath()
      g.arc(x, h * 0.54, 160, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * k))
      g.stroke()
      text(g, v, x, h * 0.5, 118, '#17303c', 300)
      text(g, unit, x, h * 0.72, 34, '#2f4c59')
    }
    dial(290, '0', 'km/h', 0.02, '#2d8fbe')
    dial(w - 290, '86', '% quvvat', 0.86, '#3fae49')
    // o'rtada mashina (tepadan) va P
    g.fillStyle = '#27424f'
    g.beginPath()
    g.roundRect(w / 2 - 42, 150, 84, 190, 30)
    g.fill()
    g.fillStyle = '#9ec6d8'
    g.beginPath()
    g.roundRect(w / 2 - 30, 196, 60, 40, 10)
    g.roundRect(w / 2 - 30, 284, 60, 26, 8)
    g.fill()
    text(g, 'P', w / 2, 92, 74, '#1b7f2b', 700)
    text(g, 'R   N   D', w / 2, 396, 38, '#47626e', 600)
    text(g, '1 080 km', w / 2, 456, 38, '#17303c')
  })

// Selektor atrofidagi yaltiroq qora panel (tepasi — mashina oldi)
const consoleTexture = () =>
  canvasTex(1024, 704, (g, w, h) => {
    g.fillStyle = '#060708'
    g.fillRect(0, 0, w, h)
    const mark = (s, x, y, on) => {
      text(g, s, x, y, 34, '#eef3f5', 600)
      g.fillStyle = on ? '#ff9d3c' : '#dfe6e9'
      g.fillRect(x - 34, y + 34, 68, 7)
    }
    ;[['START', 120, 110, 1], ['AUTO', 120, 300], ['EV', 290, 110], ['SPORT', 290, 300]].forEach((a) => mark(...a))
    ;[['P', w - 290, 110, 1], ['HOLD', w - 290, 300], ['A/C', w - 120, 110], ['MAX', w - 120, 300]].forEach((a) => mark(...a))
    g.strokeStyle = '#8f999d'
    g.lineWidth = 5
    g.strokeRect(w / 2 - 105, 24, 210, h - 48)
    text(g, 'P', w / 2, h - 110, 92, '#ffffff', 700)
    g.strokeStyle = 'rgba(200,210,214,0.35)'
    g.lineWidth = 3
    for (const x of [205, w - 205]) {
      g.beginPath()
      g.moveTo(x, 50)
      g.lineTo(x, 390)
      g.stroke()
    }
  })

// Yo'lovchi oldidagi nurli chiziqlar (alfa — yorqinlik)
const barsTexture = () =>
  canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    let seed = 5
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let row = 0; row < 11; row++) {
      let x = 20 + r() * 120
      while (x < w - 60) {
        const len = 40 + r() * 190
        const k = Math.max(0.12, 1 - x / w) * (0.6 + r() * 0.4)
        g.fillStyle = `rgba(255,255,255,${k})`
        g.beginPath()
        g.roundRect(x, 20 + row * 21, Math.min(len, w - 20 - x), 7, 3)
        g.fill()
        x += len + 24 + r() * 80
      }
    }
  })

const wheelIconsTexture = () =>
  canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#0a0b0d'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#2b3034'
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(0, h / 2)
    g.lineTo(w, h / 2)
    g.moveTo(w / 2, 0)
    g.lineTo(w / 2, h)
    g.stroke()
    ;[['◂', 0, 0], ['▸', 1, 0], ['＋', 0, 1], ['－', 1, 1]].forEach(([s, i, j]) => text(g, s, w * (0.25 + i * 0.5), h * (0.27 + j * 0.48), 84, '#e6ecef', 600))
  })

const logoTexture = () =>
  canvasTex(512, 160, (g, w, h) => {
    g.strokeStyle = '#fff'
    g.lineWidth = 15
    g.lineCap = g.lineJoin = 'round'
    g.beginPath()
    // B
    g.moveTo(50, 45); g.lineTo(150, 45); g.lineTo(150, 80); g.lineTo(50, 80); g.moveTo(150, 80); g.lineTo(160, 115); g.lineTo(50, 115)
    // Y
    g.moveTo(200, 45); g.lineTo(200, 80); g.lineTo(312, 80); g.lineTo(312, 45); g.moveTo(256, 80); g.lineTo(256, 118)
    // D
    g.moveTo(352, 45); g.lineTo(440, 45); g.quadraticCurveTo(466, 45, 466, 80); g.quadraticCurveTo(466, 115, 440, 115); g.lineTo(352, 115)
    g.stroke()
  })

// ── Eshik chizmasi: kanallar — material og'irligi ────────────────────────────
// R — yuqori charm (doors zonasi), G — och panel (lower zonasi), B — silliqlangan metall; qora — yaltiroq qora
export const DOOR = { z0: -0.92, z1: 1.215, y0: 0.4, y1: 1.33 }

const doorTexture = () =>
  canvasTex(2048, 896, (g, W, H) => {
    const X = (z) => ((z - DOOR.z0) / (DOOR.z1 - DOOR.z0)) * W
    const Y = (y) => ((DOOR.y1 - y) / (DOOR.y1 - DOOR.y0)) * H
    const rect = (z0, y1, z1, y0, fill) => {
      g.fillStyle = fill
      g.fillRect(X(z0), Y(y1), X(z1) - X(z0), Y(y0) - Y(y1))
    }
    const soft = (y1, y0, top, bottom, ch) => {
      const gr = g.createLinearGradient(0, Y(y1), 0, Y(y0))
      const c = (v) => (ch === 'r' ? `rgb(${v},0,0)` : `rgb(0,${v},0)`)
      gr.addColorStop(0, c(top))
      gr.addColorStop(1, c(bottom))
      return gr
    }
    rect(DOOR.z0, DOOR.y1, DOOR.z1, DOOR.y0, soft(1.06, 0.4, 250, 190, 'g'))
    rect(DOOR.z0, DOOR.y1, DOOR.z1, 1.07, soft(1.33, 1.07, 255, 215, 'r'))
    // choklar
    g.strokeStyle = 'rgba(0,70,0,0.9)'
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(0, Y(0.752))
    g.lineTo(W, Y(0.752))
    g.stroke()
    // eshiklar orasidagi ustun — to'q kulrang mato
    rect(0.165, DOOR.y1, 0.275, DOOR.y0, 'rgb(34,34,0)')
    rect(0.165, DOOR.y1, 0.171, DOOR.y0, '#000')
    rect(0.269, DOOR.y1, 0.275, DOOR.y0, '#000')
  }, false)

const std = (o) => new THREE.MeshStandardMaterial({ envMapIntensity: 0.9, ...o })
const glow = (map, k) => std({ color: '#000000', emissive: '#ffffff', emissiveMap: map, emissiveIntensity: k, roughness: 0.12 })

// Bir model uchun bir marta. Rangi zonaga bog'liqlari Car.jsx'dagi layers orqali bo'yaladi.
export function createCabinMaterials(maxAniso) {
  const tex = {
    screen: screenTexture(), cluster: clusterTexture(), console: consoleTexture(), bars: barsTexture(),
    icons: wheelIconsTexture(), logo: logoTexture(), door: doorTexture(),
  }
  for (const t of Object.values(tex)) t.anisotropy = maxAniso

  const u = { uBase: { value: new THREE.Color() }, uBaseAmt: { value: 0 }, uLight: { value: new THREE.Color() }, uLightAmt: { value: 0 } }
  const door = std({ map: tex.door, roughness: 0.6, metalness: 0, side: THREE.DoubleSide })
  door.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uBase: u.uBase, uLight: u.uLight })
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uBase; uniform vec3 uLight; vec3 doorW;')
      .replace('#include <map_fragment>', `doorW = texture2D(map, vMapUv).rgb;
        diffuseColor.rgb = uBase * doorW.r + uLight * doorW.g + vec3(0.62, 0.64, 0.65) * doorW.b + vec3(0.006);`)
      .replace('#include <roughnessmap_fragment>', `float gloss = 1.0 - clamp(doorW.r + doorW.g + doorW.b, 0.0, 1.0);
        float roughnessFactor = mix(roughness, 0.3, max(doorW.b, gloss * 0.8));`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = doorW.b * 0.85;')
  }
  door.customProgramCacheKey = () => 'cabin-door-v1'
  const stitch = std({ color: '#e07a2c', roughness: 0.7 }) // tikuv — piping zonasi
  const surface = (o = {}, layer) => surfaceLayer(std(o), { thread: stitch.color, aniso: maxAniso, ...layer })
  surfaceLayer(door, { channel: 1, gate: 'clamp(doorW.r * 1.1, 0.0, 1.0)', thread: stitch.color, aniso: maxAniso })

  return {
    u,
    door,
    doorLeather: surface({ color: '#363e48' }), // eshikning yumshoq qismlari — doors zonasi
    doorPanel: surface({ color: '#d3cec3' }), // tirsaklik, tutqich — lower zonasi
    seat: surface({ color: '#2d343e', vertexColors: true }), // o'rindiqlar — seats zonasi
    insert: surface({ color: '#d9d3c6', vertexColors: true }), // o'rindiq o'rtasi — inserts zonasi
    piping: std({ color: '#d9752c', roughness: 0.45 }), // kant — piping zonasi
    stitch,
    belt: std({ color: '#c4121c', roughness: 0.4 }), // kamar qulfi tugmasi
    gloss: std({ color: '#060708', roughness: 0.12 }),
    matte: std({ color: '#121416', roughness: 0.75 }),
    hub: std({ color: '#24272b', roughness: 0.6 }),
    satin: std({ color: '#7d8487', roughness: 0.42, metalness: 0.9 }), // konsol plastinalari
    brushed: std({ color: '#c9cdce', roughness: 0.5, metalness: 0.55 }), // eshikdagi silliqlangan bezak
    metal: std({ color: '#b3babd', roughness: 0.28, metalness: 0.95 }),
    crystal: new THREE.MeshPhysicalMaterial({
      color: '#f2f8fb', roughness: 0.03, transparent: true, opacity: 0.42, clearcoat: 1, clearcoatRoughness: 0,
      emissive: '#a9d8ee', emissiveIntensity: 0.12, depthWrite: false,
    }),
    crystalCore: std({ color: '#d8e6ec', roughness: 0.15, metalness: 0.6, flatShading: true }),
    screen: glow(tex.screen, 0.85),
    cluster: glow(tex.cluster, 0.75),
    console: std({ map: tex.console, emissiveMap: tex.console, emissive: '#ffffff', emissiveIntensity: 0.5, roughness: 0.15 }),
    bars: glow(tex.bars, 0.9),
    icons: std({ map: tex.icons, emissiveMap: tex.icons, emissive: '#ffffff', emissiveIntensity: 0.25, roughness: 0.4 }),
    logo: std({ alphaMap: tex.logo, map: tex.logo, color: '#c9d0d3', transparent: true, metalness: 0.9, roughness: 0.25 }),
  }
}

// ── Model mesh'larini tayyorlash ─────────────────────────────────────────────

// Bog'langan bo'laklarga ajratadi: har biri uchun indeks ro'yxati va chegarasi (metrda)
function components(mesh) {
  const g = mesh.geometry
  const pos = g.attributes.position
  const ix = g.index ? g.index.array : Array.from({ length: pos.count }, (_, i) => i)
  const P = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld))
  const seen = new Map()
  const rep = P.map((v, i) => {
    const k = `${Math.round(v.x * 5000)},${Math.round(v.y * 5000)},${Math.round(v.z * 5000)}`
    if (!seen.has(k)) seen.set(k, i)
    return seen.get(k)
  })
  const par = P.map((_, i) => i)
  const find = (a) => {
    while (par[a] !== a) a = par[a] = par[par[a]]
    return a
  }
  for (let t = 0; t < ix.length; t += 3) for (const j of [1, 2]) par[find(rep[ix[t + j]])] = find(rep[ix[t]])
  const out = new Map()
  for (let t = 0; t < ix.length; t += 3) {
    const r = find(rep[ix[t]])
    if (!out.has(r)) out.set(r, { tris: [], box: new THREE.Box3() })
    const c = out.get(r)
    c.tris.push([ix[t], ix[t + 1], ix[t + 2]])
    for (let j = 0; j < 3; j++) c.box.expandByPoint(P[ix[t + j]])
  }
  return { list: [...out.values()], P }
}

/** Mesh'ni ikkiga bo'ladi: pick(box) rost bo'lgan bo'laklar yangi mesh'ga o'tadi. drop(a,b,c) — olib tashlanadigan uchburchak */
export function splitMesh(mesh, zone, pick, drop) {
  const { list, P } = components(mesh)
  const keep = []
  const moved = []
  for (const c of list) {
    const to = pick(c.box) ? moved : keep
    for (const t of c.tris) if (!drop?.(...t.map((i) => P[i]))) to.push(...t)
  }
  const g = mesh.geometry
  const other = g.clone()
  other.setIndex(moved)
  const base = g.clone()
  base.setIndex(keep)
  mesh.geometry = base
  const m = new THREE.Mesh(other, mesh.material)
  m.name = `${mesh.name}_${zone}`
  m.userData = { ...mesh.userData, zone, orig: { ...mesh.userData.orig } }
  m.position.copy(mesh.position)
  m.quaternion.copy(mesh.quaternion)
  m.scale.copy(mesh.scale)
  mesh.parent.add(m)
  m.updateMatrixWorld(true)
  return m
}

// Metrdagi "quti" UV (uv1) — charm donachasi hamma joyda bir xil kattalikda bo'lishi uchun
export function boxUV(mesh, name = 'uv1') {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
  const pos = g.attributes.position
  const uv = new Float32Array(pos.count * 2)
  const v = [0, 1, 2].map(() => new THREE.Vector3())
  const n = new THREE.Vector3()
  const e = new THREE.Vector3()
  for (let i = 0; i < pos.count; i += 3) {
    v.forEach((p, j) => p.fromBufferAttribute(pos, i + j).applyMatrix4(mesh.matrixWorld))
    n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0]))
    const [x, y, z] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)]
    v.forEach((p, j) => {
      const [a, b] = x > y && x > z ? [p.z, p.y] : y > z ? [p.x, p.z] : [p.x, p.y]
      uv[(i + j) * 2] = a
      uv[(i + j) * 2 + 1] = b
    })
  }
  g.setAttribute(name, new THREE.BufferAttribute(uv, 2))
  mesh.geometry = g
}

// Eshik: UV yon tomondan (z, y) proyeksiya — doorTexture shu maydonda chizilgan
export function doorUV(mesh) {
  const g = mesh.geometry.clone()
  const pos = g.attributes.position
  const uv = new Float32Array(pos.count * 2)
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
    uv[i * 2] = (p.z - DOOR.z0) / (DOOR.z1 - DOOR.z0)
    uv[i * 2 + 1] = (p.y - DOOR.y0) / (DOOR.y1 - DOOR.y0)
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  mesh.geometry = g
}
