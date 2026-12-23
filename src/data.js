import { SLOTS } from './parts/slots'
import { activeParts, hasTrim, partOf } from './parts'
import { DEFAULT_STEER, steerItems } from './steering'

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
  stats: { accel: 55, top: 52, handling: 50 },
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
  wheelKit: { width: 235, inch: [17, 22], tire: [67, 78] },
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
    // nishon bamperdan chapga surilgan — bamper ekranning o'ng qismida, chapdagi panel to'smaydi
    bumper: { pos: [-2.3, 0.68, -5.45], target: [0.34, 0.44, -2.2] },
    paint: { pos: [-5.6, 2.7, -3.8], target: [0, 0.85, 0] },
    rims: { pos: [-2.9, 0.7, -2.7], target: [-0.81, 0.37, -1.36] },
    tires: { pos: [2.9, 0.7, -2.7], target: [0.81, 0.37, -1.36] },
    tint: { pos: [-5.6, 1.45, 0.2], target: [0, 1.05, 0] },
    stance: { pos: [-4.8, 0.4, -3.2], target: [0, 0.5, 0] },
    neon: { pos: [-4.2, 0.6, 4.6], target: [0, 0.25, 0.2] },
    engine: { pos: [-3.6, 2.6, -5.0], target: [0, 0.8, -1.4] },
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
  stats: { accel: 80, top: 88, handling: 76 },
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
  chassis: ['main', 'steering_wheel'], // pasaytirilganda pastga tushadigan qismlar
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
  stats: { accel: 52, top: 56, handling: 54 },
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

export const CARS = [
  BYD_SONG_PLUS,
  MALIBU,
  FERRARI,
  { id: 'nexia3', name: 'Nexia 3', brand: 'Chevrolet', model: 'Nexia 3', shape: 'sedan', tag: '3D MODEL KERAK' },
  { id: 'cobalt', name: 'Cobalt', brand: 'Chevrolet', model: 'Cobalt', shape: 'sedan', tag: '3D MODEL KERAK' },
  { id: 'gentra', name: 'Gentra', brand: 'Chevrolet', model: 'Gentra', shape: 'sedan', tag: '3D MODEL KERAK' },
  { id: 'lacetti', name: 'Lacetti', brand: 'Chevrolet', model: 'Lacetti', shape: 'sedan', tag: '3D MODEL KERAK' },
  { id: 'spark', name: 'Spark', brand: 'Chevrolet', model: 'Spark', shape: 'hatch', tag: '3D MODEL KERAK' },
  { id: 'matiz', name: 'Matiz', brand: 'Daewoo', model: 'Matiz', shape: 'hatch', tag: '3D MODEL KERAK' },
  { id: 'damas', name: 'Damas', brand: 'Chevrolet', model: 'Damas', shape: 'van', tag: '3D MODEL KERAK' },
]

// "Mashina tanlash" ekranidagi turkumlar
export const CAR_FILTERS = [
  { label: 'Barcha mashinalar', test: () => true },
  { label: '3D modeli tayyor', test: (c) => !!c.url },
  ...[...new Set(CARS.map((c) => c.brand))].map((b) => ({ label: b, test: (c) => c.brand === b })),
]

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
}
export const RIM_SIZES = [17, 18, 19, 20, 21, 22]
export const STOCK_INCH = 19
export const STOCK_TIRE = 72 // sm

// Shu mashinadagi disk modeli, disk (dyuym) va balon (sm) o'lchami. wheelKit yo'q bo'lsa — zavod holati
export const wheelsOf = (b, car) =>
  car.wheelKit ? { model: partOf(b, car, 'rim') ? 'stock' : b.rimModel, inch: b.rimSize, tire: b.tireD } : { model: 'stock', inch: STOCK_INCH, tire: STOCK_TIRE }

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

export const ENGINES = [
  { label: 'Standart', desc: 'Zavod sozlamasi', accel: 0, top: 0, price: 0 },
  { label: 'Stage 1', desc: 'Chip-tyuning', accel: 6, top: 4, price: 4_000_000 },
  { label: 'Stage 2', desc: "Chip + sport chiqindi + havo filtri", accel: 13, top: 9, price: 15_000_000 },
  { label: 'Stage 3', desc: 'Turbo komplekt', accel: 24, top: 15, price: 38_000_000 },
]

export const TIRES = {
  stock: { label: 'Standart', desc: 'Har kunlik', handling: 0, accel: 0, top: 0, price: 0 },
  sport: { label: 'Sport', desc: 'Yaxshi ilashish', handling: 8, accel: 2, top: 0, price: 6_500_000 },
  slick: { label: 'Semi-slik', desc: 'Trek uchun', handling: 15, accel: 4, top: -3, price: 11_000_000 },
}

