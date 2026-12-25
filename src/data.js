import { SLOTS } from './parts/slots'
import { activeParts, hasTrim, partOf } from './parts'
import { DEFAULT_STEER, steerItems } from './steering'
import { STOCK_POWER } from './race/power'
import { hasOwnGears, kindOf, partsOf } from './race/specs'
import { SITE, allowed } from './licences'

// ─────────────────────────────────────────────────────────────
//  Barcha sozlamalar, narxlar va statlar shu yerda.
//  Narxlar — namoyish uchun taxminiy (so'm).
// ─────────────────────────────────────────────────────────────

// ── Mashinalar ──────────────────────────────────────────────
// Qismlar ikki usulda topiladi:
//   { nodes: ['body', /^f_glss_\d+$/] } — node nomi (o'zi yoki ota-node'lari)
//   { mats:  ['CarPaint'] }               — material nomi (Sketchfab modellarida qulay)
// normalize: model masshtabi/yo'nalishi noto'g'ri bo'lsa — uzunlik (m) bo'yicha to'g'rilanadi,
//            flip: true — modelning oldi +Z ga qaragan bo'lsa 180° buriladi.
// noCabin: modelda salon yo'q (oynalari qora) — salon va tonirovka bo'limlari ko'rsatilmaydi, narxga ham qo'shilmaydi.
// wheels.split: 4 g'ildirak bitta mesh'da bo'lsa — yuklashda chorak bo'yicha ajratiladi.

const BYD_SONG_PLUS = {
  id: 'byd-song-plus',
  name: 'BYD Song Plus DM-i',
  brand: 'BYD', model: 'Song Plus DM-i', shape: 'suv', // "Mashina tanlash" ekrani (shape — siluet turi)
  tag: 'CHAMPION · SEAL U DM-i MODELI',
  url: '/models/byd-seal-u.glb',
  credit: '3D model: “2024 BYD Seal U DM-i” — ddiaz-design (Sketchfab), CC BY-NC-SA 4.0. Notijorat demo.',
  normalize: { length: 4.775, flip: true },
  defaultPaint: '#6b6f73',
  parts: {
    body: { mats: ['CarPaint'] },
    glass: { nodes: [/^f_glss_\d+$/, /^b_glss_\d+$/] },
    rims: { mats: ['Chrome_Rim', 'Black_Rim'] },
    headlights: { mats: ['inner_light_glass'] },
    taillights: { mats: ['red_glass'] },
  },
  // Salon Blender'da zonalarga ajratilgan (tools/blender/split_byd_interior.py) — alohida kichik GLB.
  // Yuklanganda asl salon (bitta "interior_Map" atlasi) olib tashlanib, o'rniga shu zonalar qo'yiladi.
  salon: { url: '/models/byd-seal-u-salon.glb', replace: { mats: ['interior_Map'] } },
  // Rul (scene/SteeringWheel.jsx): chambar markazi va qiyaligi modeldagi asl ruldan o'lchangan
  steer: { url: '/models/byd-steering.glb', pos: [-0.397, 1.121, -0.408], tilt: 30.35 },
  doors: true, // ochiladigan eshiklar (scene/hinges.js — kontur shu modelga o'lchangan)
  audio: true, // yukxona audiosi (scene/TrunkAudio.jsx) — orqa eshik ochiladi
  salonMats: true, // qoplama materialini almashtirish mumkin (SALON_MATS)
  zones: ['seats', 'inserts', 'piping', 'dash', 'lower', 'doors', 'console', 'steering', 'headliner', 'floor', 'trim'],
  // Tiniq salon (scene/CabinDetail.jsx): shu zonalarning zavod rangi zoneStock'dan bo'yaladi
  cabin: ['seats', 'inserts', 'piping', 'dash', 'lower', 'doors', 'console', 'steering', 'headliner', 'floor'],
  // "Zavod" katakchasining rangi (modeldagi Blue & Grey salon)
  zoneStock: {
    seats: '#2d343e', inserts: '#d9d3c6', piping: '#d9752c', dash: '#3d4650', lower: '#d3cec3', doors: '#363e48',
    console: '#2d343e', steering: '#2f363f', headliner: '#34363a', floor: '#242527', trim: '#5d6a78',
  },
  wheels: { split: ['Black_Rim', 'Chrome_Rim', 'tire', 'caliper1', 'Rim_Badges'], hub: 'tire' },
  // Disk modellari va o'lchamlari (scene/wheels.js). Zavod: 235/50 R19, balon diametri 72 sm.
  // Chegaralar g'ildirak arkasiga o'lchangan: 78 sm balon 5 sm pasaytirilganda ham tegmaydi.
  wheelKit: { width: 235, stock: { inch: 19, tire: 72 }, inch: [17, 22], tire: [67, 78], mesh: { tire: ['tire'], brake: ['caliper1'], badge: ['Rim_Badges'] } },
  // Alohida bo'yaladigan qismlar: box — modeldagi alohida bo'lak shu quti ichida; outline — ustdan (x, z) yarim kontur
  // (BYD kapoti kuzov bilan yaxlit: chizig'i modeldagi "joints" dan olingan)
  panels: {
    hood: { outline: [[0, -2.215], [0.15, -2.208], [0.3, -2.192], [0.48, -2.155], [0.864, -1.813], [0.867, -1.727], [0.88, -0.91], [0.78, -0.9], [0, -0.9]] },
    roof: { box: [[-0.8, 1.13, -1.06], [0.8, 1.73, 1.99]] },
    mirrors: { box: [[0.81, 1.18, -0.82], [1.07, 1.36, -0.56]] },
  },
  vinylY: [0.42, 1.08], // yon vinil balandligi: ostona … oyna osti
  headlightPos: [0.72, 0.93, -2.0],
  ambientPos: [0, 1.0, -0.35],
  neonSize: [3.4, 6.6],
  // Nomer joyi: old — pastki panjara o'rtasidagi maydoncha, orqa — eshik pastidagi chuqurcha (14° qiya)
  plates: { front: { y: 0.44, z: -2.363 }, rear: { y: 0.79, z: 2.344, tilt: 14 } },
  // Old bamper to'plamlari. Zavod bamperi kuzovdan ajratilgan (tools/split-bumper.mjs → bumper_f_* node'lar),
  // to'plam detallari — tools/blender/make_byd_kits.py → byd-kits.glb (node: shu to'plam guruhi).
  // restyle — to'plam o'rnatilganda zavod qismlariga qo'yiladigan material (black | smoked).
  kits: {
    url: '/models/byd-kits.glb',
    front: {
      lip: { node: 'kit_lip' },
      gt: {
        node: 'kit_gt',
        restyle: [
          { nodes: ['bumper_f_blades', 'bumper_f_fins'], mat: 'black' }, // panjara plastinkalari, havo olgich tishlari
          { nodes: ['bumper_f_Chrome_Map_B'], mat: 'smoked' }, // xrom chiziqlar
          { nodes: ['bumper_f_Metal_Map_B'], mat: 'black' }, // pastki kumushrang himoya
        ],
      },
    },
  },
  views: {
    home: { pos: [-5.0, 1.75, -5.8], target: [0, 0.8, 0] },
    bumper: { pos: [-2.5, 0.8, -5.75], target: [-0.06, 0.62, -1.9] }, // chapdagi ro'yxat va o'ngdagi reyting orasida
    paint: { pos: [-5.6, 2.7, -3.8], target: [0, 0.85, 0] },
    rims: { pos: [-2.9, 0.7, -2.7], target: [-0.81, 0.37, -1.36] },
    tires: { pos: [2.9, 0.7, -2.7], target: [0.81, 0.37, -1.36] },
    part_spoiler: { pos: [-2.7, 2.35, 5.1], target: [0.1, 1.35, 1.5] },
    tint: { pos: [-6.5, 1.5, 0.2], target: [0, 1.0, 0] },
    stance: { pos: [-4.8, 0.4, -3.2], target: [0, 0.5, 0] },
    neon: { pos: [-4.2, 0.6, 4.6], target: [0, 0.25, 0.2] },
    trunk: { pos: [-1.0, 1.75, 4.6], target: [0.02, 1.02, 1.7] },
    interior: { pos: [0.06, 1.37, 0.16], target: [-0.1, 1.17, -0.18], close: true, fov: 66 },
    // salon qismlari (zona tanlanganda kamera shu yerga uchadi)
    salon_seats: { pos: [0.3, 1.32, -0.42], target: [-0.15, 0.85, 0.7], close: true, fov: 72 },
    salon_inserts: { pos: [0.4, 1.22, -0.42], target: [0.4, 1.0, 0.1], close: true, fov: 55 }, // o'rindiqqa yaqin
    salon_doors: { pos: [0.05, 1.3, 0.62], target: [-0.76, 0.94, 0.72], close: true, fov: 62 }, // orqa o'rindiqdan chap eshik
    salon_console: { pos: [0.0, 1.4, 0.45], target: [0, 0.8, -0.4], close: true, fov: 62 },
    salon_steering: { pos: [-0.33, 1.4, 0.04], target: [-0.47, 1.115, -0.4], close: true, fov: 56 }, // haydovchi ko'zi bilan; rul panel ortida qolmasin
    salon_headliner: { pos: [0.0, 1.15, 0.55], target: [0.0, 1.62, -0.25], close: true, fov: 74 },
    salon_floor: { pos: [0.0, 1.35, 0.35], target: [-0.35, 0.45, -0.4], close: true, fov: 66 },
  },
}

const FERRARI = {
  id: 'ferrari',
  name: 'Ferrari 458',
  brand: 'Ferrari', model: '458 Italia', shape: 'sport',
  tag: 'DEMO MODEL',
  url: '/models/ferrari.glb',
  credit: '3D model: “Ferrari 458 Italia” — vicent091036 (Sketchfab), three.js misollaridan. Faqat namoyish uchun.',
  ao: '/models/ferrari_ao.png',
  aoSize: [0.655 * 4, 1.3 * 4],
  defaultPaint: '#b5121b',
  parts: {
    body: { nodes: ['body'] },
    glass: { nodes: ['glass'] },
    rims: { nodes: ['rim_fl', 'rim_fr', 'rim_rl', 'rim_rr', /^wheel(_\d+)?$/] }, // wheel* — diskning ichki yuzasi
    headlights: { nodes: ['lights', 'leds'] },
    taillights: { nodes: ['lights_red', 'brakes'] },
    leather: { nodes: ['leather', 'steering_leather'] },
    accent: { nodes: ['trim', 'steering_trim'] },
    interior: { nodes: ['leather', 'steering_leather', 'trim', 'steering_trim', 'carpet', 'interior_dark', 'interior_light'] },
  },
  zones: ['seats', 'trim'], // seats → leather, trim → accent (material almashtiriladi)
  zoneStock: { seats: '#28282b', trim: '#3d1818' },
  rimsAlwaysCustom: true, // asl disk materiali xira — doim o'zimiznikini qo'yamiz
  wheels: { nodes: { fl: 'wheel_fl', fr: 'wheel_fr', rl: 'wheel_rl', rr: 'wheel_rr' } },
  // fit — disk dizaynlari shu mashina balonining ichki radiusiga: 0.281 / 0.257
  wheelKit: { width: 235, stock: { inch: 20, tire: 71 }, inch: [19, 22], tire: [68, 72], fit: 1.093, mesh: { tire: ['Tires'], brake: [/^brake/], badge: ['Ferrari_Yellow'] } },
  chassis: ['main', 'steering_wheel'], // pasaytirilganda pastga tushadigan qismlar
  panels: {
    hood: { box: [[-0.84, 0.53, -2.2], [0.84, 0.87, -0.85]] },
    trunk: { box: [[-0.8, 0.84, 0.54], [0.8, 1.2, 2.2]], label: "Motor qopqog'i" },
    mirrors: { box: [[0.85, 0.71, -0.66], [1.16, 0.96, -0.33]] },
  },
  vinylY: [0.24, 0.84],
  headlightPos: [0.62, 0.62, -2.05],
  ambientPos: [-0.05, 0.78, -0.25],
  neonSize: [3.2, 6.2],
  // Oldida nomer joyi yo'q — havo olgich og'ziga kronshteyn bilan; orqada chiroqlar orasidagi chuqurcha
  plates: { front: { y: 0.32, z: -2.258, mount: 0.05 }, rear: { y: 0.64, z: 2.234, tilt: 8 } },
  views: {
    interior: { pos: [0.3, 1.28, 0.95], target: [-0.22, 0.68, -0.45], close: true },
  },
}

