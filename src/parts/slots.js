// Detal o'rinlari (slot). Toza ma'lumot: sayt ham, tools/model/* ham shu fayldan o'qiydi.
// panel — qaysi bo'limda ko'rinadi (bumper | rims | parts), view — tanlanganda kamera burchagi (data.js → VIEWS)
// width / length — avtomatik o'lcham: kuzov eniga yoki g'ildiraklar orasiga nisbatan (tools/model/add-part.mjs)
export const SLOTS = {
  front: { label: 'Old bamper', panel: 'bumper', view: 'bumper', width: 0.98 },
  rear: { label: 'Orqa bamper', panel: 'parts', view: 'part_rear', width: 0.98 },
  skirts: { label: 'Ostona', panel: 'parts', view: 'part_side', length: 0.98 },
  spoiler: { label: 'Spoyler', panel: 'parts', view: 'part_spoiler', width: 0.72 },
  hood: { label: 'Kapot', panel: 'parts', view: 'part_hood', width: 0.8 },
  grille: { label: 'Panjara', panel: 'parts', view: 'bumper', width: 0.5 },
  fenders: { label: 'Kengaytirgich', panel: 'parts', view: 'part_side', width: 1.02 },
  mirrors: { label: "Ko'zgular", panel: 'parts', view: 'part_side', width: 1.12 },
  roof: { label: 'Tom', panel: 'parts', view: 'part_roof', width: 0.6 },
  exhaust: { label: 'Glushitel', panel: 'parts', view: 'part_rear', width: 0.7 },
  rim: { label: 'Disk', panel: 'rims', view: 'rims' },
}

// GLB materialiga beriladigan rol (JSON → materials: { "GLB material nomi": rol, "*": qolgani })
export const ROLES = {
  original: "GLB'dagi o'z materiali",
  paint: 'kuzov rangida (rang va qoplamaga ergashadi)',
  trim: 'xaridor tanlaydi: karbon / qora / kuzov rangida',
  carbon: 'karbon', black: 'qora yaltiroq', plastic: 'qora mat plastik', smoked: 'qoraytirilgan xrom', chrome: 'xrom',
  rim: "tanlangan disk rangi", glass: 'oyna (tonirovkaga ergashadi)',
  drl: 'kunduzgi chiroq («Faralar» bilan yonadi)', tail: 'orqa chiroq («Faralar» bilan yonadi)',
}
