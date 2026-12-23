import { create } from 'zustand'
import { CARS, CAR_FILTERS, CATEGORIES, DEFAULT_BUILD, FRONT_KITS, KIT_TRIMS, MOODS, RIM_MODELS, RIM_SIZES } from './data'

export const activeCar = (s) => CARS.find((c) => c.id === s.carId)
export const useActiveCar = () => useStore(activeCar)

// Hech narsa o'zgartirilmaganmi
export const isStockBuild = (build) => JSON.stringify(build) === JSON.stringify(DEFAULT_BUILD)

// Build'ni URL'ga yozish / o'qish — "Ulashish" havolasi shu orqali ishlaydi
export function encodeBuild(build) {
  return encodeURIComponent(btoa(JSON.stringify(build)))
}

function loadBuildFromHash() {
  try {
    const raw = window.location.hash.slice(1)
    if (!raw) return { ...DEFAULT_BUILD }
    const parsed = JSON.parse(atob(decodeURIComponent(raw)))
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
    // ro'yxatdagi qiymatlar (eski yoki buzilgan havola ilovani ishdan chiqarmasin)
    if (!Object.hasOwn(FRONT_KITS, build.bumper)) build.bumper = DEFAULT_BUILD.bumper
    if (!Object.hasOwn(KIT_TRIMS, build.kitTrim)) build.kitTrim = DEFAULT_BUILD.kitTrim
    if (!Object.hasOwn(RIM_MODELS, build.rimModel)) build.rimModel = DEFAULT_BUILD.rimModel
    if (!RIM_SIZES.includes(build.rimSize)) build.rimSize = DEFAULT_BUILD.rimSize
    if (!(build.tireD >= 67 && build.tireD <= 78)) build.tireD = DEFAULT_BUILD.tireD
    return build
  } catch {
    return { ...DEFAULT_BUILD }
  }
}

let toastTimer

// ?mashina=ferrari&bolim=interior — sahifa shu mashina va bo'limda ochiladi
const params = new URLSearchParams(window.location.search)
const startCategory = CATEGORIES.find((c) => c.id === params.get('bolim'))
// aniq bo'lim yoki kamera so'ralmagan bo'lsa — avval "Mashina tanlash" ekrani
const startSelect = !startCategory && !params.get('kamera')
const startCar = Math.max(0, CARS.findIndex((c) => c.url && c.id === params.get('mashina')))

export const useStore = create((set, get) => ({
  build: loadBuildFromHash(),
  setBuild: (patch) => set((s) => ({ build: { ...s.build, ...patch } })),
  resetBuild: () => set({ build: { ...DEFAULT_BUILD } }),

  // carIndex — tanlash panelida ko'rsatilgani; carId — sahnada turgan (3D modeli bor) mashina
  carIndex: startCar,
  carId: CARS[startCar].id,
  selectCar: (carIndex) =>
    set((s) =>
      CARS[carIndex].url
        ? { carIndex, carId: CARS[carIndex].id, viewNonce: s.viewNonce + 1 }
        : { carIndex },
    ),

  // Ekran: 'select' — mashina tanlash, 'tune' — sozlash
  screen: startSelect ? 'select' : 'tune',
  filter: 0, // CAR_FILTERS indeksi
  setFilter: (filter) => {
    set({ filter })
    const { carIndex, selectCar } = get()
    // joriy mashina yangi turkumda bo'lmasa — turkumdagi birinchisi
    if (!CAR_FILTERS[filter].test(CARS[carIndex])) selectCar(CARS.findIndex(CAR_FILTERS[filter].test))
  },
  returnCar: null, // "Orqaga" bosilganda qaytadigan mashina (birinchi kirishda yo'q)
  openSelect: () =>
    set((s) => ({
      doors: {}, screen: 'select', returnCar: s.carIndex, filter: 0, category: null, autoRotate: false,
      view: 'select', viewNonce: s.viewNonce + 1,
    })),
  confirmCar: () => {
    const s = get()
    if (!CARS[s.carIndex].url) return
    set({ screen: 'tune' })
    s.goHome()
  },
  cancelSelect: () => {
    const s = get()
    if (s.returnCar === null) return
    s.selectCar(s.returnCar)
    set({ screen: 'tune' })
    s.goHome()
  },

  category: startCategory?.id ?? null,
  setCategory: (category) =>
    set((s) => ({
      category,
      view: category ? CATEGORIES.find((c) => c.id === category).view : 'home',
      viewNonce: s.viewNonce + 1,
      autoRotate: category ? false : s.autoRotate,
    })),

  // ?kamera=salon_doors — aniq kamera burchagi (sinash va ulashish uchun)
  view: params.get('kamera') ?? startCategory?.view ?? (startSelect ? 'select' : 'home'),
  viewNonce: 0,
  setView: (view) => set((s) => ({ view, viewNonce: s.viewNonce + 1 })),
  goHome: () => set((s) => ({ category: null, view: 'home', viewNonce: s.viewNonce + 1 })),

  mood: Object.hasOwn(MOODS, params.get('muhit') ?? '') ? params.get('muhit') : 'underground',
  setMood: (mood) => set({ mood }),

  autoRotate: false,
  toggleAutoRotate: () => set((s) => ({ autoRotate: !s.autoRotate })),

  lights: false,
  toggleLights: () => set((s) => ({ lights: !s.lights })),

  // Ochiq eshiklar (fl, fr, rl, rr) — faqat ko'rinish, havolaga yozilmaydi
  doors: {},
  toggleDoor: (key) => set((s) => ({ doors: { ...s.doors, [key]: !s.doors[key] } })),
  toggleDoors: () =>
    set((s) => {
      const open = !Object.values(s.doors).some(Boolean)
      return { doors: { fl: open, fr: open, rl: open, rr: open } }
    }),

  photo: false,
  setPhoto: (photo) => set({ photo }),

  toast: null,
  showToast: (text) => {
    clearTimeout(toastTimer)
    set({ toast: text })
    toastTimer = setTimeout(() => set({ toast: null }), 3200)
  },
}))

// Faqat ishlab chiqishda: surat vositasi (tools/model/shot.mjs) kamerani shu orqali almashtiradi
if (import.meta.env.DEV) window.__store = useStore
