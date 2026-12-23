// O'zbekiston davlat raqami: formatlash va chizish (2008 standarti, 520×110 mm).
// Bitta funksiya ham 3D teksturani, ham paneldagi ko'rinishni chizadi.
import { PLATE_REGIONS, PLATE_TYPES } from './data'

export const PLATE_MM = [520, 110]
const PX = 4 // 1 mm = 4 px → 2080×440 tekstura (yaqindan ham tiniq)
export const PLATE_PX = [PLATE_MM[0] * PX, PLATE_MM[1] * PX]

// DIN uslubidagi tor shrift (index.html da yuklanadi); bo'lmasa — tizimdagi tor shriftlar
const FONT_FAMILY = '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", Arial, sans-serif'
const FONT_WEIGHT = 600
export const PLATE_FONT_LOAD = `${FONT_WEIGHT} 100px "Barlow Condensed"`

const LETTER = /[A-Z]/
const DIGIT = /[0-9]/
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

const slots = (type) => PLATE_TYPES[type].pattern.replace(/ /g, '')

// Yozilgan matnni shablonga moslaydi: "a-777 aa" → "A777AA". Mos kelmagan belgi tashlab ketiladi.
export function fitPlate(type, raw) {
  const pat = slots(type)
  let out = ''
  for (const ch of String(raw).toUpperCase()) {
    if (out.length === pat.length) break
    if ((pat[out.length] === 'L' ? LETTER : DIGIT).test(ch)) out += ch
  }
  return out
}

// "A777AA" → ["A", "777", "AA"] (shablondagi guruhlar bo'yicha; chala matn ham bo'linadi)
export function plateGroups(type, text) {
  const groups = []
  let i = 0
  for (const g of PLATE_TYPES[type].pattern.split(' ')) {
    const part = text.slice(i, i + g.length)
    i += g.length
    if (part) groups.push(part)
  }
  return groups
}

export const formatPlate = (type, text) => plateGroups(type, text).join(' ')

// Turi almashganda harf va raqamlar saqlanadi: A777AA ⇄ 777AAA
export function convertPlate(text, type) {
  const digits = (text.replace(/\D/g, '') + '000').slice(0, 3)
  const letters = text.replace(/[^A-Z]/g, '') + 'AAA'
  return type === 'yuridik' ? digits + letters.slice(0, 3) : letters[0] + digits + letters.slice(1, 3)
}

// Raqam qismini almashtiradi (harflar o'z joyida qoladi)
export function withDigits(type, text, digits) {
  const full = text.length === slots(type).length ? text : convertPlate(text, type)
  return type === 'yuridik' ? digits + full.slice(3) : full[0] + digits + full.slice(4)
}

export function randomPlate(type) {
  const pick = (set) => set[Math.floor(Math.random() * set.length)]
  return [...slots(type)].map((s) => (s === 'L' ? pick(ALPHABET) : pick('0123456789'))).join('')
}

// URL'dan kelgan qiymatlar ham xavfsiz bo'lishi uchun — har doim shu orqali o'qiladi
export function plateOf(b) {
  const type = PLATE_TYPES[b.plateType] ? b.plateType : 'shaxsiy'
  const region = PLATE_REGIONS.some((r) => r.code === b.plateRegion) ? b.plateRegion : PLATE_REGIONS[0].code
  return { type, region, text: fitPlate(type, b.plateText) }
}

/* ───────────── Chizish ───────────── */

// Belgilarni qat'iy kataklarga joylaydi (haqiqiy nomerdagidek), keng belgi katakka sig'diriladi
function drawCells(g, groups, { left, right, cell, gap, capH, cy }) {
  const count = groups.reduce((n, s) => n + s.length, 0)
  const width = count * cell + (groups.length - 1) * gap
  let x = (left + right - width) / 2
  setFont(g, capH)
  const base = cy + capH / 2
  for (const [gi, str] of groups.entries()) {
    if (gi) x += gap
    for (const ch of str) {
      const w = g.measureText(ch).width
      const sx = Math.min(1, (cell * 0.94) / w)
      g.save()
      g.translate(x + cell / 2, base)
      g.scale(sx, 1)
      g.fillText(ch, 0, 0)
      g.restore()
      x += cell
    }
  }
}

