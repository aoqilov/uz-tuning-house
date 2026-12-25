import {
  ACCENTS, AMBIENT_COLORS, AUDIO, FINISHES, FRONT_KITS, KIT_TRIMS, LAMPS, NEON_COLORS, PAINTS, PANELS, RIMS, RIM_COLORS, RIM_MODELS, RIM_SIZES,
  SALON_COLORS, SALON_MATS, SALON_PRESETS, SALON_ZONES, VINYLS, audioOf, formatSum, frontKit, matOf, matPrice, panelLabel, panelsOf, presetPrice, vinylOf, stockMat, tireLabel, wheelsOf, zoneLabel,
} from './data'
import { hasTrim, partOf, partsFor } from './parts'
import { SLOTS } from './parts/slots'
import { POWER, powerIds, powerLabel } from './race/power'
import { kindOf, specOf, statsOf } from './race/specs'
import {
  DEFAULT_STEER, STEER_MARKERS, STEER_PADDLES, STEER_PRESETS, STEER_PRICE, STEER_RINGS, STEER_SHAPES, STEER_STITCHES, STEER_TOP_MATS, STEER_TRIMS,
} from './steering'

// ─────────────────────────────────────────────────────────────────────────────
//  Tuning menyusi — ma'lumotlar daraxti (ko'rinishi — ui/Tune.jsx).
//  Do'kon: { id, label, icon, view, items: [...] }
//  Band:   { id, label, icon, view, sound, + quyidagilardan keraklisi }
//    options: [{ id, label, desc, price, swatch | rim | surface, patch }], value — chapdagi ro'yxat
//    colors:  [{ name, hex, swatch }], color, setColor(hex) → patch                — pastdagi ranglar
//    sliders: [{ label, value, min, max, step, unit, set(v) → patch }]
//    panel: 'plate' — alohida oyna
//  Yangi detal (src/parts/list) o'z bandiga o'zi tushadi — bu faylga tegilmaydi.
// ─────────────────────────────────────────────────────────────────────────────

const GROUPS = new Set(['body', 'paint', 'special', 'interior', 'steering', 'power'])
// eski havolalar (?bolim=rims) ham ishlasin
const OLD = {
  paint: 'paint', rims: 'body/rim', bumper: 'body/front', parts: 'body', tint: 'special/tint', stance: 'body/stance',
  neon: 'special/neon', tires: 'body/tire', plate: 'special/plate',
}
export function parsePath(s) {
  if (!s) return null
  const path = (OLD[s] ?? s).split('/')
  const shop = []
  while (GROUPS.has(path[0])) shop.push(path.shift())
  return shop.length ? { shop, item: path[0] ?? null } : null
}

const entries = (map, patch, extra) => Object.entries(map).map(([id, o]) => ({ id, label: o.label, desc: o.desc, price: o.price, patch: patch(id), ...extra?.(id, o) }))
const palette = (list, id, patch) => list.map((c) => ({ id: c.hex, label: c.name, price: id, swatch: c.hex, patch: patch(c.hex) }))

