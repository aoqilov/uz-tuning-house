// Ro'yxatdan o'tish maydonlari: brauzer ham, server ham (server/auth.mjs) shu qoidada tekshiradi.

// "90 123 45 67", "+998 90 123-45-67" → "998901234567"; noto'g'ri raqam → null
export function cleanPhone(text) {
  const d = String(text ?? '').replace(/\D/g, '')
  const p = d.length === 9 ? '998' + d : d
  return p.startsWith('998') ? (p.length === 12 ? p : null) : /^[1-9]\d{9,14}$/.test(p) ? p : null
}

// To'liq bo'lmagan raqamni ham bo'laklab ko'rsatadi: "99890123" → "+998 90 123"
export function phoneText(p) {
  if (!p.startsWith('998')) return '+' + p
  return ['+998', p.slice(3, 5), p.slice(5, 8), p.slice(8, 10), p.slice(10, 12)].filter(Boolean).join(' ')
}

// Ism va familiya: harf, apostrof, chiziqcha, bo'sh joy; 2–30 belgi. O', G' dagi turli belgilar bitta ' ga keltiriladi
export function cleanName(text) {
  const s = String(text ?? '').normalize('NFC').replace(/[ʻʼ‘’`´]/g, "'").replace(/\s+/g, ' ').trim()
  return /^\p{L}[\p{L}\p{M}' -]{1,29}$/u.test(s) ? s : null
}

// Qidiruv uchun: katta-kichik harf va O', G' dagi belgilar farq qilmaydi
export const plain = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/['ʻʼ‘’`´]/g, '').replace(/\s+/g, ' ').trim()