// Koordinatalar saytdagidek (metr, oldi −Z, chap −X): modeldan o'lchab olingan (g'ildirak o'qi z = ∓1.44/1.42,
// eni ±0.79, radius 0.35; nomerlar modeldagi asl nomer joyida — asl nomer yashiriladi).
const MALIBU = {
  id: 'malibu',
  name: 'Chevrolet Malibu 2',
  brand: 'Chevrolet', model: 'Malibu 2', shape: 'sedan',
  tag: 'LS · 2019 MODELI',
  url: '/models/malibu.glb',
  credit: '3D model: “2019 Chevrolet Malibu LS Sedan” — ddiaz-design (Sketchfab), CC BY-NC-SA 4.0. Notijorat demo.',
  normalize: { length: 4.933, flip: true },
  defaultPaint: '#e2e4e6',
  parts: {
    body: { mats: ['CarPaint1', 'CP_Sensor'] }, // CP_Sensor — bamperdagi parktronik datchiklari (kuzov rangida)
    glass: { mats: ['windows'] },
    // disk materiali (aluminiumbrushed) salon bezaklarida ham bor — shuning uchun node nomi bo'yicha
    rims: { nodes: [/^Ext_17inch_Aluminium_aluminiumbrushed/] },
    headlights: { nodes: [/^LightsMain00[13]/] },
    taillights: { nodes: [/^Ext_Malibu_LS_taillights_glassclear\d*_red_glass/, /^LightsMain002/] },
    interior: { nodes: [/^Int_/] },
    // salon zonalari — material bo'yicha (sinov ranglari bilan tekshirilgan)
    zones: {
      seats: { mats: ['Fabrics'] }, // o'rindiq yonlari, bosh tayanchlar, orqa o'rindiq — kulrang mato
      inserts: { mats: ['leather_grill'] }, // o'rindiq o'rtasidagi naqsh + shu matodagi eshik/panel qo'yilmalari, gilamcha hoshiyasi
      console: { mats: ['LLEather_White'] }, // markaziy tirsaklik
    },
    hide: { mats: ['Plate'] },
  },
  // salon zonalari asl materiallar ustidan bo'yaladi (mato teksturasi va naqsh relyefi saqlanadi)
  salonTint: true,
  zones: ['seats', 'inserts', 'console'],
  zoneStock: { seats: '#7d7e80', inserts: '#b9a98e', console: '#c9c1b2' },
  // to'rt g'ildirak alohida node'larda (Wheel_FL...), tormoz disklari — bitta mesh'da
  wheels: { split: { nodes: [/^Wheel_(FL|FR|RL|RR)$/, /discbrake/] }, hub: 'Tire' },
  // asl disk cheti balonni yopib turadi (0.255 m) — fit: 0.255 / 0.267
  wheelKit: { width: 225, stock: { inch: 17, tire: 70 }, inch: [17, 20], tire: [66, 71], fit: 0.955, mesh: { tire: ['Tire'], brake: ['Disk'], badge: ['Gold', 'Chrome'] } },
  panels: {
    hood: { box: [[-0.84, 0.8, -2.26], [0.84, 1.05, -1.04]] },
    roof: { box: [[-0.69, 1.28, -0.41], [0.69, 1.5, 1.3]] },
    trunk: { box: [[-0.67, 0.61, 1.87], [0.67, 1.15, 2.44]] },
    mirrors: { box: [[0.82, 0.99, -0.78], [1.14, 1.17, -0.5]] },
  },
  vinylY: [0.28, 0.94],
  headlightPos: [0.66, 0.7, -2.1],
  ambientPos: [0, 0.95, -0.3],
  neonSize: [3.3, 6.8],
  plates: { front: { y: 0.457, z: -2.436 }, rear: { y: 0.807, z: 2.347, tilt: 5 } },
  views: {
    rims: { pos: [-2.9, 0.65, -2.8], target: [-0.79, 0.35, -1.44] },
    tires: { pos: [2.9, 0.65, -2.8], target: [0.79, 0.35, -1.44] },
    interior: { pos: [0.18, 1.12, 0.25], target: [0.08, 0.98, -0.3], close: true, fov: 62 },
    // old panel tomondan orqaga — old va orqa o'rindiqlar
    salon_seats: { pos: [0.4, 1.15, -0.5], target: [0.03, 0.72, 0.6], close: true, fov: 72 },
    salon_inserts: { pos: [0.4, 1.15, -0.5], target: [0.03, 0.72, 0.6], close: true, fov: 72 },
    salon_console: { pos: [0.18, 1.25, 0.55], target: [0.18, 0.65, -0.3], close: true, fov: 64 },
  },
}

// Bo'laklar va material nomlarini tools/nexia.mjs beradi
const NEXIA_2 = {
  id: 'nexia-2',
  name: 'Daewoo Nexia 2',
  brand: 'Daewoo', model: 'Nexia 2', shape: 'sedan',
  tag: '1.6 DOHC · 109 O.K.',
  url: '/models/nexia-2.glb',
  credit: '3D model: “Daewoo Nexia 2” — Q.SARDOR (Sketchfab), CC BY 4.0. O\'zgartirilgan: yengillashtirilgan, materiallari ajratilgan.',
  normalize: { length: 4.492, flip: false },
  defaultPaint: '#e6e8ea',
  parts: {
    body: { mats: ['CarPaint'] },
    glass: { mats: ['Window'] },
    rims: { mats: ['Rim'] },
    headlights: { mats: ['HeadLens', 'FogLens'] },
    taillights: { mats: ['TailRed', 'TailStop'] },
    interior: { mats: ['Seat', 'Cabin', 'Steering'] },
    zones: { seats: { mats: ['Seat'] }, dash: { mats: ['Cabin'] }, steering: { mats: ['Steering'] } },
  },
  salonTint: true,
  zones: ['seats', 'dash', 'steering'],
  zoneNames: { dash: 'Panel, eshik va shift' }, // modelda bitta yaxlit bo'lak
  zoneStock: { seats: '#5a5c60', dash: '#46484c', steering: '#1c1d20' },
  wheels: { split: { nodes: [/^wheel_/] }, hub: 'Tire' },
  wheelKit: { width: 185, stock: { inch: 14, tire: 58 }, inch: [14, 17], tire: [57, 61], fit: 0.693, mesh: { tire: ['Tire'], brake: ['Caliper', 'BrakeDisk'], badge: [] } },
  panels: {
    hood: { outline: [[0, -2.108], [0.2, -2.1], [0.345, -2.076], [0.5, -2.015], [0.64, -1.946], [0.652, -1.75], [0.662, -1.5], [0.672, -1.2], [0.679, -0.87], [0, -0.87]] },
    roof: { box: [[-0.56, 1.25, -0.37], [0.56, 1.5, 1.09]] },
    trunk: { box: [[-0.67, 0.69, 1.5], [0.67, 1.13, 2.16]] },
  },
  vinylY: [0.27, 0.9],
  tailGlow: 1.6,
  headlightPos: [0.56, 0.64, -2.05],
  ambientPos: [0, 0.9, -0.3],
  neonSize: [3.1, 6.2],
  plates: { front: { y: 0.447, z: -2.26 }, rear: { y: 0.827, z: 2.16 } },
  views: {
    rims: { pos: [-2.7, 0.6, -2.6], target: [-0.72, 0.3, -1.31] },
    tires: { pos: [2.7, 0.6, -2.6], target: [0.72, 0.3, -1.31] },
    interior: { pos: [0.12, 1.16, 0.3], target: [-0.1, 0.9, -0.6], close: true, fov: 64 },
    salon_seats: { pos: [0.08, 1.14, -0.42], target: [0.02, 0.72, 0.6], close: true, fov: 78 },
    salon_steering: { pos: [-0.28, 1.12, 0.2], target: [-0.34, 0.86, -0.6], close: true, fov: 56 },
  },
}

// Material nomlarini tools/leapmotor.mjs beradi
const LEAPMOTOR_C10 = {
  id: 'leapmotor-c10',
  name: 'Leapmotor C10',
  brand: 'Leapmotor', model: 'C10', shape: 'suv',
  tag: 'ELEKTRO · 218 O.K.',
  url: '/models/leapmotor-c10.glb',
  credit: '3D model: “Leapmotors C10” — GARAGISTA (Sketchfab), CC BY 4.0. O\'zgartirilgan: qismlari va materiallari ajratilgan.',
  normalize: { length: 4.739, flip: true },
  defaultPaint: '#a9b8ae',
  parts: {
    body: { mats: ['CarPaint', 'interior_paint'] },
    glass: { mats: ['Window'] },
    rims: { mats: ['Rim'] },
    headlights: { mats: ['HeadLED'] },
    taillights: { mats: ['TailLED'] },
    interior: { mats: ['Leather', 'DashLeather', 'Steering', 'Headliner', 'Carpet', 'DoorPanel', 'CabinPlastic', 'CabinTrim', 'TrunkPanel'] },
    zones: { seats: { mats: ['Leather'] }, dash: { mats: ['DashLeather', 'CabinPlastic'] }, steering: { mats: ['Steering'] }, doors: { mats: ['DoorPanel'] }, headliner: { mats: ['Headliner'] }, floor: { mats: ['Carpet'] } },
    hide: { mats: ['Plate'] },
  },
  salonTint: true,
  zones: ['seats', 'dash', 'steering', 'doors', 'headliner', 'floor'],
  zoneStock: { seats: '#3a3a3d', dash: '#3a3a3d', steering: '#2c2c2e', doors: '#3f4043', headliner: '#c0c0c0', floor: '#38383a' },
  wheels: { split: ['Tire', 'Rim', 'BrakeDisk', 'Caliper'], hub: 'Tire' },
  wheelKit: { width: 245, stock: { inch: 20, tire: 72 }, inch: [18, 22], tire: [69, 75], fit: 0.97, mesh: { tire: ['Tire'], brake: ['Caliper', 'BrakeDisk'], badge: [] } },
  panels: {
    hood: { outline: [[0, -2.233], [0.2, -2.227], [0.4, -2.209], [0.5, -2.18], [0.6, -2.14], [0.7, -2.067], [0.75, -1.996], [0.8, -1.891], [0.82, -1.773], [0.84, -1.653], [0.848, -1.467], [0.843, -1.307], [0.825, -1.24], [0.8, -1.193], [0.72, -1.16], [0.6, -1.199], [0.48, -1.233], [0.35, -1.253], [0, -1.269]] },
    trunk: { box: [[-0.69, 0.68, 1.58], [0.69, 1.64, 2.37]] },
  },
  vinylY: [0.3, 1.12],
  headlightPos: [0.7, 0.8, -2.2],
  ambientPos: [0, 1.0, -0.3],
  neonSize: [3.4, 6.6],
  plates: { front: { y: 0.53, z: -2.37 }, rear: { y: 0.53, z: 2.36 } },
  views: {
    rims: { pos: [-3.0, 0.66, -2.9], target: [-0.83, 0.36, -1.44] },
    tires: { pos: [3.0, 0.66, -2.9], target: [0.83, 0.36, -1.44] },
    interior: { pos: [0.16, 1.32, 0.2], target: [-0.1, 1.02, -0.6], close: true, fov: 66 },
    salon_seats: { pos: [0.1, 1.32, -0.45], target: [0.02, 0.84, 0.6], close: true, fov: 78 },
    salon_steering: { pos: [-0.34, 1.3, 0.02], target: [-0.4, 1.04, -0.7], close: true, fov: 56 },
    salon_doors: { pos: [0.3, 1.26, 0.05], target: [-0.75, 0.86, -0.42], close: true, fov: 64 },
    salon_headliner: { pos: [0.05, 1.0, -0.3], target: [0, 1.5, 0.75], close: true, fov: 82 },
    salon_floor: { pos: [0.25, 1.3, 0.1], target: [0.42, 0.4, -0.7], close: true, fov: 66 },
  },
}

