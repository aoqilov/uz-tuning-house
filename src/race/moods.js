// ─────────────────────────────────────────────────────────────────────────────
//  Kunduzgi kartalarning yorug'ligi. day.js (sunny) shu sonlar bilan vertex rangini hisoblaydi,
//  tools/qamchiq.mjs esa tog'lar rasmini: ikkalasi bir xil bo'lsa, yo'l bo'yi va tog' orasida choc ko'rinmaydi.
//  sun — quyosh tomoni (x — o'ngga, y — tepaga, z — start ortiga), sky — osmondan, bounce — yerdan, rays — quyoshdan tushadigani
// ─────────────────────────────────────────────────────────────────────────────

/** Ertalab: quyosh start tomonda, chapda */
export const NOON = { sun: [-0.42, 0.72, 0.55], sky: [0.32, 0.37, 0.45], bounce: [0.23, 0.22, 0.19], rays: [0.8, 0.75, 0.64], haze: '#c4d7e6', fog: [260, 1650] }

/** Kechga yaqin, tog'da: quyosh o'ngda va orqaroqda, past; soyalar ko'kimtir */
export const GOLD = { sun: [0.79, 0.5, 0.36], sky: [0.23, 0.28, 0.4], bounce: [0.17, 0.15, 0.125], rays: [1.06, 0.87, 0.6], haze: '#d3d2d4', fog: [350, 15000] }
