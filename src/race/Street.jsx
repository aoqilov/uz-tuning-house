import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Mirror } from '../scene/Mirror'
import { rng, stains, texture } from '../scene/NightStreet'
import { CLEAR, FACADES, buildHouses } from './buildings'
import plan from './karimov.json'
import {
  Crowd, FROM, Horizon, asphalt, keep, Instances, LAMPS, LEN, STEP, StartTree, TO,
  bake as bakeWith, basic, box, cell, checker, flat, gateTexture, leaves, numbersTexture, skylineTexture,
} from './Track'
import { ADS, BOARDS, LANE_W, MAX_PLAYERS, laneX, walls } from './tracks'

// ─────────────────────────────────────────────────────────────────────────────
//  Trassa: Islom Karimov ko'chasi (Toshkent), kechasi. Start chizig'i z = 0, mashinalar sharqqa, −Z ga yuradi.
//  Binolarning o'rni, shakli va qavati haqiqiy: karimov.json (OpenStreetMap, tools/kocha.mjs), ko'rinishi — buildings.js.
//
//  Kesim (chapdan o'ngga): binolar | yo'lka | qarshi yo'l | ajratgich | 4 ta poyga polosasi | gazon | yo'lka | binolar.
//  Reklama to'siqlari (Wall) o'yinchilar soniga qarab yon tomonga suriladi, qolgan hammasi qimirlamaydi.
//  Yorug'lik Track.jsx dagidek vertex rangiga yozilgan, haqiqiy "light" yo'q.
// ─────────────────────────────────────────────────────────────────────────────

const HALF = 11.6 // poyga yo'lining yarim eni
const MID = (FROM + TO) / 2
const LAMP_Y = 10
const HEADS = [-28.5, -15.7, -9.4, 9.4] // chiroq kallaklari (x)
const CROSS = [[-128, 28], [-1018, 24]] // kesishadigan ko'chalar [z, eni]: Furqat, Olmazor
const inCross = (z, pad = 0) => CROSS.some(([c, w]) => Math.abs(z - c) < w / 2 + pad)
const SEATS = (length) => [[2, 70], [60 - length, 90]] // tribunalar [boshi, uzunligi]
const ADS_AT = [-190, -345, -560, -720, -885, -1070] // katta shchitlar

function glow(x, y, z) {
  const k = Math.round((FROM - 20 - z) / STEP)
  let s = 0
  for (let i = k - 1; i <= k + 1; i++) {
    const dz = (z - (FROM - 20 - i * STEP)) ** 2 + (LAMP_Y - y) ** 2
    for (const lx of HEADS) s += 1 / (1 + ((x - lx) ** 2 + dz) / 56) ** 1.6
  }
  return s
}
const bake = (geo, color, amb, gain) => bakeWith(geo, color, amb, gain, glow)
const slab = (x0, x1, y, z0 = FROM, z1 = TO, step = 3) => {
  const [w, l] = [x1 - x0, z0 - z1]
  return new THREE.PlaneGeometry(w, l, Math.max(1, Math.round(w / step)), Math.max(1, Math.round(l / 5))).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2)
}

/* ── Teksturalar ── */

// Poyga yo'li: 1 tekstura = 23.2 × 23.2 m. 4 polosa, har birida rezina izi
const roadTexture = () =>
  texture(2048, 2048, (g, S) => {
    const m = S / (HALF * 2)
    const X = (x) => (x + HALF) * m
    g.fillStyle = '#74757c'
    g.fillRect(0, 0, S, S)
    asphalt(g, S, 512, 10000)
    stains(g, S, 26, 12, '16,16,22', 0.4)
    for (let i = 0; i < MAX_PLAYERS; i++)
      for (const dx of [-0.8, 0.8]) {
        const x = laneX(i, MAX_PLAYERS) + dx
        const gr = g.createLinearGradient(X(x - 0.36), 0, X(x + 0.36), 0)
        gr.addColorStop(0, 'rgba(10,10,14,0)')
        gr.addColorStop(0.5, 'rgba(10,10,14,0.4)')
        gr.addColorStop(1, 'rgba(10,10,14,0)')
        g.fillStyle = gr
        g.fillRect(X(x - 0.36), 0, 0.72 * m, S)
      }
    g.fillStyle = '#f4f4f0'
    for (const x of [-2, 2]) g.fillRect(X(x * LANE_W - 0.08), 0, 0.16 * m, S)
    for (const x of [-1, 0, 1]) for (let i = 0; i < 3; i++) g.fillRect(X(x * LANE_W - 0.07), (i * S) / 3, 0.14 * m, S * 0.17)
  }, true)