// Material nomlarini tools/k5.mjs beradi
const KIA_K5 = {
  id: 'kia-k5',
  name: 'Kia K5',
  brand: 'Kia', model: 'K5', shape: 'sedan',
  tag: '2.5 GT LINE · 194 O.K.',
  url: '/models/kia-k5.glb',
  credit: '3D model: “Kia optima k5” — dannzjs (Sketchfab), CC BY 4.0. O\'zgartirilgan: yengillashtirilgan, materiallari ajratilgan, ruli chapga o\'tkazilgan.',
  normalize: { length: 4.905, flip: true },
  defaultPaint: '#8a1219',
  parts: {
    body: { mats: ['CarPaint'] },
    glass: { mats: ['Window'] },
    rims: { mats: ['Rim'] },
    headlights: { mats: ['HeadLED'] },
    taillights: { mats: ['TailLED'] },
    interior: { mats: ['Seat', 'Dash', 'Cabin', 'DoorPanel', 'Steering', 'Screen'] },
    zones: { seats: { mats: ['Seat'] }, dash: { mats: ['Dash'] }, steering: { mats: ['Steering'] }, doors: { mats: ['DoorPanel'] } },
  },
  salonTint: true,
  zones: ['seats', 'dash', 'steering', 'doors'],
  zoneStock: { seats: '#3a3a3d', dash: '#3d3f43', steering: '#1f2022', doors: '#3a3b3e' },
  wheels: { split: ['Tire', 'Rim', 'BrakeDisk'], hub: 'Tire' },
  // arka radiusi 0.395 m: 72 sm balon 5 sm pasaytirilganda ham sig'adi
  wheelKit: { width: 235, stock: { inch: 18, tire: 67 }, inch: [17, 21], tire: [64, 72], fit: 0.97, mesh: { tire: ['Tire'], brake: ['BrakeDisk'], badge: [] } },
  panels: {
    hood: { box: [[-0.9, 0.66, -2.5], [0.9, 1.08, -0.96]] },
    trunk: { box: [[-0.82, 0.67, 1.98], [0.82, 1.16, 2.46]] },
    mirrors: { box: [[0.8, 0.98, -0.74], [1.12, 1.16, -0.46]] },
  }, // tomi zavodda qora shisha, shuning uchun bo'yalmaydi
  vinylY: [0.3, 0.95],
  headlightPos: [0.7, 0.7, -2.15],
  ambientPos: [0, 0.95, -0.3],
  neonSize: [3.4, 6.7],
  plates: { front: { y: 0.365, z: -2.456 }, rear: { y: 0.555, z: 2.437, tilt: 20 } },
  views: {
    rims: { pos: [-3.0, 0.65, -2.9], target: [-0.85, 0.33, -1.47] },
    tires: { pos: [3.0, 0.65, -2.9], target: [0.85, 0.33, -1.47] },
    interior: { pos: [0.14, 1.2, 0.25], target: [-0.1, 0.92, -0.6], close: true, fov: 66 },
    salon_seats: { pos: [0.08, 1.2, -0.45], target: [0.02, 0.75, 0.6], close: true, fov: 78 },
    salon_steering: { pos: [-0.36, 1.18, 0.02], target: [-0.46, 0.85, -0.7], close: true, fov: 58 },
    salon_doors: { pos: [0.3, 1.12, 0.05], target: [-0.78, 0.76, -0.35], close: true, fov: 64 },
  },
}

// Material nomlarini tools/skyline.mjs beradi. Modelda salon yo'q: oynasi zavoddan qora (noCabin)
const SKYLINE = {
  id: 'skyline-r34',
  name: 'Nissan Skyline GT-R (R34)',
  brand: 'Nissan', model: 'Skyline GT-R R34', shape: 'sport',
  tag: '2.6 BITURBO · 280 O.K.',
  url: '/models/skyline-r34.glb',
  credit: '3D model: “Nissan Skyline R34 GT-R” — Lexyc16 (Sketchfab), CC BY 4.0. O\'zgartirilgan: materiallari ajratilgan, tormozlari qo\'shilgan.',
  normalize: { length: 4.6, flip: true },
  defaultPaint: '#1446b8',
  noCabin: true, // salon va tonirovka bo'limlari chiqmaydi
  parts: {
    body: { mats: ['CarPaint', 'RoofPaint', 'WingPaint'] },
    rims: { mats: ['Rim'] },
    headlights: { mats: ['HeadLED'] },
    taillights: { mats: ['TailLamp', 'TailStop'] },
  },
  wheels: { split: ['Tire', 'Rim', 'RimBarrel', 'WheelBack', 'BrakeDisk', 'Caliper'], hub: 'Tire' },
  // arka radiusi 0.341 m: kattaroq balon qanotga tegadi
  wheelKit: { width: 245, stock: { inch: 18, tire: 65 }, inch: [16, 20], tire: [62, 67], fit: 0.97, mesh: { tire: ['Tire'], brake: ['BrakeDisk', 'Caliper', 'WheelBack'], badge: [] } },
  panels: {
    hood: { outline: [[0, -2.195], [0.135, -2.19], [0.308, -2.176], [0.345, -2.171], [0.368, -2.158], [0.66, -1.948], [0.665, -1.87], [0.672, -1.77], [0.683, -1.637], [0.691, -1.504], [0.7, -1.361], [0.709, -1.215], [0.714, -1.083], [0.716, -0.973], [0.712, -0.885], [0.708, -0.842], [0, -0.842]] },
    roof: { box: [[-0.55, 1.15, -0.8], [0.55, 1.45, 1.25]] },
    trunk: { box: [[-0.7, 0.68, 1.42], [0.7, 1.05, 2.26]] },
    mirrors: { box: [[0.64, 0.87, -0.7], [0.98, 1.07, -0.32]] },
  },
  vinylY: [0.27, 0.86],
  headlightPos: [0.55, 0.65, -2.05],
  ambientPos: [0, 0.9, -0.3],
  neonSize: [3.2, 6.3],
  plates: { front: { y: 0.5, z: -2.312 }, rear: { y: 0.435, z: 2.306 } },
  views: {
    rims: { pos: [-2.75, 0.62, -2.7], target: [-0.78, 0.32, -1.38] },
    tires: { pos: [2.75, 0.62, -2.7], target: [0.78, 0.32, -1.38] },
  },
}

// Material nomlarini tools/supra.mjs beradi
const SUPRA = {
  id: 'supra-a80',
  name: 'Toyota Supra (A80)',
  brand: 'Toyota', model: 'Supra A80', shape: 'sport',
  tag: '3.0 BITURBO · 320 O.K.',
  url: '/models/supra-a80.glb',
  credit: '3D model: “Toyota Supra MK4” — Pooya_dh (Sketchfab), CC BY-NC 4.0. Notijorat demo. O\'zgartirilgan: materiallari ajratilgan.',
  normalize: { length: 4.515, flip: true },
  defaultPaint: '#eef0ec',
  parts: {
    body: { mats: ['CarPaint', 'HoodPaint', 'HatchPaint', 'MirrorPaint'] },
    glass: { mats: ['Window'] },
    rims: { mats: ['Rim'] },
    headlights: { mats: ['HeadLED'] },
    taillights: { mats: ['TailLED'] },
    interior: { mats: ['Seat', 'SeatInsert', 'RearSeat', 'Stitch', 'Dash', 'DashTop', 'DoorPanel', 'DoorInsert', 'Steering', 'SteeringHub', 'Cabin', 'Carpet', 'TrunkInner'] },
    // o'rindiq yonlari qora, o'rtasi sarg'ish charm
    zones: { seats: { mats: ['Seat', 'RearSeat'] }, inserts: { mats: ['SeatInsert'] }, dash: { mats: ['Dash', 'DashTop'] }, steering: { mats: ['Steering'] }, doors: { mats: ['DoorPanel'] } },
  },
  salonTint: true,
  zones: ['seats', 'inserts', 'dash', 'steering', 'doors'],
  zoneStock: { seats: '#262626', inserts: '#a0561f', dash: '#262626', steering: '#262626', doors: '#262626' },
  wheels: { split: ['Tire', 'Rim', 'BrakeDisk', 'Caliper'], hub: 'Tire' },
  wheelKit: { width: 235, stock: { inch: 17, tire: 62 }, inch: [16, 19], tire: [60, 63], fit: 0.97, mesh: { tire: ['Tire'], brake: ['BrakeDisk', 'Caliper'], badge: [] } },
  panels: {
    hood: { box: [[-0.8, 0.55, -2.12], [0.8, 0.9, -0.62]] },
    trunk: { box: [[-0.7, 0.75, 0.76], [0.7, 1.24, 2.18]] }, // orqa oynali eshik, zavod qanoti bilan
    mirrors: { box: [[0.8, 0.8, -0.55], [1.02, 1.0, -0.12]] },
  }, // tomi orqa qanotlar bilan yaxlit, alohida bo'yalmaydi
  vinylY: [0.27, 0.8],
  headlightPos: [0.55, 0.57, -2.0],
  ambientPos: [0, 0.8, -0.2],
  neonSize: [3.2, 6.2],
  plates: { front: { y: 0.45, z: -2.26 }, rear: { y: 0.55, z: 2.26 } },
  views: {
    rims: { pos: [-2.75, 0.6, -2.65], target: [-0.78, 0.31, -1.32] },
    tires: { pos: [2.75, 0.6, -2.65], target: [0.78, 0.31, -1.32] },
    interior: { pos: [0.12, 1.06, 0.3], target: [-0.1, 0.82, -0.5], close: true, fov: 66 },
    salon_seats: { pos: [0.08, 1.06, -0.36], target: [0.02, 0.62, 0.5], close: true, fov: 78 },
    salon_inserts: { pos: [0.08, 1.06, -0.36], target: [0.02, 0.62, 0.5], close: true, fov: 78 },
    salon_steering: { pos: [-0.3, 1.04, 0.14], target: [-0.36, 0.76, -0.5], close: true, fov: 58 },
    salon_doors: { pos: [0.28, 1.0, 0.1], target: [-0.72, 0.64, -0.1], close: true, fov: 64 },
  },
}

