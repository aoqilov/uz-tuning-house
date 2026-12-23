// O'rindiq teksturasini tozalaydi:  node tools/seat-map.mjs models/byd-seats-2048.png public/models/byd-seats.webp
//  alfa — och charm niqobi (0.5 + 0.5·niqob): teshiklari to'ldirilgan, chegarasi silliq
//  RGB  — faqat relyef (choklar, burmalar): yorqinlik / atrofdagi o'rtacha yorqinlik, neytral qiymat REF
import { createRequire } from 'node:module'
const sharp = createRequire(import.meta.url)('sharp')

const REF = 0.214 // src/scene/salon.js dagi SEAT_REF bilan bir xil
const MIN_AREA = 0.01 // kichikroq och bo'laklar (o'rindiq yonidagi tugmali panel) — to'q charm
const [src, out] = process.argv.slice(2)
const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const { width: W, height: H } = info
const N = W * H

const blur = async (f, sigma) => {
  const r = Math.max(1, Math.round(sigma * Math.sqrt(1.0))) // uch marta "quti" ≈ Gauss
  let a = Float32Array.from(f)
  for (let pass = 0; pass < 3; pass++)
    for (const [n, m, sn, sm] of [[H, W, W, 1], [W, H, 1, W]]) {
      const b = new Float32Array(N)
      for (let i = 0; i < n; i++) {
        let s = 0
        const at = (j) => a[i * sn + Math.min(m - 1, Math.max(0, j)) * sm]
        for (let j = -r; j <= r; j++) s += at(j)
        for (let j = 0; j < m; j++) {
          b[i * sn + j * sm] = s / (2 * r + 1)
          s += at(j + r + 1) - at(j - r)
        }
      }
      a = b
    }
  return a
}

// Bir xil qiymatli qo'shni piksellar guruhlari
function regions(bin, value) {
  const id = new Int32Array(N).fill(-1)
  const areas = []
  const stack = new Int32Array(N)
  for (let s = 0; s < N; s++) {
    if (id[s] !== -1 || bin[s] !== value) continue
    let top = 0
    let area = 0
    stack[top++] = s
    id[s] = areas.length
    while (top) {
      const p = stack[--top]
      area++
      const x = p % W
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W])
        if (q >= 0 && q < N && id[q] === -1 && bin[q] === value) {
          id[q] = areas.length
          stack[top++] = q
        }
    }
    areas.push(area)
  }
  return { id, areas }
}

const mask = Uint8Array.from({ length: N }, (_, i) => ((data[i * 4 + 3] / 255) * 2 - 1 > 0.12 ? 1 : 0))
const light = regions(mask, 1)
for (let i = 0; i < N; i++) if (mask[i] && light.areas[light.id[i]] < MIN_AREA * N) mask[i] = 0
const dark = regions(mask, 0)
const biggest = Math.max(...dark.areas)
for (let i = 0; i < N; i++) if (!mask[i] && dark.areas[dark.id[i]] < biggest) mask[i] = 1 // ichki teshiklar
const smooth = (await blur(mask, 3)).map((v) => (v > 0.5 ? 1 : 0))
const soft = await blur(smooth, 1)

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
const lum = Float32Array.from({ length: N }, (_, i) =>
  0.2126 * lin(data[i * 4] / 255) + 0.7152 * lin(data[i * 4 + 1] / 255) + 0.0722 * lin(data[i * 4 + 2] / 255) + 0.004)
// o'rtacha yorqinlik har bir qatlam ichida alohida — chegarada "halo" chiqmaydi
const mean = async (w) => {
  const a = await blur(lum.map((v, i) => v * w[i]), 14)
  const b = await blur(w, 14)
  return a.map((v, i) => v / Math.max(b[i], 1e-4))
}
const mL = await mean(smooth)
const mD = await mean(smooth.map((v) => 1 - v))
const px = Buffer.alloc(N * 4)
for (let i = 0; i < N; i++) {
  const edge = 1 - Math.min(1, Math.abs(soft[i] - 0.5) * 2) // chegaradagi qora chok o'rnida kant bo'ladi
  const r = Math.min(1.25, Math.max(0.55, lum[i] / (smooth[i] ? mL[i] : mD[i])))
  const v = Math.round(255 * srgb(REF * (1 + (r - 1) * (1 - edge))))
  px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v
  px[i * 4 + 3] = Math.round(127.5 + 127.5 * soft[i])
}
const r = await sharp(px, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 88, alphaQuality: 100, exact: true }).toFile(out)
console.log(`${out}: ${Math.round(r.size / 1024)} KB, och bo'laklar: ${light.areas.filter((a) => a >= MIN_AREA * N).length}`)