export const AD_W = 24 // bitta reklama banerining eni, m
export const adsTexture = () =>
  texture(4096, 48 * ADS.length * 2, (g, w, h) => {
    // har reklama alohida qatorda: yozuv tiniq chiqadi
    const row = h / ADS.length
    ADS.forEach(({ text, bg, fg }, i) => {
      g.fillStyle = bg
      g.fillRect(0, i * row, w, row)
      g.fillStyle = fg
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = 'italic 900 66px "Arial Black", Arial, sans-serif'
      const fit = Math.min(1.6, (w * 0.94) / g.measureText(text).width)
      g.save()
      g.translate(w / 2, (i + 0.5) * row + 4)
      g.scale(fit, 1) // baner uzun va past: harflar eniga cho'ziladi
      g.fillText(text, 0, 0)
      g.restore()
    })
  })

export const boardsTexture = () =>
  texture(1024, 512 * BOARDS.length, (g, w, h) => {
    const row = h / BOARDS.length
    BOARDS.forEach(({ lines, bg, fg }, i) => {
      g.fillStyle = bg
      g.fillRect(0, i * row, w, row)
      g.strokeStyle = fg
      g.lineWidth = 8
      g.strokeRect(20, i * row + 20, w - 40, row - 40)
      g.fillStyle = fg
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      lines.forEach((line, k) => {
        g.font = 'italic 900 96px "Arial Black", Arial, sans-serif'
        const fit = Math.min(1, (w - 110) / g.measureText(line).width)
        g.font = `italic 900 ${96 * fit}px "Arial Black", Arial, sans-serif`
        g.fillText(line, w / 2, (i + 0.5) * row + (k - (lines.length - 1) / 2) * 118 + 6)
      })
    })
  })
// teksturaning i-qatori (jami n ta), tepadan sanaladi
export const rowUv = (geo, i, n) => {
  const uv = geo.attributes.uv
  for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / n)
  return geo
}

/* ── Ko'cha ── */