// Material nomlarini tools/rx7.mjs beradi. Modelda salon yo'q: oynasi zavoddan qora (noCabin)
const RX7 = {
  id: 'rx7-fd',
  name: 'Mazda RX-7 (FD)',
  brand: 'Mazda', model: 'RX-7 FD', shape: 'sport',
  tag: '1.3 ROTOR BITURBO · 280 O.K.',
  url: '/models/rx7-fd.glb',
  credit: '3D model: “Mazda RX-7 FD” — Lexyc16 (Sketchfab), CC BY 4.0. O\'zgartirilgan: materiallari ajratilgan, tormozlari qo\'shilgan.',
  normalize: { length: 4.285, flip: true },
  defaultPaint: '#f0ae00',
  noCabin: true,
  parts: {
    body: { mats: ['CarPaint', 'HoodPaint', 'TrunkPaint', 'WingPaint', 'PopupPaint'] },
    rims: { mats: ['Rim'] },
    headlights: { mats: ['HeadLED'] },
    taillights: { mats: ['TailLamp', 'TailStop'] },
  },
  // yashirin faralar: chiroq yonganda ko'tariladi (scene/popup.js)
  popup: { mats: ['PopupPaint', 'PopupBox', 'PopupGlass', 'HeadLED'], pivot: [0.715, -1.6], angle: 0.66 },
  wheels: { split: ['Tire', 'Rim', 'RimBarrel', 'LugHole', 'BrakeDisk', 'Caliper'], hub: 'Tire' },
  // modeldagi disk zavodnikidan (17 dyuym) katta — o'lchami 19 dyuymga to'g'ri keladi; arka radiusi 0.351 m
  wheelKit: { width: 255, stock: { inch: 19, tire: 65 }, inch: [17, 20], tire: [62, 67], fit: 1, mesh: { tire: ['Tire'], brake: ['BrakeDisk', 'Caliper'], badge: [] } },
  panels: {
    hood: { box: [[-0.72, 0.5, -2.05], [0.72, 1.05, -0.4]] },
    trunk: { box: [[-0.72, 0.72, 0.66], [0.72, 1.3, 2.06]] }, // orqa oynali eshik
    mirrors: { box: [[0.69, 0.75, -0.4], [0.96, 1.0, -0.12]] },
  }, // tomi orqa qanotlar bilan yaxlit, alohida bo'yalmaydi
  vinylY: [0.24, 0.8],
  headlightPos: [0.61, 0.73, -1.95],
  ambientPos: [0, 0.8, -0.2],
  neonSize: [3.1, 5.9],
  plates: { front: { y: 0.47, z: -2.14 }, rear: { y: 0.45, z: 2.138 } },
  views: {
    rims: { pos: [-2.75, 0.6, -2.62], target: [-0.78, 0.32, -1.3] },
    tires: { pos: [2.75, 0.6, -2.62], target: [0.78, 0.32, -1.3] },
  },
}

// Material nomlarini tools/matiz.mjs beradi
const MATIZ = {
  id: 'matiz',
  name: 'Chevrolet Matiz Best',
  brand: 'Chevrolet', model: 'Matiz Best', shape: 'hatch',
  tag: '1.0 · 63 O.K.',
  url: '/models/matiz.glb',
  credit: '3D model: “Daewoo Matiz” — nyranarod (Sketchfab), Sketchfab Standard litsenziyasi. O\'zgartirilgan: materiallari ajratilgan, g\'ildiragi zavod o\'lchamida, belgilari Chevrolet.',
  normalize: { length: 3.497, flip: true },
  defaultPaint: '#798bca',
  parts: {
    body: { mats: ['CarPaint', 'HoodPaint', 'RoofPaint', 'TrunkPaint'] },
    glass: { mats: ['Window'] },
    rims: { mats: ['Rim'] },
    headlights: { mats: ['HeadLED'] },
    taillights: { mats: ['TailLens', 'TailLamp', 'TailStop'] },
    interior: { mats: ['Seat', 'Dash', 'Console', 'DashTrim', 'DoorPanel', 'Headliner', 'Floor', 'Cabin', 'Steering', 'SteeringHub'] },
    zones: {
      seats: { mats: ['Seat'] }, dash: { mats: ['Dash'] }, console: { mats: ['Console'] }, doors: { mats: ['DoorPanel'] },
      steering: { mats: ['Steering'] }, headliner: { mats: ['Headliner'] }, floor: { mats: ['Floor'] },
    },
  },
  salonTint: true,
  zones: ['seats', 'dash', 'console', 'doors', 'steering', 'headliner', 'floor'],
  zoneStock: { seats: '#3f4044', dash: '#3a3b3f', console: '#2b2c2f', doors: '#3a3b3f', steering: '#1f2022', headliner: '#8d8c88', floor: '#1c1d1f' },
  wheels: { split: ['Tire', 'Rim', 'RimBadge', 'RimBadgeGold', 'BrakeDisk', 'Caliper'], hub: 'Tire' },
  // zavodniki 155/65 R13; orqa arka radiusi 0.295 m: kattaroq balon qanotga tegadi
  wheelKit: { width: 155, stock: { inch: 13, tire: 53 }, inch: [13, 15], tire: [51, 56], fit: 0.654, mesh: { tire: ['Tire'], brake: ['BrakeDisk', 'Caliper'], badge: ['RimBadge', 'RimBadgeGold'] } },
  panels: {
    hood: { box: [[-0.6, 0.57, -1.7], [0.6, 1.0, -1.01]] },
    roof: { box: [[-0.53, 1.33, -0.34], [0.53, 1.48, 1.27]] },
    trunk: { box: [[-0.63, 0.6, 1.13], [0.63, 1.45, 1.73]] }, // orqa oynali eshik
  }, // ko'zgulari qora plastik, bo'yalmaydi
  vinylY: [0.17, 0.85],
  tailGlow: 1.6,
  headlightPos: [0.49, 0.7, -1.62],
  ambientPos: [0, 0.9, -0.3],
  neonSize: [2.7, 5.1],
  plates: { front: { y: 0.46, z: -1.752 }, rear: { y: 0.795, z: 1.667, tilt: 20 } },
  views: { // mashina kichik: umumiy kameralar yaqinroq
    home: { pos: [-3.8, 1.35, -4.4], target: [0, 0.6, 0] },
    paint: { pos: [-4.3, 2.1, -2.9], target: [0, 0.65, 0] },
    vinyl: { pos: [-4.3, 1.7, -2.2], target: [0, 0.7, 0.1] },
    bumper: { pos: [-1.9, 0.75, -4.2], target: [-0.05, 0.5, -1.3] },
    lamps: { pos: [-1.9, 0.95, -4.3], target: [0, 0.6, -1.3] },
    tint: { pos: [-5.0, 1.35, 0.2], target: [0, 0.85, 0] },
    stance: { pos: [-3.7, 0.34, -2.5], target: [0, 0.45, 0] },
    neon: { pos: [-3.3, 0.55, 3.7], target: [0, 0.25, 0.1] },
    mirrors: { pos: [-2.8, 1.45, -2.4], target: [-0.6, 0.95, -0.4] },
    part_rear: { pos: [-2.1, 0.95, 4.2], target: [0.2, 0.65, 1.4] },
    part_spoiler: { pos: [-2.3, 1.9, 4.1], target: [0.1, 1.1, 1.2] },
    part_hood: { pos: [-2.0, 2.0, -3.8], target: [0.2, 0.8, -1.1] },
    part_side: { pos: [-3.9, 0.9, -1.4], target: [0, 0.6, 0.1] },
    part_lights: { pos: [-1.15, 0.95, -3.2], target: [-0.2, 0.68, -1.3] },
    part_roof: { pos: [-3.0, 2.9, 2.8], target: [0, 1.2, 0] },
    rims: { pos: [-2.4, 0.55, -2.3], target: [-0.7, 0.28, -1.1] },
    tires: { pos: [2.4, 0.55, -2.3], target: [0.7, 0.28, -1.1] },
    interior: { pos: [0.1, 1.2, 0.2], target: [-0.08, 0.86, -0.6], close: true, fov: 66 },
    salon_seats: { pos: [0.06, 1.2, -0.42], target: [0.02, 0.72, 0.5], close: true, fov: 78 },
    salon_console: { pos: [0.02, 1.2, 0.1], target: [0, 0.68, -0.6], close: true, fov: 58 },
    salon_steering: { pos: [-0.27, 1.16, 0.06], target: [-0.32, 0.86, -0.6], close: true, fov: 58 },
    salon_doors: { pos: [0.28, 1.12, 0.05], target: [-0.66, 0.66, -0.25], close: true, fov: 64 },
    salon_headliner: { pos: [0, 0.95, 0.5], target: [0, 1.36, -0.25], close: true, fov: 74 },
    salon_floor: { pos: [0.02, 1.18, 0.1], target: [-0.3, 0.3, -0.45], close: true, fov: 66 },
  },
}