// Bosh harf balandligi (capH, px) bo'yicha shrift o'lchami
function setFont(g, capH) {
  g.font = `${FONT_WEIGHT} 100px ${FONT_FAMILY}`
  const ratio = g.measureText('H').actualBoundingBoxAscent / 100 || 0.7
  g.font = `${FONT_WEIGHT} ${capH / ratio}px ${FONT_FAMILY}`
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
}

function star(g, cx, cy, r) {
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? r * 0.4 : r
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
  }
  g.fill()
}

// O'zbekiston bayrog'i: ko'k / qizil / oq / qizil / yashil (10:1:8:1:10), oy va 12 yulduz
function flag(g, x, y, w, h) {
  const u = h / 30
  const bands = [['#0099b5', 10], ['#ce1126', 1], ['#ffffff', 8], ['#ce1126', 1], ['#1eb53a', 10]]
  let yy = y
  for (const [c, n] of bands) {
    g.fillStyle = c
    g.fillRect(x, yy, w, n * u + 0.5)
    yy += n * u
  }
  // bayroq 250×125 birlikda chizilgan; k — bir birlik
  const k = w / 250
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.arc(x + 35 * k, y + 21 * k, 15 * k, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#0099b5'
  g.beginPath()
  g.arc(x + 40.5 * k, y + 21 * k, 13.5 * k, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#ffffff'
  const rows = [[10.5, 3], [21, 4], [31.5, 5]] // yuqoridan: 3, 4, 5 ta yulduz (o'ngga tekislangan)
  for (const [ry, n] of rows) for (let i = 0; i < n; i++) star(g, x + (150 - i * 20) * k, y + ry * k, 4.2 * k)
}

// canvas — PLATE_PX o'lchamida (preview uchun boshqa o'lcham ham bo'ladi: hammasi mm × scale)
export function drawPlate(canvas, { type, region, text }) {
  const g = canvas.getContext('2d')
  const s = canvas.width / PLATE_MM[0] // 1 mm necha px
  const mm = (v) => v * s
  const [W, H] = PLATE_MM
  g.clearRect(0, 0, canvas.width, canvas.height)

  // fon (nur qaytaruvchi oq plyonka) va qora hoshiya
  g.fillStyle = '#f7f7f3'
  g.beginPath()
  g.roundRect(0, 0, mm(W), mm(H), mm(6))
  g.fill()
  g.strokeStyle = '#111'
  g.lineWidth = mm(2.2)
  g.beginPath()
  g.roundRect(mm(3), mm(3), mm(W - 6), mm(H - 6), mm(4.5))
  g.stroke()

  // hudud kodi va ajratuvchi chiziq
  const sepX = 97
  g.fillStyle = '#111'
  g.fillRect(mm(sepX - 1.1), mm(3), mm(2.2), mm(H - 6))
  drawCells(g, [region], { left: mm(4), right: mm(sepX - 1), cell: mm(41), gap: 0, capH: mm(66), cy: mm(H / 2) })

  // asosiy raqam: A 777 AA yoki 777 AAA
  const groups = plateGroups(type, text)
  if (groups.length)
    drawCells(g, groups, { left: mm(sepX + 1), right: mm(452), cell: mm(45), gap: mm(17), capH: mm(70), cy: mm(H / 2) })

  // o'ngda: bayroq va ko'k "UZ"
  const fx = 459
  const fw = 49
  flag(g, mm(fx), mm(16), mm(fw), mm(fw / 2))
  g.strokeStyle = 'rgba(0,0,0,0.35)'
  g.lineWidth = mm(0.4)
  g.strokeRect(mm(fx), mm(16), mm(fw), mm(fw / 2))
  g.fillStyle = '#1a5fb4'
  drawCells(g, ['UZ'], { left: mm(fx), right: mm(fx + fw), cell: mm(21), gap: 0, capH: mm(30), cy: mm(73) })
}