function buildStreet(length) {
  const r = rng(5)
  const road = new THREE.PlaneGeometry(HALF * 2, LEN, 15, Math.round(LEN / 3)).rotateX(-Math.PI / 2).translate(0, 0, MID)
  const uv = road.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, -road.attributes.position.getZ(i) / (HALF * 2))
  bake(road, '#ffffff', 0.42, 8.5)
  road.rotateX(Math.PI / 2) // MeshReflectorMaterial normalni +Z deb oladi

  const plain = []
  const add = (g, col, amb, gain) => plain.push(bake(flat(g), col, amb, gain))
  // yer: qarshi yo'l, yo'lkalar, gazon, orqadagi maydon
  add(slab(-31, -13.4, -0.02), '#4d4f57', 0.3, 4.6)
  for (const [x0, x1, col] of [[HALF + 0.3, 18, '#22331f'], [18, 24, '#7d766c'], [24, 34, '#26331f'], [-38, -31.3, '#7d766c'], [-48, -38, '#26331f']])
    add(slab(x0, x1, 0.02), col, 0.24, 3)
  for (const s of [-1, 1]) add(slab(s > 0 ? 34 : -250, s > 0 ? 250 : -48, -0.05, FROM, TO, 40), '#2c3036', 0.3, 2)
  // qarshi yo'lning chiziqlari (5 qator)
  for (const x of [-30.7, -13.8]) add(slab(x - 0.07, x + 0.07, 0), '#d9d9d4', 0.4, 5)
  for (const x of [-27.2, -23.8, -20.4, -17]) for (let z = FROM; z > TO; z -= 12) add(box(0.14, 0.01, 4, x, 0, z), '#d9d9d4', 0.4, 5)
  // kesishadigan ko'chalar: gazon va yo'lka ustidan asfalt
  for (const [z, w] of CROSS)
    for (const [x0, x1] of [[-250, -31], [HALF + 0.3, 250]]) add(slab(x0, x1, 0.035, z + w / 2, z - w / 2), '#4a4c54', 0.32, 4)
  // ajratgich va bordyurlar (chorrahalarda uziladi)
  for (let z = FROM; z > TO; z -= 10) {
    if (inCross(z - 5, 5)) continue
    add(box(1.7, 0.2, 10, -12.6, 0.1, z - 5, 2), '#d5d6d8', 0.24, 3)
    add(box(1.1, 0.04, 10, -12.6, 0.21, z - 5, 2), '#8f4a40', 0.24, 3) // qizil plitka
    for (const x of [HALF + 0.15, -31.15]) add(box(0.3, 0.2, 10, x, 0.08, z - 5, 2), '#b5b6bb', 0.22, 3)
  }
  // chiroq ustunlari: o'rtada qo'sh yelkali, chetlarda bittadan
  for (const z of LAMPS)
    for (const [x, x0, x1] of [[-12.6, -15.9, -9.2], [12.6, 9.2, 12.6], [-31.7, -31.7, -28.2]]) {
      add(box(0.18, LAMP_Y + 0.2, 0.18, x, (LAMP_Y + 0.2) / 2, z), '#5a606c', 0.35, 1.2)
      add(box(x1 - x0, 0.1, 0.13, (x0 + x1) / 2, LAMP_Y + 0.2, z), '#5a606c', 0.35, 1.2)
      add(new THREE.CylinderGeometry(0.34, 0.24, 1.3, 8).translate(x, LAMP_Y - 1, z), '#24407c', 0.8, 0) // ko'k naqshli fonus
    }
  // darvozalar: hamma 4 polosa ustida
  for (const z of [-4, -length]) {
    for (const x of [-12.6, 12.6]) add(box(0.6, 7.6, 0.6, x, 3.8, z), '#3a414c', 0.5, 2)
    for (const y of [6.25, 8]) add(box(25.8, 0.26, 0.8, 0, y, z), '#3a414c', 0.5, 2)
  }
  // tribunalar: o'ngda gazonda, chapda yopilgan qarshi yo'lda
  const crowd = []
  for (const [z0, len] of SEATS(length))
    for (const s of [-1, 1])
      for (let row = 0; row < 5; row++) {
        const x = s * (13.9 + row * 1.05)
        const y = 0.9 + row * 0.55
        add(box(1.05, y, len, x, y / 2, z0 - len / 2, 12), row % 2 ? '#4d5564' : '#424a58', 0.4, 2.4)
        for (let z = z0 - 0.6; z > z0 - len; z -= 0.68) if (r() < 0.7) crowd.push([x + (r() - 0.5) * 0.3, y, z + (r() - 0.5) * 0.25, 0.85 + r() * 0.3, r()])
      }
  const seats = SEATS(length)
  const bySeats = (z, pad) => seats.some(([z0, len]) => z < z0 + pad && z > z0 - len - pad)

  // katta reklama shchitlari: navbat bilan o'ngda va chapda, poygachilarga qarab turadi
  const signs = []
  ADS_AT.filter((z) => !bySeats(z, 8)).forEach((z, i) => {
    const x = i % 2 ? -22.5 : 18.6
    signs.push(rowUv(new THREE.PlaneGeometry(11, 5.5).translate(x, 7.6, z + 0.24), i % BOARDS.length, BOARDS.length))
    add(box(11.4, 5.9, 0.4, x, 7.6, z), '#20252d', 0.6, 1)
    for (const dx of [-3.6, 3.6]) add(box(0.34, 4.8, 0.34, x + dx, 2.4, z), '#5a606c', 0.4, 2)
  })

  // masofa raqamlari: har bir polosada va yon tomonda
  const nums = []
  const boards = []
  for (let i = 0; i < 9 && (i + 1) * 100 < length; i++) {
    const z = -(i + 1) * 100
    for (let k = 0; k < MAX_PLAYERS; k++) nums.push(cell(new THREE.PlaneGeometry(2.3, 3.4).rotateX(-Math.PI / 2).translate(laneX(k, MAX_PLAYERS), 0.004, z), i))
    for (const x of [-12.6, 12.6]) {
      boards.push(cell(new THREE.PlaneGeometry(2.6, 1.7).translate(x, 3.6, z + 0.09), i))
      add(box(2.7, 1.3, 0.12, x, 3.6, z), '#0d1016', 1, 0)
      add(box(0.12, 3.6, 0.12, x, 1.8, z), '#5a606c', 0.4, 2)
    }
  }
  const houses = buildHouses(add)

  // daraxtlar: ko'chaning ikki yonida qator (chinorlar), orqada siyrakroq
  const trees = []
  const far = []
  const taken = plan.binolar.map(({ p }) => [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))])
  const free = (x, z, pad) => !taken.some(([x0, x1, z0, z1]) => x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad)
  const plant = (list, x, z, h, pad) => !inCross(z, 4) && free(x, z, pad) && list.push({ x, z, h, turn: (r() - 0.5) * 0.9 })
  for (let z = FROM; z > TO; z -= 11) {
    if (!bySeats(z, 5) && !ADS_AT.some((s, i) => i % 2 === 0 && z > s - 8 && z < s + 75)) plant(trees, 15.2 + r(), z + (r() - 0.5) * 3, 7 + r() * 3.5, 2)
    plant(trees, -33 - r() * 0.8, z + (r() - 0.5) * 3, 7 + r() * 3.5, 2)
    if (r() < 0.75) plant(far, 27 + r() * 5, z + r() * 6, 6 + r() * 5, 4)
    if (r() < 0.75) plant(far, -41 - r() * 7, z + r() * 6, 6 + r() * 5, 4)
    if (r() < 0.6) plant(far, (r() < 0.5 ? -1 : 1) * (56 + r() * 40), z + r() * 8, 8 + r() * 5, 6)
  }

  const all = { plain, signs, nums, boards }
  for (const g of plain) for (const k of ['normal', 'uv']) g.deleteAttribute(k) // xotira: MeshBasicMaterial ga kerak emas
  const geo = Object.fromEntries(Object.entries(all).map(([k, list]) => [k, mergeGeometries(list)]))
  Object.values(all).flat().forEach((g) => g.dispose())
  return { ...geo, road, ...houses, crowd, trees, far }
}