// Blender'da noldan yig'ilgan (tools/blender/make_spark.py): shakli reference-model-byd/spark dagi rasmlardan o'lchangan
const SPARK = {
  id: 'spark',
  name: 'Chevrolet Spark',
  brand: 'Chevrolet', model: 'Spark', shape: 'hatch',
  tag: '1.2 · 84 O.K.',
  url: '/models/spark.glb',
  credit: '3D model: DragSpeed42 — Blender\'da rasmlar bo\'yicha noldan yasalgan.',
  normalize: { length: 3.696, flip: false },
  defaultPaint: '#86ab45',
  parts: {
    body: { mats: ['CarPaint', 'HoodPaint', 'RoofPaint', 'TrunkPaint', 'MirrorPaint'] },
    glass: { mats: ['Window'] },
    rims: { mats: ['Rim'] },
    headlights: { mats: ['HeadLED'] },
    taillights: { mats: ['TailLens', 'TailLamp', 'TailStop'] },
    interior: { mats: ['Seat', 'Dash', 'Console', 'DashTrim', 'DoorPanel', 'Headliner', 'Floor', 'Cabin', 'Steering', 'SteeringHub'] },
    zones: {
      seats: { mats: ['Seat'] }, dash: { mats: ['Dash'] }, console: { mats: ['Console'] }, doors: { mats: ['DoorPanel'] },
      steering: { mats: ['Steering'] }, headliner: { mats: ['Headliner'] }, floor: { mats: ['Floor'] },
    },
  },
  salonTint: true,
  zones: ['seats', 'dash', 'console', 'doors', 'steering', 'headliner', 'floor'],
  zoneStock: { seats: '#8f8f8c', dash: '#2c2d30', console: '#232427', doors: '#303135', steering: '#1c1d1f', headliner: '#8d8c88', floor: '#1b1c1e' },
  wheels: { split: ['Tire', 'Rim', 'RimDark', 'RimBadge', 'RimBadgeGold', 'BrakeDisk', 'Caliper'], hub: 'Tire' },
  // rasmdagi disk 16 dyuym (zavodda 185/55 R15 ham bor); arka radiusi 0.33 m
  wheelKit: { width: 185, stock: { inch: 16, tire: 58 }, inch: [14, 17], tire: [56, 61], fit: 0.817, mesh: { tire: ['Tire'], brake: ['BrakeDisk', 'Caliper'], badge: ['RimBadge', 'RimBadgeGold'] } },
  panels: {
    hood: { box: [[-0.72, 0.66, -1.76], [0.72, 1.06, -0.94]] },
    roof: { box: [[-0.6, 1.33, -0.36], [0.6, 1.55, 1.48]] },
    trunk: { box: [[-0.7, 0.6, 1.33], [0.7, 1.5, 1.82]] }, // orqa eshik va tom qanoti
    mirrors: { box: [[0.8, 0.9, -0.42], [1.08, 1.12, -0.2]] },
  },
  vinylY: [0.2, 0.9],
  tailGlow: 1.6, tailPattern: true,
  headlightPos: [0.57, 0.76, -1.5],
  ambientPos: [0, 0.95, -0.2],
  neonSize: [2.9, 5.4],
  plates: { front: { y: 0.43, z: -1.862, tilt: 12 }, rear: { y: 0.784, z: 1.766, tilt: 7 } },
  views: { // mashina kichik: umumiy kameralar yaqinroq
    home: { pos: [-3.9, 1.4, -4.5], target: [0, 0.64, 0] },
    paint: { pos: [-4.4, 2.15, -3.0], target: [0, 0.68, 0] },
    vinyl: { pos: [-4.4, 1.75, -2.3], target: [0, 0.72, 0.1] },
    bumper: { pos: [-2.0, 0.78, -4.4], target: [-0.05, 0.52, -1.4] },
    lamps: { pos: [-2.0, 1.0, -4.5], target: [0, 0.65, -1.4] },
    tint: { pos: [-5.1, 1.4, 0.2], target: [0, 0.9, 0] },
    stance: { pos: [-3.8, 0.35, -2.6], target: [0, 0.48, 0] },
    neon: { pos: [-3.4, 0.56, 3.8], target: [0, 0.27, 0.1] },
    mirrors: { pos: [-2.9, 1.5, -2.4], target: [-0.75, 1.0, -0.3] },
    part_rear: { pos: [-2.2, 1.0, 4.4], target: [0.2, 0.68, 1.5] },
    part_spoiler: { pos: [-2.4, 2.0, 4.3], target: [0.1, 1.15, 1.3] },
    part_hood: { pos: [-2.1, 2.1, -4.0], target: [0.2, 0.85, -1.2] },
    part_side: { pos: [-4.0, 0.95, -1.5], target: [0, 0.62, 0.1] },
    part_lights: { pos: [-1.3, 1.02, -3.3], target: [-0.28, 0.74, -1.4] },
    part_roof: { pos: [-3.1, 3.0, 2.9], target: [0, 1.25, 0] },
    rims: { pos: [-2.5, 0.6, -2.4], target: [-0.78, 0.3, -1.07] },
    tires: { pos: [2.5, 0.6, -2.4], target: [0.78, 0.3, -1.07] },
    interior: { pos: [0.04, 1.24, 0.24], target: [-0.08, 0.9, -0.6], close: true, fov: 66 },
    salon_seats: { pos: [0.05, 1.24, -0.45], target: [0.02, 0.76, 0.5], close: true, fov: 78 },
    salon_console: { pos: [0.02, 1.2, 0.14], target: [0, 0.7, -0.5], close: true, fov: 58 },
    salon_steering: { pos: [-0.29, 1.2, 0.12], target: [-0.345, 0.9, -0.5], close: true, fov: 58 },
    salon_doors: { pos: [0.3, 1.16, 0.06], target: [-0.7, 0.72, -0.25], close: true, fov: 64 },
    salon_headliner: { pos: [0, 1.0, 0.55], target: [0, 1.42, -0.2], close: true, fov: 74 },
    salon_floor: { pos: [0.02, 1.2, 0.1], target: [-0.32, 0.36, -0.4], close: true, fov: 66 },
  },
}

// Sinov uchun qo'shilgan: modelning muallifi va litsenziyasi aniqlanmagan (README ga qarang)
const ZEEKR = {
  id: 'zeekr-001',
  name: 'Zeekr 001',
  brand: 'Zeekr', model: '001', shape: 'sedan',
  tag: 'ELEKTRO · 2023 MODELI',
  url: '/models/zeekr-001.glb',
  credit: '3D model: “2023 Geely Zeekr 001 with interior”. Litsenziyasi tekshirilmagan, faqat sinov uchun.',
  normalize: { length: 4.97, flip: true },
  defaultPaint: '#d9dcdf',
  // material nomlarini tools/blender/make_zeekr.py beradi
  parts: {
    body: { mats: ['CarPaint'] },
    glass: { mats: ['Glass'] },
    rims: { mats: ['RimFace', 'RimDark', 'RimEdge'] },
    headlights: { mats: ['HeadLED'] },
    taillights: { mats: ['TailStrip', 'TailRed', 'TailLens'] },
    interior: { mats: ['SeatLeather', 'TrimLeather', 'DashLeather', 'CabinPlastic'] },
    zones: {
      seats: { mats: ['SeatLeather'] },
      lower: { mats: ['TrimLeather'] }, // panel pasti, tirsaklik, eshik o'rtasidagi charm
      dash: { mats: ['DashLeather'] }, // old panel usti, eshik tepasi va pasti, rul
    },
    hide: { mats: ['Plate'] },
  },
  salonTint: true,
  zones: ['seats', 'dash', 'lower'],
  zoneStock: { seats: '#b8683a', dash: '#262f3b', lower: '#a9582c' },
  wheels: { split: ['RimFace', 'RimDark', 'RimEdge', 'Brake', 'Tire'], hub: 'Tire' },
  wheelKit: { width: 255, stock: { inch: 21, tire: 76 }, inch: [19, 22], tire: [72, 78], fit: 1.148, mesh: { tire: ['Tire'], brake: ['Brake'], badge: [] } },
  panels: {
    hood: { box: [[-0.9, 0.72, -2.4], [0.9, 1.1, -1.1]] },
    roof: { box: [[-0.75, 1.3, -0.7], [0.75, 1.6, 1.9]] },
    trunk: { box: [[-0.75, 0.7, 1.35], [0.75, 1.55, 2.5]] },
    mirrors: { box: [[0.86, 1.0, -0.92], [1.16, 1.3, -0.5]] },
  },
  vinylY: [0.3, 1.0],
  headlightPos: [0.75, 0.72, -2.3],
  ambientPos: [0, 0.95, -0.3],
  neonSize: [3.4, 6.8],
  plates: { front: { y: 0.56, z: -2.49 }, rear: { y: 0.6, z: 2.468 } },
  views: {
    rims: { pos: [-2.9, 0.65, -2.9], target: [-0.84, 0.4, -1.57] },
    tires: { pos: [2.9, 0.65, -2.9], target: [0.84, 0.4, -1.57] },
    interior: { pos: [0, 1.24, 0.12], target: [-0.04, 0.98, -0.6], close: true, fov: 62 },
    salon_seats: { pos: [0.35, 1.25, -0.5], target: [0.03, 0.75, 0.6], close: true, fov: 72 },
    salon_console: { pos: [0, 1.28, 0.16], target: [0.02, 0.82, -0.6], close: true, fov: 68 },
  },
}

export const CARS = [
  BYD_SONG_PLUS,
  MALIBU,
  NEXIA_2,
  MATIZ,
  SPARK,
  LEAPMOTOR_C10,
  KIA_K5,
  SKYLINE,
  SUPRA,
  RX7,
  FERRARI,
  ZEEKR,
  { id: 'nexia3', name: 'Nexia 3', brand: 'Chevrolet', model: 'Nexia 3', shape: 'sedan', tag: '3D MODEL KERAK' },
  { id: 'cobalt', name: 'Cobalt', brand: 'Chevrolet', model: 'Cobalt', shape: 'sedan', tag: '3D MODEL KERAK' },
  { id: 'gentra', name: 'Gentra', brand: 'Chevrolet', model: 'Gentra', shape: 'sedan', tag: '3D MODEL KERAK' },
  { id: 'lacetti', name: 'Lacetti', brand: 'Chevrolet', model: 'Lacetti', shape: 'sedan', tag: '3D MODEL KERAK' },
  { id: 'damas', name: 'Damas', brand: 'Chevrolet', model: 'Damas', shape: 'van', tag: '3D MODEL KERAK' },
].filter((c) => SITE === 'uy' || (c.url && allowed(c.id, SITE))) // internetdagi saytga chiqmaydiganlari — licences.js

// Birinchi katakcha ("Zavod rangi") har bir mashinaning defaultPaint'idan olinadi
export const PAINTS = [
  { name: 'Qizil', hex: '#b5121b' },
  { name: 'Oq marvarid', hex: '#eef0f2' },
  { name: 'Qora', hex: '#0b0b0d' },
  { name: 'Kumush', hex: '#9da3a9' },
  { name: 'Mokriy asfalt', hex: '#3a3f45' },
  { name: 'Olcha', hex: '#56091a' },
  { name: "Ko'k", hex: '#1846c9' },
  { name: 'Moviy', hex: '#1fb6ff' },
  { name: 'Binafsha', hex: '#6a2bd6' },
  { name: 'Sariq', hex: '#f2c20f' },
  { name: "To'q sariq", hex: '#ff6a00' },
  { name: 'Yashil', hex: '#2fbf4a' },
]

export const FINISHES = {
  gloss: { label: 'Yaltiroq', price: 0, metalness: 0.05, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.02 },
  metallic: { label: 'Metallik', price: 2_000_000, metalness: 0.9, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.03 },
  matte: { label: 'Mat', price: 4_000_000, metalness: 0.35, roughness: 0.78, clearcoat: 0, clearcoatRoughness: 0 },
  pearl: {
    label: 'Perlamutr', price: 5_000_000, metalness: 0.45, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.02,
    sheen: 0.8, sheenRoughness: 0.25,
  },
  chameleon: {
    label: 'Xameleon', price: 9_000_000, metalness: 0.85, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.02,
    iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [250, 900],
  },
}

// Alohida bo'yaladigan qismlar (qaysi mashinada borligi — car.panels)
export const PANELS = {
  hood: { label: 'Kapot', price: 1_500_000, carbon: 3_200_000, view: 'part_hood' },
  roof: { label: 'Tom', price: 1_800_000, carbon: 3_800_000, view: 'part_roof' },
  trunk: { label: 'Yukxona qopqog\'i', price: 1_300_000, carbon: 2_800_000, view: 'part_spoiler' },
  mirrors: { label: "Ko'zgular", price: 500_000, carbon: 1_200_000, view: 'mirrors' },
}
export const panelsOf = (car) => Object.keys(PANELS).filter((id) => car.panels?.[id])
export const panelLabel = (car, id) => car.panels[id].label ?? PANELS[id].label

