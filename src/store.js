import { createContext, useContext } from 'react'
import { create } from 'zustand'
import { AUDIO, CARS, DEFAULT_BUILD, FINISHES, FRONT_KITS, KIT_TRIMS, LAMPS, MOODS, PLATE_TYPES, RIMS, RIM_MODELS, RIM_SIZES, VINYLS } from './data'
import { parsePath } from './menu'
import { CAR_FILTERS } from './race/klass'
import { STOCK_POWER } from './race/power'
import { GARAGE, QUALITY, SETTINGS, buildsOf, gpuAdvice, recall, remember } from './system'

export const activeCar = (s) => CARS.find((c) => c.id === s.carId)
export const useActiveCar = () => useStore(activeCar)
/** Istalgan mashinaning o'rnatilgan tuningi (kiydirib ko'rilayotgani emas) */
export const buildOf = (s, id) => (id === s.carId ? (s.saved ?? s.build) : (s.garage[id] ?? DEFAULT_BUILD))
// Faralar: start ekrani va menyuda doim yoniq, garajda — foydalanuvchi yoqsa
export const lightsOn = (s) => s.lights || s.screen === 'title' || s.screen === 'menu'

// Sahnadagi mashina qaysi holatdan o'qiydi: odatda asosiy do'kon, poygada raqib mashinasi uchun — o'ziniki (race/race.js)
export const CarStore = createContext(null)
export const useCarStore = () => useContext(CarStore) ?? useStore

// Hech narsa o'zgartirilmaganmi
export const isStockBuild = (build) => JSON.stringify(build) === JSON.stringify(DEFAULT_BUILD)

// Build'ni URL'ga yozish / o'qish — "Ulashish" havolasi shu orqali ishlaydi
export function encodeBuild(build) {
  return encodeURIComponent(btoa(JSON.stringify(build)))
}

// Ro'yxatdan tanlanadigan va oralig'i bor qiymatlar
const LISTS = { finish: FINISHES, vinyl: VINYLS, lamp: LAMPS, rim: RIMS, rimModel: RIM_MODELS, bumper: FRONT_KITS, kitTrim: KIT_TRIMS, audio: AUDIO, plateType: PLATE_TYPES }
const TOPS = { tint: 1, drop: 5, camber: 8, offset: 4 }

// Begona build (havola, brauzer xotirasi, onlayn raqib): eski yoki buzilgan bo'lsa ham ilovani ishdan chiqarmasin
export function safeBuild(parsed) {
  try {
    const build = { ...DEFAULT_BUILD }
    for (const [k, def] of Object.entries(DEFAULT_BUILD)) {
      const v = parsed[k]
      if (v === undefined || v === null || typeof v !== typeof def) continue
      if (typeof def === 'object') {
        // ichma-ich (salon zonalari): faqat ma'lum kalitlar va satr qiymatlar
        build[k] = { ...def }
        for (const kk of Object.keys(def)) if (typeof v[kk] === 'string') build[k][kk] = v[kk]
      } else build[k] = v
    }
    for (const [k, list] of Object.entries(LISTS)) if (!Object.hasOwn(list, build[k])) build[k] = DEFAULT_BUILD[k]
    for (const [k, top] of Object.entries(TOPS)) build[k] = Math.min(top, Math.max(0, build[k]))
    if (!parsed.panels && build.rimSize === 19) build.rimSize = 0 // eski havolalarda zavod o'lchami son bilan yozilgan
    if (!parsed.panels && build.tireD === 72) build.tireD = 0
    if (!RIM_SIZES.includes(build.rimSize)) build.rimSize = DEFAULT_BUILD.rimSize
    if (!(build.tireD >= 50 && build.tireD <= 80)) build.tireD = DEFAULT_BUILD.tireD
    for (const id of Object.keys(STOCK_POWER)) if (!['s1', 's2'].includes(build.power[id])) build.power[id] = 'stock'
    return build
  } catch {
    return { ...DEFAULT_BUILD }
  }
}

function readBuild(raw) {
  try {
    return raw ? safeBuild(JSON.parse(atob(decodeURIComponent(raw)))) : { ...DEFAULT_BUILD }
  } catch {
    return { ...DEFAULT_BUILD }
  }
}

let toastTimer

