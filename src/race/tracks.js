import { SITE } from '../licences.js'
import { TRACK } from './sim.js'

// ─────────────────────────────────────────────────────────────────────────────
//  Trassalar, masofalar va polosalar. Yo'lning o'zi doim 4 polosali, polosalar joyidan siljimaydi;
//  o'yinchilar soniga qarab faqat chetdagi reklama to'siqlari suriladi (walls).
// ─────────────────────────────────────────────────────────────────────────────

export const MAX_PLAYERS = 4
export const LANE_W = 4.6 // polosa eni, m
const SHOULDER = 2 // polosa chetidan to'siq o'rtasigacha

// Karta ekranidagi uchish yo'li [z, kamera x, y, qarash nuqtasi x, y (70 m oldinda)]: avval monument, keyin tunnel ustidan Olimpiya shaharchasi
const FLY = [[45, 4, 5.5, 26, 13], [-330, 6, 9, 48, 14], [-520, 4, 16, 10, 12], [-700, -8, 34, -52, 16], [-1060, -14, 40, -78, 14]]
// Qamchiq: yo'l bo'ylab ko'tarilib, tunnel ustidagi tog'dan oshib o'tadi
const OVER = [[60, 3, 5, -12, 9], [-240, 7, 13, -4, 20], [-420, 6, 38, -6, 52], [-650, 14, 112, 4, 100], [-880, 6, 66, 2, 44], [-1080, -2, 22, -8, 26]]

// Bunyodkor: stadion yonidan ko'tarilib, ko'prik va piyodalar yo'lagi ustidan o'tadi
const RAINY = [[52, 4, 9, 44, 3], [-60, -2, 13, 62, 1], [-210, -5, 17, 44, -8], [-400, -9, 15, 8, -3], [-640, 3, 9, -12, 0], [-1060, 4, 8, 8, 0]]

export const TRACKS = {
  // osm — reja OpenStreetMap'dan (manbasi ekranda ko'rsatiladi), day — kunduzgi, lights — kunduzi ham chiroq yoniq, srtm — tog'lar NASA balandliklaridan; karta ekranidagi kamera: wide — qanchalik yonga qaraydi yoki fly — o'z yo'li; wet — yomg'ir: nam yo'l fizikasi (sim.js → WET), suv sachrashi va tovushi (Rain.jsx)
  karimov: { label: "Islom Karimov ko'chasi", desc: "Toshkent markazi: Tashkent City, Nest One, Xalqlar do'stligi", max: 4, osm: true, wide: 1 },
  yangi: { label: "Yangi O'zbekiston yo'li", desc: "Kunduzi: Mustaqillik monumenti, tunnel, Olimpiya shaharchasi", max: 4, osm: true, day: true, fly: FLY },
  qamchiq: { label: 'Qamchiq dovoni', desc: "Tog' yo'li, 2198 m balandlikda: dovon tunneli, 415 m", max: 4, osm: true, srtm: true, day: true, lights: true, fly: OVER },
  bunyodkor: { label: "Bunyodkor shoh ko'chasi", desc: "Yomg'irli kech: Milliy stadion, Cho'ponota ko'prigi, nam yo'l", max: 4, osm: true, wet: true, fly: RAINY },
  tungi: { label: 'Tungi trassa', desc: "Ko'p qavatli uylar orasidagi tor yo'l", max: 2, wide: 0.35 },
}
export const LENGTHS = [402.336, TRACK]

// Karta rasmi (o'yinning o'zidan olingan kadr) va qisqa ma'lumoti
export const trackImage = (id) => `${import.meta.env.BASE_URL}maps/${id}.webp`
export const trackInfo = ({ max }) => (max > 2 ? `${max} polosa · 2–${max} mashina` : `${max} polosa · ${max} mashina`)

/** i-mashina polosasining o'rtasi. 0 — siz: doim eng o'ngda, raqiblar chapga qarab turadi (yon kamera hammasini ko'radi) */
export const laneX = (i, players) => (players > 3 ? 1.5 : 0.5) * LANE_W - i * LANE_W

/** Reklama to'siqlarining o'rni [chap, o'ng]: 2 o'yinchi — o'rtadagi ikki polosa, 3 — chapga bitta qo'shiladi, 4 — hammasi */
export const walls = (players) => [laneX(players - 1, players) - LANE_W / 2 - SHOULDER, laneX(0, players) + LANE_W / 2 + SHOULDER]

/* ── Reklama joylari ── Brend topilsa, shu ro'yxatga uning yozuvi va ranglari qo'yiladi ── */

// Notijoriy saytda reklama joyi taklif qilinmaydi: mashina modellarining sharti (licences.js)
const own = SITE === 'notijoriy'
const FREE = own ? 'DRAG POYGA: 402 VA 1000 METR' : "BU YERDA SIZNING BREND REKLAMANGIZ BO'LISHI MUMKIN"
const FREE_3 = own ? ['DRAGSPEED42', 'DRAG POYGA', '402 VA 1000 METR'] : ['BU YERDA SIZNING', 'BREND REKLAMANGIZ', "BO'LISHI MUMKIN"]
export const ADS = [
  { text: FREE, bg: '#c9e24a', fg: '#11151a' },
  { text: 'DRAGSPEED42', bg: '#11151a', fg: '#d3ef8a' },
  { text: FREE, bg: '#eef1f3', fg: '#14213f' },
  { text: FREE, bg: '#c4212f', fg: '#ffffff' },
]
// Katta shchitlar: qatorlari alohida
export const BOARDS = [
  { lines: FREE_3, bg: '#c9e24a', fg: '#11151a' },
  { lines: FREE_3, bg: '#14213f', fg: '#ffffff' },
]