// Vinil naqshlari (chizilishi — scene/bodypaint.js)
export const VINYLS = {
  off: { label: "Yo'q", price: 0 },
  center: { label: "Qo'sh chiziq", desc: "Kapotdan yukxonagacha ikkita tasma", price: 2_200_000 },
  offset: { label: 'Yonma chiziq', desc: 'Haydovchi tomonda keng va ingichka tasma', price: 2_000_000 },
  side: { label: 'Yon tasma', desc: 'Eshik pastida klassik sport chizig\'i', price: 1_400_000 },
  racing: { label: 'Poyga raqami', desc: "Qo'sh chiziq va eshikda raqam (davlat raqamidan)", price: 2_900_000 },
  checker: { label: 'Shaxmat', desc: 'Orqaga qarab to\'ladigan kataklar', price: 2_600_000 },
  flame: { label: 'Olov', desc: 'Old qanotdan eshikka alanga', price: 2_800_000 },
  atlas: { label: 'Xonatlas', desc: "O'zbek abr naqshi, orqa yarmida", price: 3_400_000 },
}
export const vinylOf = (b) => (Object.hasOwn(VINYLS, b.vinyl) ? b.vinyl : 'off')

// Fara nuri rangi
export const LAMPS = {
  stock: { label: 'Zavod oqi', price: 0, desc: '6000 K', color: '#f4f8ff' },
  warm: { label: 'Iliq oq', price: 600_000, desc: '4300 K', color: '#ffd9a0' },
  yellow: { label: 'Sariq', price: 700_000, desc: '3000 K, tuman uchun', color: '#ffb400' },
  ice: { label: 'Muz moviy', price: 800_000, desc: '8000 K', color: '#7cc4ff' },
  blue: { label: "Ko'k", price: 900_000, desc: "Faqat ko'rgazma uchun", color: '#1f55ff' },
  violet: { label: 'Binafsha', price: 900_000, desc: "Faqat ko'rgazma uchun", color: '#8a35ff' },
  green: { label: 'Yashil', price: 900_000, desc: "Faqat ko'rgazma uchun", color: '#1dff6a' },
  red: { label: 'Qizil', price: 900_000, desc: "Faqat ko'rgazma uchun", color: '#ff1830' },
}
export const lampOf = (b) => LAMPS[b.lamp] ?? LAMPS.stock

export const RIMS = {
  stock: { label: 'Standart', price: 0, color: '#c9ccd1', metalness: 1, roughness: 0.32 },
  chrome: { label: 'Xrom', price: 2_200_000, color: '#ffffff', metalness: 1, roughness: 0.04 },
  black: { label: 'Qora mat', price: 1_800_000, color: '#141414', metalness: 0.5, roughness: 0.75 },
  gold: { label: 'Oltin', price: 2_600_000, color: '#ffb21f', metalness: 1, roughness: 0.2 },
  graphite: { label: 'Grafit', price: 1_800_000, color: '#3b3f45', metalness: 0.9, roughness: 0.35 },
  custom: { label: 'Rangli', price: 2_400_000, metalness: 0.6, roughness: 0.32 },
}

// Disk modellari (shakli — scene/wheels.js). Mashinada wheelKit bo'lsa ko'rinadi.
export const RIM_MODELS = {
  stock: { label: 'Zavod', price: 0 },
  sport5: { label: 'Sport 5', price: 9_500_000 },
  double: { label: "Qo'sh 5", price: 10_500_000 },
  mesh: { label: "To'r", price: 13_000_000 },
  multi: { label: "Ko'p kegay", price: 12_000_000 },
  turbine: { label: 'Turbina', price: 11_500_000 },
  six: { label: 'Yapon 6', price: 11_000_000 },
  dish: { label: 'Chuqur lab', price: 14_500_000 },
  aero: { label: 'Aero', price: 9_000_000 },
  offroad: { label: 'Off-road', price: 10_000_000 },
  ysplit: { label: 'Y-kegay', price: 12_500_000 },
  vee: { label: 'V-kegay', price: 11_000_000 },
  blade: { label: 'Kama', price: 12_000_000 },
  deepmesh: { label: "Chuqur to'r", price: 16_000_000 },
  classic: { label: 'Klassik', price: 13_500_000 },
}
export const RIM_SIZES = [13, 14, 15, 16, 17, 18, 19, 20, 21, 22]
const STOCK_WHEEL = { inch: 19, tire: 72 } // wheelKit'i yo'q mashina uchun

// Shu mashinadagi disk modeli, disk (dyuym) va balon (sm) o'lchami. wheelKit yo'q bo'lsa — zavod holati
// (boshqa mashinada tanlangan o'lcham shu mashina chegarasiga keltiriladi)
export function wheelsOf(b, car) {
  const k = car.wheelKit
  if (!k) return { model: 'stock', ...STOCK_WHEEL, stock: STOCK_WHEEL }
  const fit = (v, stock, [lo, hi]) => (v ? Math.min(hi, Math.max(lo, v)) : stock)
  return { model: partOf(b, car, 'rim') ? 'stock' : b.rimModel, inch: fit(b.rimSize, k.stock.inch, k.inch), tire: fit(b.tireD, k.stock.tire, k.tire), stock: k.stock }
}

// Masalan, 235/50 R19: profil balon diametri va disk o'lchamidan chiqadi
export function tireLabel(b, car) {
  const { inch, tire } = wheelsOf(b, car)
  const profile = Math.round(((tire * 10 - inch * 25.4) / 2 / car.wheelKit.width) * 20) * 5
  return `${car.wheelKit.width}/${profile} R${inch}`
}

export const RIM_COLORS = ['#ff2d55', '#ff7a00', '#f2c20f', '#39d353', '#1fb6ff', '#7c4dff', '#ffffff']

// Old bamper to'plamlari (qaysi mashinada borligi — mashinaning kits.front ro'yxatida)
export const FRONT_KITS = {
  stock: { label: 'Standart', desc: 'Zavod bamperi', price: 0 },
  lip: { label: 'Sport lab', desc: 'Bamper ostiga yupqa splitter', price: 3_900_000 },
  gt: { label: 'Sport GT', desc: 'Katta splitter, DRL, qora panjara', price: 17_500_000, drl: true },
}

// To'plam detallari (splitter) qanday qoplanadi
export const KIT_TRIMS = {
  carbon: { label: 'Karbon', price: 2_500_000 },
  black: { label: 'Qora yaltiroq', price: 0 },
  paint: { label: 'Kuzov rangida', price: 900_000 },
}

// Mashinada o'rnatilgan to'plam (bu mashina uchun yo'q bo'lsa — null, ya'ni zavod bamperi)
// Yuklangan old bamper (slot: front) turganda to'plam qo'yilmaydi
export const frontKit = (b, car) => (b.bumper !== 'stock' && !partOf(b, car, 'front') && car.kits?.front?.[b.bumper] ? b.bumper : null)

export const NEON_COLORS = [
  { name: 'Binafsha', hex: '#b14dff' },
  { name: "Ko'k", hex: '#1f6bff' },
  { name: 'Moviy', hex: '#00e5ff' },
  { name: 'Yashil', hex: '#39ff88' },
  { name: 'Qizil', hex: '#ff2d55' },
  { name: 'Oq', hex: '#ffffff' },
]

// ── Salon ───────────────────────────────────────────────────
// Har bir zona alohida bo'yaladi. 'stock' — zavod holati. view — zona tanlanganda kamera burchagi
// (mashinada bo'lmasa — umumiy "interior").
export const SALON_ZONES = {
  seats: { label: "O'rindiqlar", price: 8_000_000, view: 'salon_seats' },
  inserts: { label: "O'rindiq o'rtasi", price: 3_000_000, view: 'salon_inserts' },
  piping: { label: 'Kant va tikuv', price: 1_200_000, view: 'salon_seats', accent: true },
  dash: { label: 'Old panel', price: 4_500_000, view: 'interior' },
  lower: { label: 'Pastki panel', price: 3_500_000, view: 'salon_console' },
  doors: { label: 'Eshik panellari', price: 4_000_000, view: 'salon_doors' },
  console: { label: 'Markaziy konsol', price: 2_000_000, view: 'salon_console' },
  steering: { label: 'Rul', price: 1_800_000, view: 'salon_steering' },
  headliner: { label: 'Shift', price: 3_500_000, view: 'salon_headliner' },
  floor: { label: 'Pol gilami', price: 1_500_000, view: 'salon_floor' },
  trim: { label: 'Bezak qatori', price: 1_500_000, view: 'interior', accent: true },
}

// Zona nomi; mashinada bo'laklar yaxlit bo'lsa — o'z nomi bilan (zoneNames)
export const zoneLabel = (car, z) => car.zoneNames?.[z] ?? SALON_ZONES[z].label

// Qoplama materiallari (teksturasi — scene/surfaces.js). k — zona narxining shuncha ulushi qo'shiladi
export const SALON_MATS = {
  leather: { label: 'Charm', desc: 'Donador tabiiy koja', k: 0.2 },
  nappa: { label: 'Nappa', desc: 'Mayin, silliq koja', k: 0.45 },
  perf: { label: 'Teshikli charm', desc: 'Shamollatiladigan perforatsiya', k: 0.4 },
  quilt: { label: 'Romb tikuv', desc: 'Nappa, romb shaklida tikilgan', k: 0.7 },
  alcantara: { label: 'Alkantara', desc: "Baxmalsimon zamsha", k: 0.8 },
  croc: { label: 'Timsoh', desc: 'Timsoh naqshli koja', k: 0.9 },
  fabric: { label: 'Mato', desc: "To'qima gazlama", k: 0.15 },
  carbon: { label: 'Karbon', desc: "Karbon to'qima", k: 0.6 },
}
// Zavod materiali. Ro'yxatda yo'q zonada (kant, pol, bezak) material almashtirilmaydi
const MAT_STOCK = {
  seats: 'leather', inserts: 'perf', dash: 'leather', lower: 'leather', doors: 'leather', console: 'leather',
  steering: 'nappa', headliner: 'fabric',
}
// Zonada turgan material: tanlangani yoki zavodniki
export const matOf = (mats, zone) => (Object.hasOwn(SALON_MATS, mats[zone] ?? '') ? mats[zone] : MAT_STOCK[zone])
export const stockMat = (zone) => MAT_STOCK[zone]
export const matPrice = (zone, id) => (id === MAT_STOCK[zone] ? 0 : Math.round((SALON_ZONES[zone].price * SALON_MATS[id].k) / 1e5) * 1e5)

// Charm / plastik / mato ranglari
export const SALON_COLORS = [
  { name: 'Qora', hex: '#121315' },
  { name: 'Grafit', hex: '#3a3d42' },
  { name: 'Kulrang', hex: '#8b9096' },
  { name: 'Oq', hex: '#e8e4dc' },
  { name: 'Bej', hex: '#c9a67a' },
  { name: 'Karamel', hex: '#a0612e' },
  { name: 'Jigarrang', hex: '#5b331f' },
  { name: 'Olcha', hex: '#6e1424' },
  { name: 'Qizil', hex: '#b3121f' },
  { name: "To'q ko'k", hex: '#1d2f5a' },
  { name: 'Zaytun', hex: '#4a5236' },
]