function bodyShop(car, b) {
  const items = []
  // to'plamga qo'shiladigan qoplama narxi — smetadagi farq tushunarli bo'lsin
  const trimNote = (id) => (KIT_TRIMS[id]?.price ? `qoplama: ${KIT_TRIMS[id].label} +${formatSum(KIT_TRIMS[id].price)}` : undefined)
  const slotItem = (slot, extra = {}) => {
    const list = partsFor(car, slot).map((p) => ({ id: p.id, label: p.label, desc: p.desc, price: p.price, patch: { parts: { ...b.parts, [slot]: p.id }, ...extra.patch } }))
    const active = partOf(b, car, slot)
    const before = extra.before ?? [{ id: 'stock', label: 'Zavod', price: 0, patch: { parts: { ...b.parts, [slot]: 'stock' } } }]
    if (before.length + list.length < 2) return
    items.push({ id: slot, label: extra.label ?? SLOTS[slot].label, icon: slot, view: SLOTS[slot].view, sound: 'wrench', lights: SLOTS[slot].lights, options: [...before, ...list], value: active?.id ?? extra.value ?? 'stock', note: active ? (hasTrim(active) ? trimNote(b.partTrim[slot]) : undefined) : extra.note })
    if (active && hasTrim(active))
      items.push({
        id: `${slot}_trim`, label: `${SLOTS[slot].label} — qoplama`, icon: 'carbon', view: SLOTS[slot].view, sound: 'spray',
        options: entries(KIT_TRIMS, (id) => ({ partTrim: { ...b.partTrim, [slot]: id } })), value: b.partTrim[slot],
      })
  }

  const kits = Object.keys(car.kits?.front ?? {})
  slotItem('front', {
    before: ['stock', ...kits].map((id) => ({ id, label: id === 'stock' ? 'Zavod' : FRONT_KITS[id].label, desc: FRONT_KITS[id].desc, price: FRONT_KITS[id].price, patch: { bumper: id, parts: { ...b.parts, front: 'stock' } } })),
    value: frontKit(b, car) ?? 'stock', note: frontKit(b, car) && trimNote(b.kitTrim), patch: { bumper: 'stock' },
  })
  if (frontKit(b, car))
    items.push({ id: 'kit_trim', label: 'Bamper — qoplama', icon: 'carbon', view: 'bumper', sound: 'spray', options: entries(KIT_TRIMS, (id) => ({ kitTrim: id })), value: b.kitTrim })

  for (const slot of Object.keys(SLOTS)) if (slot !== 'front' && slot !== 'rim') slotItem(slot)

  slotItem('rim', {
    label: 'Disk modeli',
    before: car.wheelKit ? entries(RIM_MODELS, (id) => ({ rimModel: id, parts: { ...b.parts, rim: 'stock' } }), (id) => ({ rim: id })) : undefined,
    value: car.wheelKit ? b.rimModel : 'stock',
  })
  if (car.wheelKit) {
    const w = wheelsOf(b, car)
    const [lo, hi] = car.wheelKit.inch
    items.push({
      id: 'rimsize', label: "Disk o'lchami", icon: 'rimsize', view: 'rims', sound: 'wrench', note: tireLabel(b, car),
      options: RIM_SIZES.filter((n) => n >= lo && n <= hi).map((n) => ({ id: String(n), label: `R${n}`, desc: n === w.stock.inch ? "Zavod o'lchami" : undefined, patch: { rimSize: n === w.stock.inch ? 0 : n } })), value: String(w.inch),
    })
    items.push({
      id: 'tire', label: 'Balon diametri', icon: 'tire', view: 'tires', sound: 'wrench', note: tireLabel(b, car),
      sliders: [{ label: 'Diametr', value: w.tire, min: car.wheelKit.tire[0], max: car.wheelKit.tire[1], step: 1, unit: ' sm', set: (v) => ({ tireD: v === w.stock.tire ? 0 : v }) }],
    })
  }
  items.push({
    id: 'stance', label: 'Podveska', icon: 'stance', view: 'stance', sound: 'wrench',
    sliders: [
      { label: 'Pasaytirish', value: b.drop, min: 0, max: 5, step: 0.5, unit: ' sm', set: (drop) => ({ drop }) },
      { label: 'Camber', value: b.camber, min: 0, max: 8, step: 0.5, unit: '°', set: (camber) => ({ camber }) },
      { label: 'Kenglik', value: b.offset, min: 0, max: 4, step: 0.5, unit: ' sm', set: (offset) => ({ offset }) },
    ],
  })
  return items
}