// Bitta daraxt, balandligi 1: yo'lga (−X) va chiroqqa qaragan tomoni yorug', ichi va orqasi to'q
export function treeGeometry(seed, detail) {
  const r = rng(seed)
  const list = [flat(new THREE.CylinderGeometry(0.012, 0.022, 0.5, 5).translate(0, 0.25, 0))]
  const top = [[0, 0.62, 0, 0.2]]
  for (let k = 0; k < 5; k++) {
    const a = k * 1.26 + r()
    top.push([Math.cos(a) * 0.15, 0.5 + r() * 0.34, Math.sin(a) * 0.15, 0.12 + r() * 0.05])
  }
  for (const [x, y, z, R] of top) {
    const g = flat(leaves(R, r, detail))
    // normal — to'p markazidan tashqariga: qirralar bilinmaydi, barg silliq soyalanadi
    const [p, n] = [g.attributes.position, g.attributes.normal]
    for (let i = 0; i < p.count; i++) n.setXYZ(i, p.getX(i) / R, p.getY(i) / R, p.getZ(i) / R)
    list.push(g.translate(x, y, z))
  }
  const g = mergeGeometries(list)
  const [p, n] = [g.attributes.position, g.attributes.normal]
  // barg donadorligi: bir xil nuqtada doim bir xil qiymat (yonma-yon uchburchaklar orasida chok qolmaydi)
  const speck = (i) => {
    const s = Math.sin(p.getX(i) * 913.7 + p.getY(i) * 1571.3 + p.getZ(i) * 2217.1) * 43758.5
    return 0.62 + 0.76 * (s - Math.floor(s))
  }
  const col = new Float32Array(p.count * 3)
  const trunk = list[0].attributes.position.count
  for (let i = 0; i < p.count; i++) {
    const lit = Math.max(0.12, 0.3 + 0.5 * Math.max(0, -n.getX(i)) + 0.3 * n.getY(i) - 0.15 * Math.max(0, n.getX(i))) * (i < trunk ? 1 : speck(i))
    const c = i < trunk ? [0.17, 0.13, 0.1] : [0.115, 0.17, 0.06]
    c.forEach((v, k) => (col[i * 3 + k] = v * lit))
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  list.forEach((x) => x.dispose())
  return g
}

const _o = new THREE.Object3D()
const _c = new THREE.Color()
function Trees({ list, detail, seeds }) {
  const geos = useMemo(() => seeds.map((s) => treeGeometry(s, detail)), [seeds, detail])
  const mat = useMemo(() => basic({ vertexColors: true }), [])
  const refs = useRef([])
  const parts = useMemo(() => seeds.map((_, k) => list.filter((_t, i) => i % seeds.length === k)), [list, seeds])
  useLayoutEffect(() => {
    parts.forEach((part, k) => {
      const m = refs.current[k]
      part.forEach((t, i) => {
        _o.position.set(t.x, 0, t.z)
        _o.rotation.set(0, (t.x < 0 ? Math.PI : 0) + t.turn, 0) // yorug' tomoni doim yo'lga
        _o.scale.setScalar(t.h)
        _o.updateMatrix()
        m.setMatrixAt(i, _o.matrix)
        m.setColorAt(i, _c.setScalar(0.3 + 4 * glow(t.x, t.h * 0.5, t.z)))
      })
      m.instanceMatrix.needsUpdate = true
      m.instanceColor.needsUpdate = true
    })
  }, [parts])
  useEffect(() => () => (geos.forEach((g) => g.dispose()), mat.dispose()), [geos, mat])
  return parts.map((part, k) => <instancedMesh key={`${k}-${part.length}`} ref={(m) => void (refs.current[k] = m)} args={[geos[k], mat, part.length]} frustumCulled={false} />)
}
const FRONT = [3, 14, 25, 36]
const BACK = [7, 18]

/* ── Reklama to'sig'i ── beton + baner; o'yinchilar soni o'zgarsa, yon tomonga silliq suriladi ── */

function buildWall(s) {
  const seg = Math.round(LEN / 5)
  // yorug'lik to'siq turadigan o'rtacha joyda hisoblanadi, keyin geometriya nolga qaytariladi
  const at = s * 9
  const shape = new THREE.Shape([[0, 0], [0.62, 0], [0.42, 0.28], [0.36, 0.9], [0.26, 0.9], [0.2, 0.28]].map(([x, y]) => new THREE.Vector2(x - 0.31, y)))
  const body = bake(flat(new THREE.ExtrudeGeometry(shape, { depth: LEN, steps: seg, bevelEnabled: false }).translate(at, 0, TO)), '#a9abb2', 0.24, 4.2)
  const face = []
  for (let i = 0; i * AD_W < LEN; i++) {
    const g = new THREE.PlaneGeometry(AD_W - 0.15, 1.15, 5, 1).rotateY((-s * Math.PI) / 2).translate(at - s * 0.12, 1.42, FROM - (i + 0.5) * AD_W)
    // chap va o'ngda bir xil reklama ro'parama-ro'para turmasin
    face.push(bake(rowUv(g, (i + (s > 0 ? 0 : 2)) % ADS.length, ADS.length), '#ffffff', 0.55, 3.4))
  }
  const ads = mergeGeometries(face)
  face.forEach((g) => g.dispose())
  for (const g of [body, ads]) g.translate(-at, 0, 0)
  return { body, ads }
}

export function Wall({ side, x, map, plain }) {
  const ref = useRef()
  const geo = useMemo(() => buildWall(side), [side])
  const mat = useMemo(() => basic({ map, vertexColors: true, side: THREE.DoubleSide }), [map])
  // banerlar tepasidagi qaytargichlar: tezlik shulardan seziladi
  const cats = useMemo(() => {
    const out = []
    for (let z = FROM; z > TO; z -= 8) out.push({ pos: [0, 2.04, z], color: side < 0 ? '#ff7a1c' : '#ff3030' })
    return out
  }, [side])
  useEffect(() => () => (geo.body.dispose(), geo.ads.dispose()), [geo])
  useEffect(() => () => mat.dispose(), [mat])
  useLayoutEffect(() => void (ref.current.position.x = x), []) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    const p = ref.current.position
    p.x = Math.abs(p.x - x) < 0.002 ? x : THREE.MathUtils.damp(p.x, x, 5, dt)
  })
  return (
    <group ref={ref} name={`wall_${side < 0 ? 'left' : 'right'}`}>
      <mesh geometry={geo.body} material={plain} frustumCulled={false} />
      <mesh geometry={geo.ads} material={mat} frustumCulled={false} />
      <Instances items={cats}>
        <boxGeometry args={[0.1, 0.08, 0.16]} />
        <meshBasicMaterial color={[2.2, 2.2, 2.2]} toneMapped={false} />
      </Instances>
    </group>
  )
}

