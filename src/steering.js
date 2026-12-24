// ─────────────────────────────────────────────────────────────
//  Rul sozlamalari: tanlovlar, narxlar, tayyor uslublar (3D qismi — scene/SteeringWheel.jsx,
//  geometriyasi — tools/blender/make_byd_steering.py). Narxlar — taxminiy (so'm).
//  Ushlagich rangi va materiali — odatdagi salon zonasi: build.salon.steering, build.salonMat.steering.
//  Qolgani build.steer da: hamma qiymat satr, 'stock' — zavod holati.
// ─────────────────────────────────────────────────────────────

export const DEFAULT_STEER = {
  shape: 'stock', // STEER_SHAPES kaliti
  top: 'stock', // ustki charm rangi ('stock' — ushlagich bilan bir xil)
  topMat: 'stock', // ustki charm materiali: SALON_MATS kaliti
  stitch: 'stock', // tikuv rangi ('stock' — "Kant va tikuv" rangida)
  marker: 'stock', // "soat 12" belgisi rangi ('stock' — yo'q)
  trim: 'stock', // STEER_TRIMS kaliti
  ring: 'stock', // STEER_RINGS kaliti
  paddle: 'stock', // STEER_PADDLES kaliti
}

// Chambar shakli — alohida GLB: public/models/byd-steering-<kalit>.glb (npm run steering:shapes)
export const STEER_SHAPES = {
  stock: { label: 'Zavod', desc: 'Pasti sal yassi', price: 0 },
  round: { label: 'Klassik', desc: 'To\'liq dumaloq', price: 3_200_000 },
  sport: { label: 'Sport', desc: 'Usti va pasti yassi', price: 4_500_000 },
  yoke: { label: 'Yoke', desc: 'Usti ochiq, samolyotdagidek', price: 6_800_000 },
}
export const steerUrl = (cfg, shape) => (shape !== 'stock' && Object.hasOwn(STEER_SHAPES, shape) ? cfg.url.replace('.glb', `-${shape}.glb`) : cfg.url)

export const STEER_TOP_MATS = ['nappa', 'leather', 'perf', 'alcantara', 'carbon']

export const STEER_TRIMS = {
  stock: { label: 'Qora yaltiroq', price: 0 },
  carbon: { label: 'Karbon', price: 1_900_000 },
  metal: { label: 'Alyuminiy', price: 1_200_000 },
  paint: { label: 'Kuzov rangida', price: 900_000 },
}
export const STEER_RINGS = {
  stock: { label: 'Xrom', price: 0, color: '#e4e8eb' },
  black: { label: 'Qora', price: 250_000, color: '#0b0c0d' },
  gold: { label: 'Oltin', price: 400_000, color: '#e0a83a' },
  red: { label: 'Qizil', price: 300_000, color: '#c40f1f' },
}
export const STEER_PADDLES = {
  stock: { label: "Yo'q", price: 0 },
  black: { label: 'Qora', price: 1_100_000, color: '#101214', metalness: 0.4 },
  metal: { label: 'Alyuminiy', price: 1_500_000, color: '#c3c8cc', metalness: 1 },
  red: { label: 'Qizil', price: 1_500_000, color: '#b50d1b', metalness: 0.75 },
}
export const STEER_STITCHES = [
  { name: 'Oq', hex: '#e8e8e8' },
  { name: 'Qizil', hex: '#d3101f' },
  { name: "Ko'k", hex: '#2a62e0' },
  { name: 'Sariq', hex: '#f2c20f' },
  { name: "To'q sariq", hex: '#ff6a00' },
  { name: 'Yashil', hex: '#39d353' },
  { name: 'Qora', hex: '#121315' },
]
export const STEER_MARKERS = STEER_STITCHES.filter((c) => c.name !== 'Qora')

// color/mat — ushlagich (salon.steering, salonMat.steering), set — build.steer
export const STEER_PRESETS = [
  { name: 'Zavod', desc: 'Bir rangli nappa', color: 'stock', mat: 'stock', set: {} },
  { name: "Ko'k sport", desc: "Ko'k nappa + teshikli qora", color: '#21408c', mat: 'stock', set: { top: '#121315', topMat: 'perf', stitch: '#e8e8e8' } },
  {
    name: 'Karbon GT', desc: 'Alkantara, karbon, lepestka', color: '#121315', mat: 'alcantara',
    set: { top: '#3a3d42', topMat: 'carbon', stitch: '#d3101f', marker: '#d3101f', trim: 'carbon', ring: 'black', paddle: 'metal', shape: 'sport' },
  },
  { name: 'Lyuks', desc: 'Karamel va jigarrang', color: '#a0612e', mat: 'stock', set: { top: '#5b331f', topMat: 'leather', stitch: '#e8e8e8', trim: 'metal', ring: 'gold' } },
]

const PRICE = { top: 700_000, topMat: 600_000, stitch: 350_000, marker: 250_000 }
export const steerOpt = (map, id) => (Object.hasOwn(map, id) ? map[id] : map.stock)

// O'zgartirilgan qismlar: [nomi, narxi]. Rulini sozlab bo'lmaydigan mashinada — bo'sh
export function steerItems(b, car) {
  if (!car.steer) return []
  const s = b.steer
  const out = []
  if (s.top !== 'stock') out.push(['Rul — ustki qism rangi', PRICE.top])
  if (STEER_TOP_MATS.includes(s.topMat)) out.push(['Rul — ustki qism materiali', PRICE.topMat])
  if (s.stitch !== 'stock') out.push(['Rul — tikuv', PRICE.stitch])
  if (s.marker !== 'stock' && s.shape !== 'yoke') out.push(['Rul — «soat 12» belgisi', PRICE.marker])
  for (const [k, map, name] of [['shape', STEER_SHAPES, 'shakli'], ['trim', STEER_TRIMS, 'kegaylar'], ['ring', STEER_RINGS, 'emblema halqasi'], ['paddle', STEER_PADDLES, 'lepestkalar']]) {
    const o = steerOpt(map, s[k])
    if (o.price) out.push([`Rul — ${name}: ${o.label}`, o.price])
  }
  return out
}
export { PRICE as STEER_PRICE }