const paintShop = (car, b) => [
  {
    id: 'base', label: "Kuzov bo'yog'i", icon: 'paint', view: 'paint', sound: 'spray',
    options: entries(FINISHES, (finish) => ({ finish })), value: b.finish,
    colors: [{ name: 'Zavod rangi', hex: 'stock', swatch: car.defaultPaint }, ...PAINTS], color: b.paint, basePrice: b.paint !== 'stock' || b.finish !== 'gloss' ? 9_000_000 : 0, setColor: (paint) => ({ paint }),
  },
  ...panelsOf(car).map((id) => {
    const p = PANELS[id]
    const v = b.panels[id]
    const set = (hex) => ({ panels: { ...b.panels, [id]: hex } })
    const own = v !== 'stock' && v !== 'carbon'
    return {
      id, label: `${panelLabel(car, id)} — rangi`, icon: id, view: p.view, sound: 'spray',
      options: [
        { id: 'stock', label: 'Kuzov rangida', price: 0, patch: set('stock') },
        { id: 'black', label: 'Qora', price: p.price, swatch: '#0b0b0d', patch: set('#0b0b0d') },
        { id: 'carbon', label: 'Karbon plyonka', price: p.carbon, patch: set('carbon') },
        ...(own && v !== '#0b0b0d' ? [{ id: 'own', label: 'Rangli', price: p.price, swatch: v, patch: set(v) }] : []),
      ],
      value: own ? (v === '#0b0b0d' ? 'black' : 'own') : v,
      colors: PAINTS, color: own ? v : null, setColor: set,
    }
  }),
  {
    id: 'vinyl', label: 'Vinil', icon: 'vinyl', view: 'vinyl', sound: 'spray',
    options: entries(VINYLS, (vinyl) => ({ vinyl })), value: vinylOf(b),
    ...(vinylOf(b) !== 'off' && { colors: PAINTS, color: b.vinylColor, setColor: (vinylColor) => ({ vinylColor }) }),
  },
  {
    id: 'rim', label: "Disk bo'yog'i", icon: 'rimpaint', view: 'rims', sound: 'spray',
    options: entries(RIMS, (rim) => ({ rim }), (id, r) => ({ swatch: r.color ?? b.rimColor })), value: b.rim,
    colors: RIM_COLORS.map((hex) => ({ hex, name: 'Rangli disk' })), color: b.rim === 'custom' ? b.rimColor : null, setColor: (rimColor) => ({ rim: 'custom', rimColor }),
  },
]

const specialShop = (car, b) => [
  {
    id: 'lamp', label: 'Fara rangi', icon: 'lamp', view: 'lamps', sound: 'neon', lights: true,
    options: entries(LAMPS, (lamp) => ({ lamp }), (_, l) => ({ swatch: l.color })), value: Object.hasOwn(LAMPS, b.lamp) ? b.lamp : 'stock',
  },
  {
    id: 'neon', label: 'Tag neoni', icon: 'neon', view: 'neon', sound: 'neon',
    options: [{ id: 'off', label: "O'chiq", price: 0, patch: { neon: false } }, ...palette(NEON_COLORS, 1_600_000, (neonColor) => ({ neon: true, neonColor }))],
    value: b.neon ? b.neonColor : 'off',
  },
  !car.noCabin && {
    id: 'tint', label: 'Oyna tonirovkasi', icon: 'tint', view: 'tint', sound: 'soft',
    options: [0, 15, 35, 50, 70, 85, 95].map((v) => ({
      id: String(v), label: v ? `${v}%` : 'Zavod oynasi', price: v ? 900_000 : 0, swatch: `rgb(${[1, 1.05, 1.1].map((k) => Math.round(200 * (1 - v / 100) * k + 8)).join()})`,
      desc: v >= 35 ? 'Ruxsatnoma talab qilinadi' : undefined, patch: { tint: v / 100 },
    })),
    value: String(Math.round(b.tint * 100)),
  },
  { id: 'plate', label: 'Davlat raqami', icon: 'plate', view: 'plate', sound: 'wrench', panel: 'plate' },
].filter(Boolean)