export const DEFAULT_BUILD = {
  paint: 'stock', // 'stock' — mashinaning zavod rangi
  finish: 'gloss',
  rim: 'stock',
  rimColor: '#ff2d55',
  rimModel: 'stock', // RIM_MODELS kaliti
  rimSize: STOCK_INCH, // dyuym
  tireD: STOCK_TIRE, // balon tashqi diametri, sm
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
  engine: 0,
  tires: 'stock',
  salon: Object.fromEntries(Object.keys(SALON_ZONES).map((z) => [z, 'stock'])), // har bir zona rangi
  salonMat: Object.fromEntries(Object.keys(MAT_STOCK).map((z) => [z, 'stock'])), // SALON_MATS kaliti
  steer: { ...DEFAULT_STEER }, // rul qismlari (steering.js)
  ambient: false,
  ambientColor: '#7c4dff',
  plate: true, // davlat raqami o'rnatilgan
  plateType: 'shaxsiy',
  plateRegion: '01',
  plateText: 'A123BC', // bo'sh joysiz; ko'rsatishda PLATE_TYPES pattern'i bo'yicha bo'linadi
}

export const CATEGORIES = [
  { id: 'paint', label: "Bo'yoq", view: 'paint' },
  { id: 'rims', label: 'Disklar', view: 'rims' },
  { id: 'bumper', label: 'Bamper', view: 'bumper' },
  { id: 'parts', label: 'Detallar', view: 'home' }, // faqat shu mashinaga detal bo'lsa ko'rinadi
  { id: 'tint', label: 'Tonirovka', view: 'tint' },
  { id: 'stance', label: 'Podveska', view: 'stance' },
  { id: 'neon', label: 'Neon', view: 'neon' },
  { id: 'interior', label: 'Salon', view: 'interior' },
  { id: 'engine', label: 'Dvigatel', view: 'engine' },
  { id: 'tires', label: 'Shinalar', view: 'tires' },
  { id: 'plate', label: 'Nomer', view: 'plate' },
]

// Kamera burchaklari (mashina old tomoni −Z, chap tomoni −X)
export const VIEWS = {
  intro: { pos: [-10, 3.8, -11], target: [0, 0.5, 0] },
  home: { pos: [-4.6, 1.5, -5.3], target: [0, 0.55, 0] },
  select: { pos: [4.3, 1.75, -6.7], target: [0, 0.8, 0], fov: 42 }, // "Mashina tanlash": mashina oldi o'ngga qaragan
  paint: { pos: [-5.2, 2.4, -3.4], target: [0, 0.6, 0] },
  rims: { pos: [-2.7, 0.6, -2.35], target: [-0.84, 0.36, -1.15] },
  bumper: { pos: [-1.9, 0.62, -4.6], target: [0.42, 0.4, -2.05] }, // old bamper, pastdan 3/4 (o'ngroqda)
  tint: { pos: [-5.2, 1.25, 0.2], target: [0, 0.8, 0] },
  stance: { pos: [-4.4, 0.32, -2.9], target: [0, 0.42, 0] },
  neon: { pos: [-3.9, 0.55, 4.3], target: [0, 0.2, 0.2] },
  engine: { pos: [3.9, 2.5, 4.7], target: [0, 0.6, 0.5] },
  tires: { pos: [2.7, 0.6, -2.35], target: [0.83, 0.36, -1.15] },
  interior: { pos: [0.3, 1.28, 0.95], target: [-0.22, 0.68, -0.45], close: true }, // salon ichi
  // detal slotlari (src/parts/slots.js)
  part_rear: { pos: [-2.4, 0.9, 5.2], target: [0.3, 0.6, 1.9] },
  part_spoiler: { pos: [-2.6, 2.0, 4.6], target: [0.25, 1.0, 1.7] },
  part_hood: { pos: [-2.4, 2.2, -4.7], target: [0.25, 0.8, -1.4] },
  part_side: { pos: [-4.7, 0.9, -1.6], target: [0, 0.5, 0.1] },
  part_roof: { pos: [-3.6, 3.2, 3.2], target: [0, 1.2, 0] },
}

// Muhitlar. Ixtiyoriy bayroqlar: ceiling: 'hex' — shiftda olti burchakli chiroq to'ri (kuzovda ham aks etadi),
// logo — neon "UZ TUNING HOUSE" yozuvi, marks — poldagi bo'yalgan belgilar, pulse — neon panellar sekin "nafas oladi",
// ring: false — platforma halqasi yo'q, room — yopiq xona (devorlar, shift; kamera xona ichida qoladi)
// hall — "Underground" zali (scene/UndergroundHall.jsx), maxDist — kamera ustunlargacha yetmasligi uchun
export const MOODS = {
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

const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v))