export function Street({ length, players }) {
  const { crowd, trees, far, ...geo } = keep(`karimov-${length}`, () => buildStreet(length))
  const tex = keep('karimov-tex', () => {
    const sky = skylineTexture()
    sky.wrapS = THREE.RepeatWrapping
    return {
      road: roadTexture(), ...Object.fromEntries(Object.entries(FACADES).map(([k, make]) => [k, make()])),
      ads: adsTexture(), signs: boardsTexture(), nums: numbersTexture(), sky, check: checker(46, 4), start: gateTexture('START', 'UZ TUNING HOUSE', '#d3ef8a'),
    }
  })
  const { finish } = keep(`marra-${length}`, () => ({ finish: gateTexture('MARRA', `${Math.round(length)} METR`, '#ff5a4a') }))
  const mat = keep('karimov-mat', () => ({
    plain: basic({ vertexColors: true }),
    ...Object.fromEntries(Object.keys(FACADES).map((k) => [k, basic({ map: tex[k], vertexColors: true, fog: !CLEAR.has(k) })])),
    signs: basic({ map: tex.signs, color: new THREE.Color(1.05, 1.05, 1.05) }),
    nums: basic({ map: tex.nums, transparent: true, opacity: 0.75, depthWrite: false }),
    boards: basic({ map: tex.nums, color: new THREE.Color('#d3ef8a').multiplyScalar(1.6), transparent: true, depthWrite: false, toneMapped: false }),
  }))
  const heads = useMemo(() => LAMPS.flatMap((z) => HEADS.map((x) => ({ pos: [x, LAMP_Y + 0.1, z] }))), [])
  const [left, right] = walls(players)

  return (
    <group>
      <mesh geometry={geo.road} rotation-x={-Math.PI / 2} receiveShadow frustumCulled={false}>
        <Mirror
          map={tex.road} vertexColors resolution={512} blur={[220, 60]} mixBlur={0.9} mixStrength={5} mirror={0.7}
          roughness={0.82} metalness={0} color="#8e9098" envMapIntensity={0.15}
        />
      </mesh>
      {Object.keys(mat).map((k) => <mesh key={k} geometry={geo[k]} material={mat[k]} frustumCulled={false} renderOrder={mat[k].transparent ? 1 : 0} />)}
      <Trees list={trees} detail={2} seeds={FRONT} />
      <Trees list={far} detail={1} seeds={BACK} />
      <Wall side={-1} x={left} map={tex.ads} plain={mat.plain} />
      <Wall side={1} x={right} map={tex.ads} plain={mat.plain} />
      <Horizon map={tex.sky} />
      <Crowd list={crowd} />
      <Instances items={heads}>
        <boxGeometry args={[1, 0.09, 0.36]} />
        <meshBasicMaterial color={[5, 4.5, 3.6]} toneMapped={false} />
      </Instances>
      {[[-3.55, tex.start], [0.45 - length, finish]].map(([z, map]) => (
        <group key={z} position={[0, 7.12, z]}>
          {[0, Math.PI].map((turn) => (
            <mesh key={turn} rotation-y={turn} position-z={turn ? -0.9 : 0}>
              <planeGeometry args={[17, 1.5]} />
              <meshBasicMaterial map={map} color={[1.5, 1.5, 1.5]} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
      {/* start chizig'i va marra kataklari */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, -0.15]} renderOrder={1}>
        <planeGeometry args={[LANE_W * 4, 0.3]} />
        <meshBasicMaterial color="#e9ece6" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, -length - 1]} renderOrder={1}>
        <planeGeometry args={[HALF * 2, 2]} />
        <meshBasicMaterial map={tex.check} />
      </mesh>
      <StartTree />
    </group>
  )
}