function interiorShop(car, b) {
  const zones = car.zones ?? []
  const hexOf = (z) => (b.salon[z] === 'stock' ? car.zoneStock?.[z] : b.salon[z]) ?? '#888888'
  const items = []

  if (zones.length > 2) {
    const sameMat = (p, z) => !car.salonMats || !stockMat(z) || matOf(b.salonMat, z) === (p.mats?.[z] ?? stockMat(z))
    items.push({
      id: 'style', label: 'Tayyor uslublar', icon: 'style', view: 'interior', sound: 'soft',
      options: SALON_PRESETS.map((p) => ({
        id: p.name, label: p.name, desc: p.desc, price: presetPrice(p, car), swatch: p.set.inserts ?? car.zoneStock?.inserts,
        patch: {
          salon: { ...b.salon, ...Object.fromEntries(zones.map((z) => [z, p.set[z] ?? 'stock'])) },
          ...(car.salonMats && { salonMat: Object.fromEntries(Object.keys(b.salonMat).map((z) => [z, p.mats?.[z] ?? 'stock'])) }),
        },
      })),
      value: SALON_PRESETS.find((p) => zones.every((z) => (p.set[z] ?? 'stock') === b.salon[z] && sameMat(p, z)))?.name ?? null,
    })
  }

  const zoneItem = (z) => {
    const info = SALON_ZONES[z]
    return {
      id: z, label: zoneLabel(car, z), icon: z, view: info.view, sound: 'soft',
      ...(car.salonMats && stockMat(z) && {
        options: Object.entries(SALON_MATS).map(([id, m]) => ({
          id, label: m.label, desc: m.desc, price: matPrice(z, id), surface: [id, hexOf(z), hexOf('piping')],
          patch: { salonMat: { ...b.salonMat, [z]: id === stockMat(z) ? 'stock' : id } },
        })),
        value: matOf(b.salonMat, z),
      }),
      colors: [{ name: 'Zavod rangi', hex: 'stock', swatch: car.zoneStock?.[z] }, ...(info.accent ? ACCENTS : SALON_COLORS)],
      color: b.salon[z], colorPrice: info.price, setColor: (hex) => ({ salon: { ...b.salon, [z]: hex } }),
    }
  }
  for (const z of zones) {
    if (z === 'steering' && car.steer) items.push({ id: 'steering', label: 'Rul', icon: 'steering', view: 'salon_steering', items: steeringShop(car, b, zoneItem(z), hexOf) })
    else items.push(zoneItem(z))
  }
  if (car.audio)
    items.push({
      id: 'audio', label: 'Yukxona audiosi', icon: 'audio', view: 'trunk', sound: 'wrench', opens: 'tail',
      options: entries(AUDIO, (audio) => ({ audio })), value: audioOf(b, car),
      ...(audioOf(b, car) !== 'off' && { colors: NEON_COLORS, color: b.audioColor, setColor: (audioColor) => ({ audioColor }) }),
    })
  items.push({
    id: 'ambient', label: 'Salon neoni', icon: 'ambient', view: 'interior', sound: 'neon',
    options: [{ id: 'off', label: "O'chiq", price: 0, patch: { ambient: false } }, ...palette(AMBIENT_COLORS, 2_500_000, (ambientColor) => ({ ambient: true, ambientColor }))],
    value: b.ambient ? b.ambientColor : 'off',
  })
  return items
}

function steeringShop(car, b, grip, hexOf) {
  const s = b.steer
  const view = 'salon_steering'
  const steer = (patch) => ({ steer: { ...s, ...patch } })
  const gripHex = hexOf('steering')
  const topHex = s.top === 'stock' ? gripHex : s.top
  const thread = s.stitch === 'stock' ? hexOf('piping') : s.stitch
  const same = (p) => b.salon.steering === p.color && b.salonMat.steering === p.mat && Object.keys(DEFAULT_STEER).every((k) => s[k] === (p.set[k] ?? 'stock'))
  const goods = (id, label, icon, map) => ({
    id, label, icon, view, sound: 'wrench', value: Object.hasOwn(map, s[id]) ? s[id] : 'stock',
    options: entries(map, (v) => steer({ [id]: v }), (_, o) => ({ swatch: o.color })),
  })
  return [
    {
      id: 'wheel_style', label: 'Rul uslublari', icon: 'style', view, sound: 'soft', value: STEER_PRESETS.find(same)?.name ?? null,
      options: STEER_PRESETS.map((p) => ({
        id: p.name, label: p.name, desc: p.desc, swatch: p.color === 'stock' ? car.zoneStock?.steering : p.color,
        patch: { salon: { ...b.salon, steering: p.color }, salonMat: { ...b.salonMat, steering: p.mat }, steer: { ...DEFAULT_STEER, ...p.set } },
      })),
    },
    goods('shape', 'Rul shakli', 'steering', STEER_SHAPES),
    { ...grip, id: 'grip', label: 'Ushlagich' },
    {
      id: 'top', label: 'Ustki qism', icon: 'steering_top', view, sound: 'soft',
      options: [
        { id: 'stock', label: 'Bir xil', desc: 'Ushlagich materiali', price: 0, surface: [matOf(b.salonMat, 'steering'), topHex, thread], patch: steer({ topMat: 'stock' }) },
        ...STEER_TOP_MATS.map((id) => ({ id, label: SALON_MATS[id].label, desc: SALON_MATS[id].desc, price: STEER_PRICE.topMat, surface: [id, topHex, thread], patch: steer({ topMat: id }) })),
      ],
      value: STEER_TOP_MATS.includes(s.topMat) ? s.topMat : 'stock',
      colors: [{ name: 'Ushlagich rangida', hex: 'stock', swatch: gripHex }, ...SALON_COLORS], color: s.top, colorPrice: STEER_PRICE.top, setColor: (top) => steer({ top }),
    },
    {
      id: 'stitch', label: 'Tikuv', icon: 'stitch', view, sound: 'soft',
      colors: [{ name: 'Salon tikuvi rangida', hex: 'stock', swatch: hexOf('piping') }, ...STEER_STITCHES], color: s.stitch, colorPrice: STEER_PRICE.stitch, setColor: (stitch) => steer({ stitch }),
    },
    s.shape !== 'yoke' && {
      id: 'marker', label: '«Soat 12» belgisi', icon: 'marker', view, sound: 'soft',
      colors: [{ name: "Belgi yo'q", hex: 'stock', swatch: topHex }, ...STEER_MARKERS], color: s.marker, colorPrice: STEER_PRICE.marker, setColor: (marker) => steer({ marker }),
    },
    goods('trim', 'Kegaylar', 'spokes', STEER_TRIMS),
    goods('ring', 'Emblema halqasi', 'ring', STEER_RINGS),
    goods('paddle', 'Lepestkalar', 'paddle', STEER_PADDLES),
  ].filter(Boolean)
}