// Bezak qatori uchun yorqin aksent ranglar
export const ACCENTS = [
  { name: 'Xrom', hex: '#d9dde2' },
  { name: 'Qizil', hex: '#e0102a' },
  { name: 'Sariq', hex: '#f2c20f' },
  { name: "To'q sariq", hex: '#ff6a00' },
  { name: 'Moviy', hex: '#1fb6ff' },
  { name: 'Yashil', hex: '#39d353' },
  { name: 'Oq', hex: '#f2f2f2' },
  { name: 'Karbon qora', hex: '#111214' },
]

// Tayyor uslublar. Song Plus DM-i zavodda ikki xil salon bilan chiqadi: Blue & Grey va Black & Brown.
export const SALON_PRESETS = [
  { name: "Ko'k-kulrang", desc: 'Zavod: Blue & Grey', set: {} },
  {
    name: 'Qora-jigarrang', desc: 'Zavod: Black & Brown',
    set: { seats: '#5b331f', inserts: '#5b331f', piping: '#c9a67a', doors: '#5b331f', dash: '#121315', lower: '#3a2115', console: '#121315', steering: '#121315' },
    mats: { seats: 'nappa', inserts: 'quilt' },
  },
  {
    name: 'Sport qizil', desc: 'Qora charm + qizil',
    set: { seats: '#121315', inserts: '#b3121f', piping: '#e0102a', dash: '#121315', lower: '#3a3d42', doors: '#121315', console: '#121315', steering: '#121315', trim: '#e0102a' },
    mats: { inserts: 'alcantara', steering: 'alcantara', doors: 'alcantara' },
  },
  {
    name: 'Oq lyuks', desc: 'Oq + bej, och shift',
    set: { seats: '#e8e4dc', inserts: '#c9a67a', piping: '#f2f2f2', dash: '#3a3d42', lower: '#e8e4dc', doors: '#e8e4dc', headliner: '#e8e4dc', console: '#3a3d42' },
    mats: { seats: 'nappa', inserts: 'quilt', headliner: 'alcantara' },
  },
]

export const AMBIENT_COLORS = [
  { name: 'Binafsha', hex: '#7c4dff' },
  { name: 'Moviy', hex: '#00b8ff' },
  { name: 'Qizil', hex: '#ff2d55' },
  { name: "To'q sariq", hex: '#ff8a1f' },
  { name: 'Oq', hex: '#ffffff' },
]

// Yukxona audiosi (scene/TrunkAudio.jsx)
export const AUDIO = {
  off: { label: "Yo'q", price: 0 },
  sub: { label: 'Sabvufer', desc: '1 × 12 dyuym, bitta kuchaytirgich', price: 4_800_000 },
  duo: { label: "Qo'sh bas", desc: '2 × 12 dyuym, polda kuchaytirgich', price: 9_500_000 },
  show: { label: 'Shou', desc: "2 × 15 dyuym, 2 kuchaytirgich, yon kolonkalar, neon", price: 18_500_000 },
}
export const audioOf = (b, car) => (car.audio && Object.hasOwn(AUDIO, b.audio) ? b.audio : 'off')

// ── Davlat raqami (O'zbekiston, 2008 yildan: 520×110 mm) ────
// Chapda hudud kodi, o'ngda bayroq va "UZ". Faqat lotin harflari.
export const PLATE_REGIONS = [
  { code: '01', name: 'Toshkent shahri' },
  { code: '10', name: 'Toshkent viloyati' },
  { code: '20', name: 'Sirdaryo' },
  { code: '25', name: 'Jizzax' },
  { code: '30', name: 'Samarqand' },
  { code: '40', name: "Farg'ona" },
  { code: '50', name: 'Namangan' },
  { code: '60', name: 'Andijon' },
  { code: '70', name: 'Qashqadaryo' },
  { code: '75', name: 'Surxondaryo' },
  { code: '80', name: 'Buxoro' },
  { code: '85', name: 'Navoiy' },
  { code: '90', name: 'Xorazm' },
  { code: '95', name: "Qoraqalpog'iston" },
]

// pattern: L — harf, D — raqam, bo'sh joy — guruhlar orasidagi oraliq
export const PLATE_TYPES = {
  shaxsiy: { label: 'Jismoniy shaxs', example: '01 A 777 AA', pattern: 'L DDD LL' },
  yuridik: { label: 'Yuridik shaxs', example: '01 777 AAA', pattern: 'DDD LLL' },
}

// "Chiroyli" raqamlar — tez tanlash uchun
export const PLATE_NUMBERS = ['777', '001', '007', '100', '999']

export const DEFAULT_BUILD = {
  paint: 'stock', // 'stock' — mashinaning zavod rangi
  finish: 'gloss',
  panels: Object.fromEntries(Object.keys(PANELS).map((p) => [p, 'stock'])), // rang, 'carbon' yoki 'stock' (kuzov rangida)
  vinyl: 'off', // VINYLS kaliti
  vinylColor: '#eef0f2',
  lamp: 'stock', // LAMPS kaliti
  rim: 'stock',
  rimColor: '#ff2d55',
  rimModel: 'stock', // RIM_MODELS kaliti
  rimSize: 0, // dyuym; 0 — shu mashinaning zavod o'lchami
  tireD: 0, // balon tashqi diametri, sm; 0 — zavodniki
  bumper: 'stock', // FRONT_KITS kaliti
  kitTrim: 'carbon', // KIT_TRIMS kaliti
  parts: Object.fromEntries(Object.keys(SLOTS).map((s) => [s, 'stock'])), // yuklangan detallar: slot → id
  partTrim: Object.fromEntries(Object.keys(SLOTS).map((s) => [s, 'carbon'])), // KIT_TRIMS kaliti
  tint: 0,
  drop: 0, // sm
  camber: 0, // gradus
  offset: 0, // sm
  neon: false,
  neonColor: '#b14dff',
  salon: Object.fromEntries(Object.keys(SALON_ZONES).map((z) => [z, 'stock'])), // har bir zona rangi
  salonMat: Object.fromEntries(Object.keys(MAT_STOCK).map((z) => [z, 'stock'])), // SALON_MATS kaliti
  steer: { ...DEFAULT_STEER }, // rul qismlari (steering.js)
  audio: 'off', // AUDIO kaliti
  audioColor: '#1f6bff',
  ambient: false,
  ambientColor: '#7c4dff',
  power: STOCK_POWER, // kuchaytirish: 'stock' | 's1' | 's2' (race/power.js)
  gears: '', // uzatma nisbatlari (race/gears.js); '' — zavod
  plate: true, // davlat raqami o'rnatilgan
  plateType: 'shaxsiy',
  plateRegion: '01',
  plateText: 'A123BC', // bo'sh joysiz; ko'rsatishda PLATE_TYPES pattern'i bo'yicha bo'linadi
}

// Kamera burchaklari (mashina old tomoni −Z, chap tomoni −X)
export const VIEWS = {
  intro: { pos: [-10, 3.8, -11], target: [0, 0.5, 0] },
  home: { pos: [-4.6, 1.5, -5.3], target: [0, 0.55, 0] },
  title: { pos: [3.7, 0.95, -7.0], target: [0, 0.38, 0], fov: 38 }, // start ekrani: pastdan, old tomondan
  menu: { pos: [4.3, 1.45, -6.4], target: [0, 0.95, 0], fov: 42 }, // asosiy menyu: tepada lenta uchun joy
  select: { pos: [4.3, 1.75, -6.7], target: [0, 0.8, 0], fov: 42 }, // "Mashina tanlash": mashina oldi o'ngga qaragan
  paint: { pos: [-5.2, 2.4, -3.4], target: [0, 0.6, 0] },
  rims: { pos: [-2.7, 0.6, -2.35], target: [-0.84, 0.36, -1.15] },
  bumper: { pos: [-2.2, 0.72, -5.0], target: [-0.06, 0.5, -1.63] }, // old bamper, pastdan 3/4
  tint: { pos: [-6.1, 1.35, 0.2], target: [0, 0.8, 0] },
  stance: { pos: [-4.4, 0.32, -2.9], target: [0, 0.42, 0] },
  neon: { pos: [-3.9, 0.55, 4.3], target: [0, 0.2, 0.2] },
  tires: { pos: [2.7, 0.6, -2.35], target: [0.83, 0.36, -1.15] },
  interior: { pos: [0.3, 1.28, 0.95], target: [-0.22, 0.68, -0.45], close: true }, // salon ichi
  mirrors: { pos: [-3.5, 1.5, -3.0], target: [-0.6, 0.95, -0.6] },
  vinyl: { pos: [-5.3, 1.9, -2.6], target: [0, 0.7, 0.1] },
  lamps: { pos: [-2.4, 1.0, -5.4], target: [0, 0.6, -1.7] },
  // detal slotlari (src/parts/slots.js)
  part_rear: { pos: [-2.4, 0.9, 5.2], target: [0.3, 0.6, 1.9] },
  part_spoiler: { pos: [-2.7, 1.9, 5.0], target: [0.1, 0.95, 1.6] },
  part_hood: { pos: [-2.4, 2.2, -4.7], target: [0.25, 0.8, -1.4] },
  part_side: { pos: [-4.7, 0.9, -1.6], target: [0, 0.5, 0.1] },
  part_lights: { pos: [-1.7, 0.95, -4.4], target: [-0.3, 0.66, -1.7] },
  part_roof: { pos: [-3.6, 3.2, 3.2], target: [0, 1.2, 0] },
}