export function computeStats(b, car) {
  const base = car.stats
  // katta balon — og'irroq tortish, sal balandroq tezlik; past profil — aniqroq boshqaruv
  const { inch, tire } = wheelsOf(b, car)
  const big = tire - STOCK_TIRE
  const e = ENGINES[b.engine]
  const t = TIRES[b.tires]
  const extra = (k) => activeParts(b, car).reduce((n, p) => n + (p.stats?.[k] ?? 0), 0) // detal bergan qo'shimcha
  const camberFx = b.camber <= 3 ? b.camber * 1.2 : 3.6 - (b.camber - 3) * 1.6 // ortiqcha camber — zarar
  return {
    accel: clamp(base.accel + e.accel + t.accel - big * 0.6 + extra('accel')),
    top: clamp(base.top + e.top + t.top + (b.drop > 0 ? 1 : 0) + big * 0.4 + extra('top')),
    handling: clamp(base.handling + t.handling + b.drop * 1.4 + camberFx + b.offset * 1.2 + (inch - STOCK_INCH) * 1.2 - big * 0.6 + extra('handling')),
  }
}

export function styleStars(b, car) {
  let s = 0
  if (b.paint !== 'stock') s += 1
  s += { gloss: 0, metallic: 0.5, matte: 1, pearl: 1, chameleon: 1.5 }[b.finish]
  if (b.rim !== 'stock') s += 0.5
  const w = wheelsOf(b, car)
  if (w.model !== 'stock') s += 0.75
  if (w.inch >= 20) s += 0.25
  s += { lip: 0.5, gt: 1 }[frontKit(b, car)] ?? 0
  s += Math.min(1.5, activeParts(b, car).length * 0.5)
  if (b.tint >= 0.3) s += 0.5
  if (b.drop >= 3) s += 0.75
  if (b.camber >= 3) s += 0.5
  if (b.offset >= 2) s += 0.25
  if (b.neon) s += 1
  s += Math.min(1.25, salonChanges(b, car).length * 0.3)
  s += Math.min(0.75, steerItems(b, car).length * 0.2)
  s += Math.min(0.75, matChanges(b, car).length * 0.25)
  if (b.ambient) s += 0.5
  if (b.plate && /^(\d)\1\1$|^00\d$|^\d00$/.test(b.plateText.replace(/\D/g, ''))) s += 0.5 // 777, 001, 100...
  return Math.min(5, Math.round(s * 2) / 2)
}

export function computePrice(b, car) {
  const items = []
  if (b.paint !== 'stock' || b.finish !== 'gloss') items.push(["Kuzovni to'liq bo'yash", 9_000_000])
  if (FINISHES[b.finish].price) items.push([`Qoplama: ${FINISHES[b.finish].label}`, FINISHES[b.finish].price])
  if (RIMS[b.rim].price) items.push([`Disklar: ${RIMS[b.rim].label}`, RIMS[b.rim].price])
  const w = wheelsOf(b, car)
  if (w.model !== 'stock') items.push([`Disk modeli: ${RIM_MODELS[w.model].label}`, RIM_MODELS[w.model].price])
  if (w.inch !== STOCK_INCH) items.push([`Disk o'lchami R${w.inch}`, 2_000_000 + Math.max(0, w.inch - STOCK_INCH) * 1_500_000])
  if (w.inch !== STOCK_INCH || w.tire !== STOCK_TIRE) items.push([`Balonlar ${tireLabel(b, car)}`, 5_600_000])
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
  if (b.tint >= 0.05) items.push([`Tonirovka ${Math.round(b.tint * 100)}%`, 900_000])
  if (b.drop > 0) items.push([`Koilover (−${b.drop} sm)`, 4_500_000])
  if (b.camber > 0) items.push([`Camber ${b.camber}°`, 1_200_000])
  if (b.offset > 0) items.push([`Prostavkalar ${b.offset} sm`, 900_000])
  if (b.neon) items.push(['Neon podsvetka', 1_600_000])
  for (const z of salonChanges(b, car)) {
    const list = SALON_ZONES[z].accent ? ACCENTS : SALON_COLORS
    items.push([`Salon — ${SALON_ZONES[z].label}: ${list.find((c) => c.hex === b.salon[z])?.name ?? 'maxsus'}`, SALON_ZONES[z].price])
  }
  for (const z of matChanges(b, car)) {
    const id = matOf(b.salonMat, z)
    items.push([`Material — ${SALON_ZONES[z].label}: ${SALON_MATS[id].label}`, matPrice(z, id)])
  }
  items.push(...steerItems(b, car))
  if (b.ambient) items.push(["Ambient yorug'lik", 2_500_000])
  if (ENGINES[b.engine].price) items.push([`Dvigatel: ${ENGINES[b.engine].label}`, ENGINES[b.engine].price])
  if (TIRES[b.tires].price) items.push([`Shinalar: ${TIRES[b.tires].label}`, TIRES[b.tires].price])
  return { items, total: items.reduce((a, [, p]) => a + p, 0) }
}

export const formatSum = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