// Kuchaytirish: ro'yxat mashina turiga qarab chiqadi (elektroda turbina va quti yo'q). Raqamlar — ui/Tune.jsx dagi Stats
const powerShop = (car, b) => {
  const kind = kindOf(car.id)
  // torti kichik mashinada zavod baloni ham sirpanmaydi: pul bekorga ketmasin
  const time = (tires) => statsOf(car.id, { ...b, power: { ...b.power, tires } }).t1000
  const idle = time('stock') - time('s2') < 0.01
  const list = powerIds(kind).map((id) => {
    const p = POWER[id]
    const list = [{ label: p.stock ?? 'Zavod', price: 0 }, ...p.stages(kind)]
    return {
      id, label: powerLabel(id, kind), icon: p.icon, view: p.view, sound: 'wrench', value: b.power[id],
      note: id === 'tires' && idle ? "Hozirgi kuchda deyarli foydasi yo'q: motor zavod balonini ham sirpantirmaydi" : null,
      options: list.map((o, i) => ({ ...o, id: ['stock', 's1', 's2'][i], patch: { power: { ...b.power, [id]: ['stock', 's1', 's2'][i] } } })),
    }
  })
  if (specOf(car.id).gears.length > 1) list.push({ id: 'gears', label: "Kuchni uzatmalarga bo'lish", icon: 'gears', view: 'lamps', sound: 'wrench', panel: 'gears' })
  return list
}

export const buildMenu = (car, b) => [
  { id: 'body', label: 'Kuzov', icon: 'body', view: 'home', items: bodyShop(car, b) },
  { id: 'paint', label: "Bo'yoq", icon: 'paint', view: 'paint', items: paintShop(car, b) },
  { id: 'special', label: 'Maxsus', icon: 'neon', view: 'neon', items: specialShop(car, b) },
  !car.noCabin && { id: 'interior', label: 'Salon', icon: 'seats', view: 'tint', items: interiorShop(car, b) },
  { id: 'power', label: 'Kuchaytirish', icon: 'power', view: 'part_hood', items: powerShop(car, b) },
].filter(Boolean)

// Yo'l bo'yicha: { title, items, at } — ochilgan do'kon va lentada turgan band
export function locate(menu, shop, item) {
  let items = menu
  let title = 'Tuning'
  for (const id of shop) {
    const g = items.find((n) => n.id === id && n.items)
    if (!g) break
    items = g.items
    title = g.label
  }
  return { title, items, at: Math.max(0, items.findIndex((n) => n.id === item)) }
}