// Muhitlar. Ixtiyoriy bayroqlar: ceiling: 'hex' — shiftda olti burchakli chiroq to'ri (kuzovda ham aks etadi),
// logo — neon "DRAGSPEED42" yozuvi, marks — poldagi bo'yalgan belgilar, pulse — neon panellar sekin "nafas oladi",
// ring: false — platforma halqasi yo'q, room — yopiq xona (devorlar, shift; kamera xona ichida qoladi)
// hall — "Underground" zali (scene/UndergroundHall.jsx), maxDist — kamera ustunlargacha yetmasligi uchun
// street — "Tungi ko'cha" (scene/NightStreet.jsx): fon kamera bilan buriladi, sun ham ko'chaga nisbatan (+Z — kamera tomon)
// mall — "Tashkent City" (scene/CityMall.jsx): savdo markazi oldidagi maydon; burilishi va kamerasi `street` bilan bir xil
export const MOODS = {
  city: {
    label: 'Tashkent City', bg: '#0a1024', floor: '#8b8a90', reflect: 20, accent: '#3d7dff', ring: false, fog: [35, 190],
    mall: true, street: { maxDist: 9.4, fov: 7 },
    sun: { color: '#eef1ff', i: 3, pos: [-3.5, 8.5, 4.5], radius: 3, shadow: 0.85 },
  },
  kocha: {
    label: "Tungi ko'cha", bg: '#141a2b', floor: '#a9abb4', reflect: 4, accent: '#b9d532', ring: false, fog: [16, 95],
    street: { maxDist: 8.8, fov: 2 },
    sun: { color: '#eef2ff', i: 3, pos: [-3.5, 8.5, 4.5], radius: 3, shadow: 0.85 },
  },
  underground: {
    label: 'Underground', bg: '#14181b', floor: '#b9bdbf', reflect: 1.1, accent: '#b9d532', ring: false, fog: [18, 48],
    hall: { maxDist: 8.6, fov: 0 },
    sun: { color: '#f2f8ff', i: 2.3, pos: [3, 9, -3.5], radius: 3, shadow: 0.8 },
  },
  garaj: {
    label: 'Garaj', bg: '#05060b', floor: '#07080d', reflect: 70, accent: '#26e0ff',
    strip: 2.2, stripColor: '#eef1ff', sideA: '#8a4dff', sideB: '#2f7bff', side: 1.8, key: '#ff3cac', keyI: 10,
    bars: { count: 16, color: '#5b4dff', alt: '#00d4ff', w: 0.14, h: 7, i: 3.2 },
    // asosiy (soya tashlovchi) yorug'lik: garajning shiftdagi chirog'i
    sun: { color: '#e8eeff', i: 1.4, pos: [-2.5, 9, -3.5] },
    ceiling: 'hex', hex: 2.4, hexEnv: 6, logo: true, marks: true, pulse: true,
  },
  uy: {
    label: 'Uy garaji', bg: '#0b0b0c', accent: '#ffb347', ring: false, fog: [40, 90],
    // xona o'lchami (m); kamera markazdan maxDist dan uzoqlashmaydi, ko'rish burchagi `fov` ga kengroq
    room: { w: 8.4, d: 9.6, h: 3, maxDist: 5.6, fov: 6 },
    // lyuminestsent chiroq soyasi yumshoq va och: qolgan yorug'likni xona (Environment) beradi.
    // radius — soya chetini yoyish (katta qiymat och polda "nuqtali" chet beradi), shadow — soya to'qligi 0..1
    sun: { color: '#fff1dc', i: 0.8, pos: [1.6, 9, 1.4], radius: 1.5, shadow: 0.5 },
  },
  studiya: {
    label: 'Studiya', bg: '#15171c', floor: '#1b1d22', reflect: 25, accent: '#ffffff',
    strip: 2.2, stripColor: '#ffffff', sideA: '#ffffff', sideB: '#ffffff', side: 2, key: '#ffffff', keyI: 6,
    bars: { count: 6, color: '#ffffff', alt: '#dfe6ff', w: 2.4, h: 5, i: 1.6 },
    sun: { color: '#ffffff', i: 1.8, pos: [-3, 8, -4] },
  },
  shom: {
    label: 'Shom', bg: '#120a08', floor: '#0e0806', reflect: 55, accent: '#ff9a3c',
    strip: 1.6, stripColor: '#ffd2a6', sideA: '#ff7a2f', sideB: '#ff3c6e', side: 1.5, key: '#ffb15c', keyI: 9,
    bars: { count: 12, color: '#ff7a2f', alt: '#ff3c6e', w: 0.18, h: 6, i: 3 },
    // past quyosh — uzun soyalar, salonga iliq nur
    sun: { color: '#ffc68f', i: 3.4, pos: [-9, 4.6, -2] },
    logo: true,
  },
}

// Nomer ko'rinishlari mashinadagi nomer joyidan hisoblanadi (old — chapdan, orqa — o'ngdan).
// Nishon nomerdan 0.3 m yonga surilgan — nomer ekranning o'ng qismida, chapdagi panel to'smaydi.
const plateViews = (p) =>
  p && {
    plate: { pos: [-0.75, p.front.y + 0.5, p.front.z - 2.05], target: [0.3, p.front.y + 0.06, p.front.z], fov: 30 },
    plate_rear: { pos: [0.75, p.rear.y + 0.5, p.rear.z + 2.05], target: [-0.3, p.rear.y + 0.06, p.rear.z], fov: 30 },
  }

export const viewsFor = (car) => ({ ...VIEWS, ...plateViews(car.plates), ...car.views })
// Mashinada bunday ko'rinish bo'lmasa (masalan, Ferrari'da salon_doors) — umumiy salon ko'rinishi
export const viewOf = (views, view) => views[view] ?? (view.startsWith('salon_') ? views.interior : views.home)

// Mashinadagi o'zgartirilgan salon zonalari
export const salonChanges = (b, car) => (car.zones ?? []).filter((z) => b.salon[z] !== 'stock')
// Material almashtirilgan zonalar (zavodnikidan farq qilsa)
export const matChanges = (b, car) => (car.salonMats ? car.zones.filter((z) => stockMat(z) && matOf(b.salonMat, z) !== stockMat(z)) : [])
export const presetPrice = (p, car) =>
  (car.zones ?? []).reduce((sum, z) => sum + (p.set[z] ? SALON_ZONES[z].price : 0) + (car.salonMats && p.mats?.[z] ? matPrice(z, p.mats[z]) : 0), 0)

// Kuzovdan boshqa rangga bo'yalgan qismlar
export const panelChanges = (b, car) => panelsOf(car).filter((id) => b.panels[id] !== 'stock')

// Ko'rinish reytingi: 0…10, har bir o'zgarish ozgina qo'shadi (NFSU2'dagi Visual Rating kabi)
export function visualRating(b, car) {
  let s = 0
  if (b.paint !== 'stock') s += 1
  s += { gloss: 0, metallic: 0.5, matte: 1, pearl: 1, chameleon: 1.5 }[b.finish]
  s += panelChanges(b, car).length * 0.3
  if (vinylOf(b) !== 'off') s += 0.8
  if (lampOf(b).price) s += 0.4
  if (b.rim !== 'stock') s += 0.5
  const w = wheelsOf(b, car)
  if (w.model !== 'stock') s += 0.75
  s += Math.max(0, w.inch - w.stock.inch) * 0.12
  s += { lip: 0.5, gt: 1 }[frontKit(b, car)] ?? 0
  s += Math.min(1.5, activeParts(b, car).length * 0.5)
  s += (car.noCabin ? 0 : b.tint * 0.7) + b.drop * 0.2 + Math.min(b.camber, 4) * 0.12 + b.offset * 0.1
  if (b.neon) s += 1
  s += Math.min(2, salonChanges(b, car).length * 0.24)
  s += Math.min(1, steerItems(b, car).length * 0.16)
  s += Math.min(1, matChanges(b, car).length * 0.18)
  if (b.ambient && !car.noCabin) s += 0.5
  s += { off: 0, sub: 0.3, duo: 0.6, show: 1 }[audioOf(b, car)]
  if (b.plate && /^(\d)\1\1$|^00\d$|^\d00$/.test(b.plateText.replace(/\D/g, ''))) s += 0.5 // 777, 001, 100...
  return Math.min(10, Math.round(s * 100) / 100)
}

// Buyurtma varag'i (ui/Order.jsx). telegram — do'kon foydalanuvchi nomi (@ siz); bo'sh bo'lsa mijoz kimga yuborishni o'zi tanlaydi
export const SHOP = { name: 'DragSpeed42', phone: '', telegram: '' }

const paintName = (hex) => PAINTS.find((p) => p.hex === hex)?.name ?? 'maxsus rang'

// items: [nomi, narxi, rang kodi?]
export const GEARS_PRICE = 15_000_000 // uzatma nisbatlarini o'zgartirish (taxminiy)

export function computePrice(b, car) {
  const items = []
  if (b.paint !== 'stock' || b.finish !== 'gloss') {
    const hex = b.paint === 'stock' ? car.defaultPaint : b.paint
    items.push([`Kuzovni to'liq bo'yash: ${b.paint === 'stock' ? 'zavod rangi' : paintName(hex)}`, 9_000_000, hex])
  }
  if (FINISHES[b.finish].price) items.push([`Qoplama: ${FINISHES[b.finish].label}`, FINISHES[b.finish].price])
  for (const id of panelChanges(b, car)) {
    const v = b.panels[id]
    items.push([`${panelLabel(car, id)}: ${v === 'carbon' ? 'karbon plyonka' : paintName(v)}`, v === 'carbon' ? PANELS[id].carbon : PANELS[id].price, v === 'carbon' ? '' : v])
  }
  if (vinylOf(b) !== 'off') items.push([`Vinil: ${VINYLS[b.vinyl].label}`, VINYLS[b.vinyl].price, b.vinylColor])
  if (lampOf(b).price) items.push([`Fara nuri: ${lampOf(b).label}`, lampOf(b).price])
  if (RIMS[b.rim].price) items.push([`Disklar: ${RIMS[b.rim].label}`, RIMS[b.rim].price, b.rim === 'custom' ? b.rimColor : ''])
  const w = wheelsOf(b, car)
  if (w.model !== 'stock') items.push([`Disk modeli: ${RIM_MODELS[w.model].label}`, RIM_MODELS[w.model].price])
  if (w.inch !== w.stock.inch) items.push([`Disk o'lchami R${w.inch}`, 2_000_000 + Math.max(0, w.inch - w.stock.inch) * 1_500_000])
  if (w.inch !== w.stock.inch || w.tire !== w.stock.tire) items.push([`Balonlar ${tireLabel(b, car)}`, 5_600_000])
  const kit = frontKit(b, car)
  if (kit) {
    items.push([`Old bamper: ${FRONT_KITS[kit].label}`, FRONT_KITS[kit].price])
    const trim = KIT_TRIMS[b.kitTrim]
    if (trim.price) items.push([`Bamper detallari: ${trim.label}`, trim.price])
  }
  for (const p of activeParts(b, car)) {
    items.push([`${SLOTS[p.slot].label}: ${p.label}`, p.price])
    const trim = KIT_TRIMS[b.partTrim[p.slot]] ?? KIT_TRIMS.carbon
    if (hasTrim(p) && trim.price) items.push([`${p.label} — ${trim.label}`, trim.price])
  }
  if (b.tint >= 0.05 && !car.noCabin) items.push([`Tonirovka ${Math.round(b.tint * 100)}%`, 900_000])
  if (b.drop > 0) items.push([`Koilover (−${b.drop} sm)`, 4_500_000])
  if (b.camber > 0) items.push([`Camber ${b.camber}°`, 1_200_000])
  if (b.offset > 0) items.push([`Prostavkalar ${b.offset} sm`, 900_000])
  if (b.neon) items.push(['Neon podsvetka', 1_600_000, b.neonColor])
  for (const z of salonChanges(b, car)) {
    const list = SALON_ZONES[z].accent ? ACCENTS : SALON_COLORS
    items.push([`Salon — ${zoneLabel(car, z)}: ${list.find((c) => c.hex === b.salon[z])?.name ?? 'maxsus rang'}`, SALON_ZONES[z].price, b.salon[z]])
  }
  for (const z of matChanges(b, car)) {
    const id = matOf(b.salonMat, z)
    items.push([`Material — ${SALON_ZONES[z].label}: ${SALON_MATS[id].label}`, matPrice(z, id)])
  }
  items.push(...steerItems(b, car))
  const audio = AUDIO[audioOf(b, car)]
  if (audio.price) items.push([`Yukxona audiosi: ${audio.label}`, audio.price, b.audioColor])
  if (b.ambient && !car.noCabin) items.push(["Ambient yorug'lik", 2_500_000, b.ambientColor])
  for (const p of partsOf(car.id, b.power)) items.push([`${p.name}: ${p.label}`, p.price])
  // gibridda pog'onali quti yo'q: u yerda uzatmalar faqat o'yin uchun
  if (kindOf(car.id) !== 'hybrid' && hasOwnGears(car.id, b)) items.push(['Uzatma nisbatlari: maxsus shesternalar', GEARS_PRICE])
  return { items, total: items.reduce((a, [, p]) => a + p, 0) }
}

export const formatSum = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
