// Kompyuter va sozlamalar: tizim talablari, brauzer aniqlagan qurilma, grafika sifati darajalari.

// Start ekranidagi talab — sayt sinalgan kompyuter. Kuchsizroq kompyuterda sinalgach, shu ro'yxat yangilanadi.
export const NEEDS = {
  gpu: ['NVIDIA GeForce RTX 4060', 'Laptop, 8 GB'],
  cpu: ['Intel Core i7-13620H', '10 yadro, 16 oqim'],
  ram: ['16 GB', 'Windows 11'],
}

// "ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU (0x000028A0) Direct3D11 vs_5_0 ps_5_0, D3D11)" → "NVIDIA GeForce RTX 4060 Laptop GPU"
export function gpuName(gl) {
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const raw = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '')
  const name = raw.match(/^ANGLE \([^,]*,\s*(.+?)(,[^,]*)?\)$/)?.[1] ?? raw
  return name.replace(/^ANGLE Metal Renderer:\s*/, '').replace(/\s*\(0x[0-9a-f]+\)/i, '').replace(/\s+(Direct3D|OpenGL|Vulkan).*$/i, '').trim()
}

// Brauzer protsessor nomini bermaydi, faqat oqimlar sonini; xotirani esa yaxlitlab beradi
export const cpuText = () => (navigator.hardwareConcurrency ? `${navigator.hardwareConcurrency} oqim` : null)
export const ramText = () => (navigator.deviceMemory ? (navigator.deviceMemory >= 8 ? "8 GB yoki ko'proq" : `${navigator.deviceMemory} GB`) : null)

// Sayt kuchsiz videokartada ochilgan bo'lsa — nima qilish kerakligi
export function gpuAdvice(name) {
  if (/SwiftShader|Basic Render|llvmpipe|softpipe/i.test(name)) return "Brauzer videokartadan foydalanmayapti. Brauzer sozlamalarida apparat tezlatishni (hardware acceleration) yoqing."
  if (/Intel(?!.*\bArc\b)|Radeon(\(TM\))? (Vega \d+ )?Graphics/i.test(name))
    return "Brauzer protsessor ichidagi videokartada ishlayapti. Alohida videokartangiz bo'lsa, Windows sozlamalari → Displey → Grafika bo'limida brauzerga \"Yuqori unumdorlik\"ni tanlang."
  return null
}

/* ── Grafika sifati (Scene.jsx, Mirror.jsx) ── */

// dpr — tasvir aniqligi, ao — burchaklardagi mayin soya, msaa — qirralar silliqligi, shadow — soya xaritasi, mirror — poldagi aks
// Intel UHD, 1920×950, BYD (kadr/s): yuqori 8–10, o'rta 18–21, past 40. Eng og'iri — ao
export const QUALITY = {
  past: { label: 'Past', desc: "Poldagi aks ham yo'q, tasvir xiraroq", dpr: 0.8, ao: false, msaa: 0, shadow: 1024, mirror: false },
  orta: { label: "O'rta", desc: "Burchaklardagi mayin soya o'chadi", dpr: 1, ao: false, msaa: 2, shadow: 1024, mirror: true },
  yuqori: { label: 'Yuqori', desc: 'Hammasi yoqilgan', dpr: [1, 1.75], ao: true, msaa: 4, shadow: 2048, mirror: true },
}

/* ── Brauzer xotirasi: sozlamalar va mening mashinam ── */

export function recall(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? {}
  } catch {
    return {}
  }
}
export function remember(key, patch) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...recall(key), ...patch }))
  } catch { /* xotira yopiq bo'lsa — saqlanmaydi */ }
}
export const SETTINGS = 'uz-tuning-sozlama'
export const GARAGE = 'uz-tuning-mashina' // { car: tanlangan mashina, builds: { mashina: tuning kodi } }
// eski ko'rinishi { car, build } edi: bitta tuning hamma mashinaga umumiy — endi u tanlangan mashinaniki
export const buildsOf = (kept) => kept.builds ?? (kept.car && kept.build ? { [kept.car]: kept.build } : {})