// ?mashina=ferrari&bolim=interior/seats — sahifa shu mashina va bo'limda ochiladi (yo'l — menu.js)
const params = new URLSearchParams(window.location.search)
const start = parsePath(params.get('bolim'))
// aniq bo'lim yoki kamera so'ralmagan bo'lsa — o'yindagidek start ekrani
const startTitle = !start && !params.get('kamera')
// havolada boshqa mashina ko'rsatilmagan bo'lsa — oxirgi marta qoldirilgan o'z mashinasi
const kept = recall(GARAGE)
const mine = startTitle && !params.has('mashina') ? kept : {}
const garage = Object.fromEntries(Object.entries(buildsOf(kept)).filter(([id]) => CARS.some((c) => c.id === id)).map(([id, raw]) => [id, readBuild(raw)]))
const startCar = Math.max(0, CARS.findIndex((c) => c.url && c.id === (params.get('mashina') ?? mine.car)))
const settings = recall(SETTINGS)
const startMood = [params.get('muhit'), settings.mood].find((m) => m && Object.hasOwn(MOODS, m)) ?? 'kocha'

export const useStore = create((set, get) => ({
  // build — ekranda ko'rinayotgani. saved — o'rnatilgani: variant faqat kiydirib ko'rilayotganda to'ladi, aks holda null.
  build: window.location.hash.length > 1 ? readBuild(window.location.hash.slice(1)) : (garage[CARS[startCar].id] ?? { ...DEFAULT_BUILD }),
  saved: null,
  garage, // har mashinaning o'z tuningi: { id: build }. Sahnadagi mashinaniki — build, bu yerga almashtirilganda yoziladi (buildOf)
  preview: (patch) =>
    set((s) => {
      const build = { ...s.build, ...patch }
      const saved = s.saved ?? s.build
      return { build, saved: JSON.stringify(build) === JSON.stringify(saved) ? null : saved }
    }),
  install: () => set({ saved: null }),
  revert: () => set((s) => (s.saved ? { build: s.saved, saved: null } : {})),
  resetBuild: () => set({ build: { ...DEFAULT_BUILD }, saved: null }),

  // O'rnatilmagan variant bilan chiqib ketmoqchi bo'lsa — avval so'raladi (ask — "Ha/Yo'q" dan keyin bajariladigan ish)
  ask: null,
  guard: (fn) => (get().saved ? set({ ask: fn }) : fn()),
  answer: (yes) => {
    const { ask, install, revert } = get()
    if (yes) install()
    else revert()
    set({ ask: null })
    ask?.()
  },

  // carIndex — tanlash panelida ko'rsatilgani; carId — sahnada turgan (3D modeli bor) mashina
  carIndex: startCar,
  carId: CARS[startCar].id,
  warming: true, // mashina yuklangan, lekin hali ko'rsatilmagan (Scene.jsx → Warmup)
  selectCar: (carIndex) =>
    set((s) => {
      const { id, url } = CARS[carIndex]
      if (!url) return { carIndex }
      if (id === s.carId) return { carIndex, viewNonce: s.viewNonce + 1 }
      // har mashinaning tuningi o'zida qoladi
      const garage = { ...s.garage, [s.carId]: s.saved ?? s.build }
      return { carIndex, carId: id, garage, build: garage[id] ?? { ...DEFAULT_BUILD }, saved: null, viewNonce: s.viewNonce + 1 }
    }),

  // Ekran: 'title' — start, 'menu' — asosiy menyu, 'select' — mashina tanlash, 'tune' — sozlash, 'race' — drag poyga (src/race)
  screen: params.has('poyga') ? 'race' : startTitle ? 'title' : 'tune',
  from: 'menu', // mashina tanlash va poyga tugagach qaytiladigan ekran: 'menu' yoki 'tune'
  leaveTo: (screen) => {
    set({ screen })
    if (screen === 'tune') get().goHome()
    else set((s) => ({ doors: {}, shop: [], item: null, autoRotate: false, view: screen, viewNonce: s.viewNonce + 1 }))
  },
  openMenu: () => get().guard(() => get().leaveTo('menu')),
  openTune: () => get().leaveTo('tune'),
  panel: null, // asosiy menyu ochilishi bilan kiriladigan bo'lim (MainMenu.jsx o'qib, tozalaydi)
  openFriends: () => {
    const s = get()
    set({ photo: false, order: false })
    if (s.screen === 'select') s.cancelSelect() // varaqlanayotgan mashina o'ziniki bo'lib qolmasin
    s.guard(() => {
      set({ panel: 'friends' })
      if (get().screen !== 'menu') get().leaveTo('menu')
    })
  },
  exitGame: () => get().leaveTo('title'),
  filter: 0, // CAR_FILTERS indeksi
  setFilter: (filter) => {
    const s = get()
    const fits = (c) => CAR_FILTERS[filter].test(c, buildOf(s, c.id))
    const first = CARS.findIndex(fits)
    if (first < 0) return // bo'sh bo'lim (masalan, hali S klass mashinangiz yo'q)
    set({ filter })
    // joriy mashina yangi bo'limda bo'lmasa — bo'limdagi birinchisi
    if (!fits(CARS[s.carIndex])) s.selectCar(first)
  },
  returnCar: startCar, // "Orqaga" bosilganda qaytadigan mashina
  openSelect: () =>
    set((s) => ({
      doors: {}, screen: 'select', from: s.screen, returnCar: s.carIndex, filter: 0, shop: [], item: null, autoRotate: false,
      view: 'select', viewNonce: s.viewNonce + 1,
    })),
  confirmCar: () => {
    const s = get()
    if (!CARS[s.carIndex].url) return
    s.back()
  },
  cancelSelect: () => {
    const s = get()
    s.selectCar(s.returnCar)
    s.back()
  },
  // tanlashdan qaytish: poyga ekranidan (yoki onlayn xonadan) kelingan bo'lsa — o'sha yerga
  back: () => {
    const { from, leaveTo, openRace } = get()
    if (from !== 'race') return leaveTo(from)
    set({ from: 'menu' })
    openRace()
  },

  openRace: () => get().guard(() => set((s) => ({ screen: 'race', from: s.screen !== 'select' ? s.screen : s.from === 'race' ? 'menu' : s.from, doors: {}, shop: [], item: null, autoRotate: false, view: 'home' }))),
  closeRace: () => get().leaveTo(get().from),
  openPower: () => {
    get().leaveTo('tune')
    get().setMenu(['power'], null)
    get().setView('lamps')
  },

  // Tuning menyusi: shop — ochilgan do'konlar yo'li ([] — bosh menyu), item — lentada turgan band (null — birinchisi)
  shop: start?.shop ?? [],
  item: start?.item ?? null,
  setMenu: (shop, item) => set({ shop, item, autoRotate: false }),

  // ?kamera=salon_doors — aniq kamera burchagi (sinash va ulashish uchun)
  view: params.get('kamera') ?? (startTitle ? 'title' : 'home'),
  viewNonce: 0,
  setView: (view) => set((s) => ({ view, viewNonce: s.viewNonce + 1 })),
  goHome: () => set((s) => ({ shop: [], item: null, view: 'home', viewNonce: s.viewNonce + 1 })),

  mood: startMood,
  setMood: (mood) => {
    set({ mood })
    remember(SETTINGS, { mood })
  },

  quality: Object.hasOwn(QUALITY, settings.quality ?? '') ? settings.quality : 'yuqori',
  setQuality: (quality) => {
    set({ quality })
    remember(SETTINGS, { quality })
  },
  // brauzer ishlatayotgan videokarta (Scene.jsx aytadi). Kuchsiz bo'lsa va sifat hali tanlanmagan bo'lsa — "Past"dan boshlanadi
  gpu: null,
  setGpu: (gpu) => set({ gpu, ...(gpuAdvice(gpu) && !settings.quality && { quality: 'past' }) }),

  autoRotate: false,
  toggleAutoRotate: () => set((s) => ({ autoRotate: !s.autoRotate })),

  lights: false,
  driving: false, // poyga ketyapti: taklif va xabarlar chalg'itmasin (RaceHud qo'yadi)
  daylight: false, // kunduzgi poyga trassasi: vinyetka va neon nuri kuchsizroq (RaceScene qo'yadi)
  wet: false, // yomg'irli poyga trassasi: linzadagi tomchilar va tezlik effekti (RaceScene qo'yadi)
  toggleLights: () => set((s) => ({ lights: !s.lights })),

  // Ochiq eshiklar (fl, fr, rl, rr, tail — orqa eshik) — faqat ko'rinish, havolaga yozilmaydi
  doors: {},
  toggleDoor: (key) => set((s) => ({ doors: { ...s.doors, [key]: !s.doors[key] } })),
  toggleDoors: () =>
    set((s) => {
      const open = !Object.values(s.doors).some(Boolean)
      return { doors: { fl: open, fr: open, rl: open, rr: open, tail: open } }
    }),

  order: false, // buyurtma varag'i ochiq
  openOrder: () => get().guard(() => set({ order: true })),

  photo: false,
  setPhoto: (photo) => set({ photo }),

  toast: null,
  toastGo: null, // xabar bosilganda bajariladigan ish; bo'lsa, xabar uzoqroq turadi
  showToast: (text, go = null) => {
    clearTimeout(toastTimer)
    set({ toast: text, toastGo: go })
    toastTimer = setTimeout(() => set({ toast: null, toastGo: null }), go ? 8000 : 3200)
  },
}))

// Faqat ishlab chiqishda: surat vositasi (tools/model/shot.mjs) kamerani shu orqali almashtiradi
if (import.meta.env.DEV) window.__store = useStore
